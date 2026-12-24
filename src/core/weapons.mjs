import { POWER_PRESETS, classifyItem } from "./enchantments.mjs";
import { applyEnchantments, rootCompound } from "./nbt-items.mjs";
import { ARROWS } from "./arrows.mjs";

const materials = ["netherite", "diamond", "iron", "golden", "stone", "wooden"];
export const WEAPONS = [
  ...materials.map(m => m + "_sword"), "bow", "crossbow", "trident", "mace", "stick",
  ...materials.map(m => m + "_axe")
].map(equipment);

function equipment(key) {
  return {
  id: "minecraft:" + key,
  name: key.split("_").map(word => word[0].toUpperCase() + word.slice(1)).join(" "),
  powers: POWER_PRESETS.filter(p => p.categories.some(c => classifyItem(key).includes(c)))
  };
}

export const ARMOR = ["netherite","diamond","iron","golden","chainmail","leather"]
  .flatMap(material => ["helmet","chestplate","leggings","boots"].map(piece => equipment(material + "_" + piece)))
  .concat(["turtle_helmet","elytra","shield"].map(equipment));

export const AMMO = Array.from(ARROWS, ([damage,name]) =>
  ({ id: "arrow-" + damage, name, damage, powers: [] }));

// A saved list may be sparse or contain explicit air entries. Never treat
// an unfamiliar stack as free just because the renderer couldn't display it.
function inventoryLayout(document, capacity) {
  const inventory = rootCompound(document).Inventory;
  const entries = inventory?.value?.value;
  if (inventory?.type !== "list" || !Array.isArray(entries) ||
      (inventory.value.type !== "compound" && !(inventory.value.type === "end" && !entries.length))) {
    throw new Error("This player has no supported backpack. Open the world in Minecraft and save it first.");
  }
  const positions = new Map();
  const free = new Set(Array.from({ length: capacity }, (_, i) => i));
  entries.forEach((entry, index) => {
    const slot = entry.Slot === undefined ? index : entry.Slot.value;
    if (!Number.isInteger(slot) || slot < 0 || slot >= capacity || positions.has(slot)) {
      throw new Error("This backpack has unusual slot numbers. No items were changed.");
    }
    positions.set(slot, index);
    const name = entry.Name?.value;
    const empty = (name === "" || name === "minecraft:air" || name === undefined) &&
      (entry.Count?.value ?? 0) === 0 &&
      Object.keys(entry).every(k => ["Slot", "Name", "Count", "Damage", "WasPickedUp"].includes(k));
    if (!empty) free.delete(slot);
  });
  return { inventory, entries, positions, free };
}

export function freeSlots(document, capacity = 36) {
  return [...inventoryLayout(document, capacity).free];
}

export function weaponChoice({ weaponId, presetId, slot, quantity = 1 }) {
  const weapon = [...WEAPONS, ...ARMOR, ...AMMO].find(w => w.id === weaponId);
  const arrow = weapon?.damage !== undefined;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > (arrow ? 64 : 1)) {
    throw new Error("Choose one equipment item or 1–64 arrows.");
  }
  const preset = weapon?.powers.find(p => p.id === presetId);
  if (!weapon || (presetId != null && !preset) || !Number.isInteger(slot) || slot < 0 || slot >= 36) {
    throw new Error("Choose a valid item, power and empty slot.");
  }
  return { weapon, preset, quantity, itemId: arrow ? "minecraft:arrow" : weapon.id };
}

export function insertWeapon(document, choice, capacity = 36) {
  const { weapon, preset, quantity, itemId } = weaponChoice(choice);
  const { slot } = choice;
  const { inventory, entries, positions, free } = inventoryLayout(document, capacity);
  if (!free.has(slot)) throw new Error("This slot is occupied. Choose an empty slot.");
  const index = positions.get(slot) ?? entries.length;
  inventory.value.type = "compound";
  entries[index] = {
    Slot: { type: "byte", value: slot },
    Name: { type: "string", value: itemId },
    Count: { type: "byte", value: quantity },
    Damage: { type: "short", value: weapon.damage ?? 0 },
    WasPickedUp: { type: "byte", value: 0 }
  };
  if (preset) applyEnchantments(document, "Inventory", index, preset.enchantments);
  return 1;
}
