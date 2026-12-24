import { ENCHANTMENT_NAMES, classifyItem, presetsForItem, recommendedEnchantments } from "./enchantments.mjs";
import { ARROWS } from "./arrows.mjs";

export const CONTAINERS = [
  ["Inventory", "Inventory"],
  ["Armor", "Armor"],
  ["Offhand", "Offhand"],
  ["EnderChestInventory", "Ender chest"]
];

export function tagValue(tag, fallback = undefined) {
  return tag && Object.hasOwn(tag, "value") ? tag.value : fallback;
}

export function rootCompound(document) {
  if (!document || document.type !== "compound" || !document.value || typeof document.value !== "object") {
    throw new Error("Player record is not a valid root compound.");
  }
  return document.value;
}

export function playerDisplayName(document, keyText) {
  const root = rootCompound(document);
  const candidates = ["PlayerName", "LastKnownPlayerName", "NameTag", "playerName"];
  for (const candidate of candidates) {
    const value = tagValue(root[candidate]);
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  if (keyText === "~local_player") return "Local player";
  const savedId = keyText.replace(/^player_/, "");
  const shortId = savedId.slice(-6).toUpperCase();
  return savedId.startsWith("server_") ? `Multiplayer guest ${shortId}` : `Player ${shortId}`;
}

function enchantmentList(itemCompound) {
  const extra = itemCompound.tag;
  if (!extra || extra.type !== "compound") return null;
  const list = extra.value?.ench;
  if (!list || list.type !== "list" || list.value?.type !== "compound" || !Array.isArray(list.value.value)) return null;
  return list.value.value;
}

export function readEnchantments(itemCompound) {
  const list = enchantmentList(itemCompound) ?? [];
  return list.map((entry) => {
    const id = Number(tagValue(entry.id, -1));
    const level = Number(tagValue(entry.lvl, 0));
    return { id, level, name: ENCHANTMENT_NAMES.get(id) ?? `Unknown (${id})` };
  });
}

// Bedrock stores wear under tag.Damage. Top-level Damage is item metadata.
function wearTag(item) {
  const wear = item.tag?.type === "compound" && item.tag.value?.Damage;
  return wear?.type === "int" && Number.isInteger(wear.value) && wear.value > 0 ? wear : null;
}

export function repairAll(document) {
  const damaged = listItems(document).filter(item => item.damage > 0);
  for (const { container, index } of damaged) {
    wearTag(itemAt(document, container, index)).value = 0;
  }
  return damaged.length;
}

export function listItems(document) {
  const root = rootCompound(document);
  const items = [];
  for (const [field, label] of CONTAINERS) {
    const list = root[field];
    if (!list || list.type !== "list" || list.value?.type !== "compound" || !Array.isArray(list.value.value)) continue;
    list.value.value.forEach((item, index) => {
      const name = String(tagValue(item.Name, tagValue(item.name, "minecraft:air")));
      const count = Number(tagValue(item.Count, tagValue(item.count, 0)));
      if (!name || name === "minecraft:air" || count <= 0) return;
      items.push({
        id: `${field}:${index}`,
        container: field,
        containerLabel: label,
        index,
        slot: Number(tagValue(item.Slot, index)),
        name,
        displayName: name === "minecraft:arrow" ? ARROWS.get(tagValue(item.Damage, 0)) ?? "Tipped Arrow" :
          name.replace(/^minecraft:/, "").split("_").map((word) => word[0]?.toUpperCase() + word.slice(1)).join(" "),
        count,
        customName: String(item.tag?.value?.display?.value?.Name?.value ?? ""),
        damage: wearTag(item)?.value ?? 0,
        enchantments: readEnchantments(item),
        categories: classifyItem(name),
        presetCount: presetsForItem(name).length,
        recommendedEnchantmentIds: recommendedEnchantments(name).map((enchantment) => enchantment.id)
      });
    });
  }
  return items;
}

function itemAt(document, container, index) {
  if (!Number.isInteger(index) || index < 0) throw new Error("Invalid item index.");
  const allowed = new Set(CONTAINERS.map(([name]) => name));
  if (!allowed.has(container)) throw new Error("Unsupported inventory container.");
  const list = rootCompound(document)[container];
  const item = list?.type === "list" && list.value?.type === "compound" ? list.value.value?.[index] : null;
  if (!item) throw new Error("The selected item no longer exists. Reload the player.");
  return item;
}

export function applyEnchantment(document, container, index, enchantmentId, level) {
  if (!Number.isInteger(enchantmentId) || enchantmentId < 0 || enchantmentId > 32767) throw new Error("Invalid enchantment id.");
  if (!Number.isInteger(level) || level < 1 || level > 32767) throw new Error("Level must be between 1 and 32767.");
  const item = itemAt(document, container, index);

  if (!item.tag || item.tag.type !== "compound") item.tag = { type: "compound", value: {} };
  if (!item.tag.value.ench || item.tag.value.ench.type !== "list" || item.tag.value.ench.value?.type !== "compound") {
    item.tag.value.ench = { type: "list", value: { type: "compound", value: [] } };
  }
  const entries = item.tag.value.ench.value.value;
  const existing = entries.find((entry) => Number(tagValue(entry.id, -1)) === enchantmentId);
  if (existing) {
    existing.lvl = { type: "short", value: level };
  } else {
    entries.push({
      id: { type: "short", value: enchantmentId },
      lvl: { type: "short", value: level }
    });
  }
  return readEnchantments(item);
}

export function applyEnchantments(document, container, index, enchantments) {
  if (!Array.isArray(enchantments) || enchantments.length < 1 || enchantments.length > 64) {
    throw new Error("Choose between 1 and 64 enchantments.");
  }
  for (const enchantment of enchantments) {
    applyEnchantment(document, container, index, Number(enchantment.id), Number(enchantment.level));
  }
  return readEnchantments(itemAt(document, container, index));
}

export function removeEnchantment(document, container, index, enchantmentId) {
  if (!Number.isInteger(enchantmentId) || enchantmentId < 0 || enchantmentId > 32767) throw new Error("Invalid enchantment id.");
  const item = itemAt(document, container, index);
  const list = enchantmentList(item);
  if (!list) return [];
  const next = list.filter((entry) => Number(tagValue(entry.id, -1)) !== enchantmentId);
  list.splice(0, list.length, ...next);
  return readEnchantments(item);
}
