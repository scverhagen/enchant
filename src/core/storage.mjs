import nbt from "prismarine-nbt";
import { createHash } from "node:crypto";
import { withDb } from "./bedrock-db.mjs";
import { listItems, applyEnchantments, removeEnchantment, repairAll } from "./nbt-items.mjs";
import { freeSlots, insertWeapon, weaponChoice } from "./weapons.mjs";
import { ENCHANTMENT_NAMES } from "./enchantments.mjs";
import { backupWorld } from "./worlds.mjs";

const types = new Map([
  ["chest", "Chest"], ["trappedchest", "Trapped chest"], ["barrel", "Barrel"],
  ["shulkerbox", "Shulker box"], ["hopper", "Hopper"], ["dispenser", "Dispenser"], ["dropper", "Dropper"]
]);
const capacities = { Hopper: 5, Dispenser: 9, Dropper: 9 };
const identity = ({ dimension, x, y, z }) => [dimension, x, y, z].join(",");
const invalid = () => new Error("Storage changed or is unavailable. Scan storage again.");

function chunkKey({ dimension, x, z }) {
  const key = Buffer.alloc(dimension ? 13 : 9);
  key.writeInt32LE(x >> 4);
  key.writeInt32LE(z >> 4, 4);
  if (dimension) key.writeInt32LE(dimension, 8);
  key[key.length - 1] = 0x31;
  return key;
}

// Each root occupies its own byte range. Preserve unrelated roots byte for byte.
function roots(raw) {
  const result = [];
  for (let offset = 0; offset < raw.length;) {
    const { data, metadata } = nbt.protoLE.parsePacketBuffer("nbt", raw.subarray(offset));
    if (data.type !== "compound" || !metadata.size || offset + metadata.size > raw.length) throw invalid();
    result.push({ data, bytes: raw.subarray(offset, offset + metadata.size) });
    offset += metadata.size;
  }
  return result;
}

// Normal and trapped chests can both use the Chest block entity. Check the
// first terrain layer at the exact block, including signed subchunk heights.
export function trappedAt(raw, { x, y, z }) {
  if (!raw) return false;
  const offset = { 8: 2, 9: 3, 1: 1 }[raw[0]];
  const index = (x & 15) * 256 + (z & 15) * 16 + (y & 15);
  if (raw[0] === 0) return raw[index + 1] === 146;
  if (!offset || raw[offset] & 1) return false;
  const bits = raw[offset] >> 1;
  if (bits > 16) return false;
  const perWord = bits ? Math.floor(32 / bits) : Infinity;
  const word = bits ? raw.readUInt32LE(offset + 1 + Math.floor(index / perWord) * 4) : 0;
  const wanted = (word >>> ((index % perWord) * bits)) & ((1 << bits) - 1);
  let cursor = offset + 1 + Math.ceil(4096 / perWord) * 4;
  if (bits) {
    if (wanted >= raw.readUInt32LE(cursor)) return false;
    cursor += 4;
  }
  for (let i = 0; i <= wanted; i++) {
    const { data, metadata } = nbt.protoLE.parsePacketBuffer("nbt", raw.subarray(cursor));
    if (i === wanted) return data.value.name?.value === "minecraft:trapped_chest";
    cursor += metadata.size;
  }
}

function container(root, key) {
  const v = root.data.value;
  const type = types.get(String(v.id?.value).toLowerCase().replace(/^minecraft:/, "").replaceAll("_", ""));
  if (!type) return;
  const dimension = key.length === 13 ? key.readInt32LE(8) : 0;
  const pos = { dimension, x: v.x?.value, y: v.y?.value, z: v.z?.value };
  if (!Object.values(pos).every(Number.isInteger) || !key.equals(chunkKey(pos))) throw invalid();
  const inventory = v.Items ?? nbt.list();
  const doc = nbt.comp({ Inventory: inventory });
  const capacity = capacities[type] ?? 27;
  const slots = freeSlots(doc, capacity);
  return { ...pos, root, doc, type, capacity, slots, name: String(v.CustomName?.value || ""),
    locked: !!v.LootTable?.value, lead: !!v.pairlead?.value,
    pair: ["Chest", "Trapped chest"].includes(type) && v.pairx && v.pairz ?
      identity({ ...pos, x: v.pairx.value, z: v.pairz.value }) : null };
}

function describe(parts) {
  const first = parts[0];
  const type = parts.length === 1 ? first.type : "Double " + first.type.toLowerCase();
  const name = parts.find(p => p.name)?.name || type;
  const dimensionName = ["Overworld", "Nether", "End"][first.dimension] ?? `Dimension ${first.dimension}`;
  const location = `${dimensionName} · ${parts.map(p => [p.x,p.y,p.z].join(", ")).join(" ↔ ")}`;
  const revision = createHash("sha256");
  const slots = [], items = [];
  parts.forEach((part, i) => {
    revision.update(part.root.bytes);
    const offset = i * 27;
    slots.push(...part.slots.map(slot => slot + offset));
    for (const item of listItems(part.doc)) {
      items.push({ ...item, id: `${i}:${item.index}`, containerLabel: type, slot: item.slot + offset });
    }
  });
  return { id: parts.map(identity).join(";"), name, type, location, dimension: first.dimension,
    position: [first.x, first.y, first.z], capacity: parts.reduce((n,p) => n + p.capacity, 0),
    locked: parts.some(p => p.locked), slots, items, revision: revision.digest("hex") };
}

export async function scanStorage(path, progress = () => {}) {
  return withDb(path, false, async db => {
    const found = new Map();
    let scanned = 0, skipped = 0;
    for await (const [key, raw] of db.getIterator({ keys: true, keyAsBuffer: true, values: true, valueAsBuffer: true })) {
      if (++scanned % 1024 === 0) progress({ scanned, found: found.size });
      if (![9,13].includes(key.length) || key.at(-1) !== 0x31) continue;
      let records;
      try { records = roots(raw); } catch { skipped++; continue; }
      const layers = new Map();
      for (const root of records) {
        let part;
        try { part = container(root, key); } catch { skipped++; continue; }
        if (!part) continue;
        if (part.type === "Chest") {
          const y = part.y >> 4;
          if (!layers.has(y)) layers.set(y, await db.get(Buffer.concat([key.subarray(0,-1), Buffer.from([0x2f,y])])));
          try { if (trappedAt(layers.get(y), part)) part.type = "Trapped chest"; }
          catch { skipped++; }
        }
        found.set(identity(part), part);
      }
    }
    const storage = [];
    for (const [id, part] of found) {
      const other = found.get(part.pair);
      const parts = [part];
      if (other && other !== part && other.pair === id && other.type === part.type &&
          Math.abs(other.x-part.x) + Math.abs(other.z-part.z) === 1) {
        parts.push(other);
        if (other.lead) parts.reverse();
        found.delete(part.pair);
      }
      storage.push(describe(parts));
    }
    progress({ scanned, found: storage.length });
    return { storage, skipped, scanned };
  });
}

async function readTarget(db, id) {
  const chunks = new Map(), parts = [];
  const ids = id.split(";");
  if (ids.length > 2) throw invalid();
  for (const coord of ids) {
    const [dimension,x,y,z] = coord.split(",").map(Number);
    const key = chunkKey({ dimension,x,y,z });
    const hex = key.toString("hex");
    if (!chunks.has(hex)) {
      const raw = await db.get(key);
      if (!raw) throw invalid();
      chunks.set(hex, { key, records: roots(raw) });
    }
    const matches = chunks.get(hex).records.filter(({data:{value:v}}) =>
      v.x?.value === x && v.y?.value === y && v.z?.value === z);
    if (matches.length !== 1) throw invalid();
    const part = container(matches[0],key);
    if (!part || part.locked || identity(part) !== coord) throw invalid();
    parts.push(part);
  }
  if (parts.length === 2 && (ids[0] === ids[1] || parts[0].pair !== ids[1] || parts[1].pair !== ids[0])) throw invalid();
  return { parts, chunks, view: describe(parts) };
}

function modify({ parts, view }, request) {
  const { operation, slot } = request;
  if (operation === "give") {
    if (!view.slots.includes(slot)) throw new Error("Choose an empty storage slot.");
    const part = parts[Math.floor(slot / 27)];
    const choice = { ...request, slot: slot % 27 };
    insertWeapon(part.doc, choice, part.capacity);
    return "Added " + weaponChoice(choice).weapon.name;
  }
  if (operation === "repair") {
    const count = parts.reduce((n,p) => n + repairAll(p.doc), 0);
    if (!count) throw new Error("No repairs needed.");
    return `Repaired ${count}`;
  }
  if (!["batch","enchant","remove"].includes(operation)) throw invalid();
  const edits = operation === "batch" ? request.edits : [request];
  const available = new Map(view.items.map(item => [item.id, item]));
  if (!Array.isArray(edits) || !edits.length || edits.length > available.size) throw invalid();
  for (const { itemId, enchantments } of edits) {
    const item = available.get(itemId);
    if (!item) throw invalid();
    available.delete(itemId);
    const { doc } = parts[Number(itemId.split(":")[0])];
    if (operation === "remove") {
      if (!item.enchantments.some(e => e.id === request.enchantmentId)) throw invalid();
      removeEnchantment(doc, "Inventory", item.index, request.enchantmentId);
    } else {
      if (!Array.isArray(enchantments) || new Set(enchantments.map(e => e.id)).size !== enchantments.length ||
          enchantments.some(e => !ENCHANTMENT_NAMES.has(e.id) || !Number.isInteger(e.level) ||
            (operation === "batch" && item.enchantments.some(old => old.id === e.id && old.level >= e.level)))) throw invalid();
      applyEnchantments(doc, "Inventory", item.index, enchantments);
    }
  }
  return operation === "remove" ? "Removed power" : `Enchanted ${edits.length}`;
}

// Validate before copying the world. Reopen after backup and check revisions
// again so intervening changes never get overwritten by the preview.
export async function editStorage(path, request, ensureClosed, restoreFrom = null) {
  const { storageId, revision } = request;
  await ensureClosed();
  const current = await withDb(path, false, db => readTarget(db, storageId));
  let action;
  if (restoreFrom) {
    const saved = await withDb(restoreFrom, false, db => readTarget(db, storageId));
    current.parts.forEach((part,i) => {
      if (part.type !== saved.parts[i].type || part.pair !== saved.parts[i].pair) throw invalid();
      part.doc = saved.parts[i].doc;
    });
    action = "Restored contents";
  } else {
    if (current.view.revision !== revision) throw invalid();
    action = modify(current, request);
  }
  const backup = await backupWorld(path, {
    storageId, action, playerName: current.view.name, itemName: current.view.location
  });
  await ensureClosed();
  const updated = await withDb(path, false, async db => {
    const fresh = await readTarget(db, storageId);
    if (current.view.revision !== fresh.view.revision) throw invalid();
    fresh.parts.forEach((part,i) => {
      if (!nbt.writeUncompressed(part.root.data, "little").equals(part.root.bytes)) throw invalid();
      part.root.data.value.Items = current.parts[i].doc.value.Inventory;
      part.root.bytes = nbt.writeUncompressed(part.root.data, "little");
    });
    await db.batch([...fresh.chunks.values()].map(({key, records}) => ({
      type: "put", key, value: Buffer.concat(records.map(r => r.bytes))
    })));
    return (await readTarget(db, storageId)).view;
  });
  return { updated, backupId: Buffer.from(backup).toString("base64url"), storageId, action,
    changed: request.edits?.length ?? (request.operation === "repair" ? current.view.items.filter(i => i.damage).length : 1) };
}
