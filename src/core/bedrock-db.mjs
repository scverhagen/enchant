import { LevelDB } from "@8crafter/leveldb-zlib/node";
import nbt from "prismarine-nbt";
import path from "node:path";
import { createHash } from "node:crypto";
import { ENCHANTMENT_NAMES } from "./enchantments.mjs";
import { freeSlots, insertWeapon } from "./weapons.mjs";
import { listItems, playerDisplayName, applyEnchantments, repairAll, removeEnchantment as removeEnchantmentFromDocument } from "./nbt-items.mjs";

function isPlayerKey(buffer) {
  const text = buffer.toString("utf8");
  return text === "~local_player" || /^player_[^\0]+$/.test(text);
}

async function parsePlayer(raw) {
  const result = await nbt.parse(raw, "little");
  return result.parsed;
}

export async function withDb(worldPath, createIfMissing, callback) {
  const db = new LevelDB(path.join(worldPath, "db"), { createIfMissing });
  await db.open();
  try {
    return await callback(db);
  } finally {
    await db.close();
  }
}

export async function listPlayers(worldPath) {
  return withDb(worldPath, false, async (db) => {
    const players = [];
    for await (const [key, raw] of db.getIterator({ keys: true, keyAsBuffer: true, values: true, valueAsBuffer: true })) {
      if (!isPlayerKey(key)) continue;
      try {
        const document = await parsePlayer(raw);
        const keyText = key.toString("utf8");
        players.push({
          id: key.toString("base64url"),
          key: keyText,
          name: playerDisplayName(document, keyText),
          position: document.value.Pos?.value?.value?.slice(0, 3),
          dimension: document.value.DimensionId?.value ?? 0,
          itemCount: listItems(document).length,
          isLocal: keyText === "~local_player"
        });
      } catch (error) {
        players.push({
          id: key.toString("base64url"),
          key: key.toString("utf8"),
          name: key.toString("utf8"),
          itemCount: 0,
          isLocal: false,
          warning: `Could not parse player data: ${error.message}`
        });
      }
    }
    return players.sort((a, b) => Number(b.isLocal) - Number(a.isLocal) || a.name.localeCompare(b.name));
  });
}

function playerKeyFromId(playerId) {
  const key = Buffer.from(playerId, "base64url");
  if (!isPlayerKey(key)) throw new Error("Invalid player record.");
  return key;
}

export async function getInventory(worldPath, playerId) {
  return withDb(worldPath, false, async (db) => {
    const key = playerKeyFromId(playerId);
    const raw = await db.get(key);
    const document = await parsePlayer(raw);
    const revision = recordRevision(raw);
    return listItems(document).map(item => ({ ...item, revision }));
  });
}

function recordRevision(raw) {
  return createHash("sha256").update(raw).digest("hex");
}

export function weaponSlots(worldPath, playerId) {
  return withDb(worldPath, false, async db => {
    const raw = await db.get(playerKeyFromId(playerId));
    return { revision: recordRevision(raw), slots: freeSlots(await parsePlayer(raw)) };
  });
}

export function giveWeapon(worldPath, playerId, revision, choice) {
  return updatePlayer(worldPath, playerId, revision, document => insertWeapon(document, choice));
}

export async function enchantBatch(worldPath, playerId, revision, edits) {
  return updatePlayer(worldPath, playerId, revision, document => {
    const available = new Map(listItems(document).map(item => [item.id, item]));
    return applyBatch(document, available, edits);
  });
}

export async function repairEverything(worldPath, playerId, revision) {
  return updatePlayer(worldPath, playerId, revision, repairAll);
}

async function updatePlayer(worldPath, playerId, revision, edit) {
  return withDb(worldPath, false, async db => {
    const key = playerKeyFromId(playerId);
    const raw = await db.get(key);
    if (!raw || recordRevision(raw) !== revision) {
      throw new Error("This player's inventory changed. Close this window and select the player again.");
    }
    const document = await parsePlayer(raw);
    const changed = edit(document);
    if (changed) await db.put(key, nbt.writeUncompressed(document, "little"));
    return { changed };
  });
}

function applyBatch(document, available, edits) {
    if (!Array.isArray(edits) || !edits.length || edits.length > available.size) {
      throw new Error("Choose items from this inventory.");
    }
    for (const { itemId, enchantments } of edits) {
      const item = available.get(itemId);
      if (!item) throw new Error("Missing or repeated item. Reload the player.");
      available.delete(itemId);
      if (!Array.isArray(enchantments) || enchantments.some(e => !ENCHANTMENT_NAMES.has(e.id) ||
        !Number.isInteger(e.level) || item.enchantments.some(old => old.id === e.id && old.level >= e.level)) ||
        new Set(enchantments.map(e => e.id)).size !== enchantments.length) {
        throw new Error("Only new or stronger powers can be applied in bulk.");
      }
      applyEnchantments(document, item.container, item.index, enchantments);
    }
    return edits.length;
}

function itemLocation(itemId) {
  const separator = itemId.lastIndexOf(":");
  if (separator < 1) throw new Error("Invalid item selection.");
  return { container: itemId.slice(0, separator), index: Number(itemId.slice(separator + 1)) };
}

export async function enchantItem(worldPath, playerId, itemId, enchantments) {
  return withDb(worldPath, false, async (db) => {
    const key = playerKeyFromId(playerId);
    const raw = await db.get(key);
    const document = await parsePlayer(raw);
    const { container, index } = itemLocation(itemId);
    const updatedEnchantments = applyEnchantments(document, container, index, enchantments);
    const output = nbt.writeUncompressed(document, "little");
    await db.put(key, output);
    return { enchantments: updatedEnchantments };
  });
}

export async function removeEnchantment(worldPath, playerId, itemId, enchantmentId) {
  return withDb(worldPath, false, async (db) => {
    const key = playerKeyFromId(playerId);
    const raw = await db.get(key);
    const document = await parsePlayer(raw);
    const { container, index } = itemLocation(itemId);
    const enchantments = removeEnchantmentFromDocument(document, container, index, Number(enchantmentId));
    await db.put(key, nbt.writeUncompressed(document, "little"));
    return { enchantments };
  });
}

export async function restorePlayerRecord(worldPath, backupWorldPath, playerId) {
  const key = playerKeyFromId(playerId);
  const original = await withDb(backupWorldPath, false, (db) => db.get(key));
  if (!original) throw new Error("That backup does not contain this player.");
  await parsePlayer(original);
  await withDb(worldPath, false, (db) => db.put(key, original));
  return true;
}
