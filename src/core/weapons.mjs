import { POWER_PRESETS, classifyItem } from "./enchantments.mjs";
import { applyEnchantments, rootCompound } from "./nbt-items.mjs";

const materials = ["netherite", "diamond", "iron", "golden", "stone", "wooden"];
export const WEAPONS = [
  ...materials.map(m => m + "_sword"), "bow", "crossbow", "trident", "mace", "stick",
  ...materials.map(m => m + "_axe")
].map(key => ({
  id: "minecraft:" + key,
  name: key.split("_").map(word => word[0].toUpperCase() + word.slice(1)).join(" "),
  powers: POWER_PRESETS.filter(p => p.categories.some(c => classifyItem(key).includes(c)))
}));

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

export function weaponChoice({ weaponId, presetId, slot }) {
  const weapon = WEAPONS.find(w => w.id === weaponId);
  const preset = weapon?.powers.find(p => p.id === presetId);
  if (!weapon || (presetId != null && !preset) || !Number.isInteger(slot) || slot < 0 || slot >= 36) {
    throw new Error("Choose a valid weapon, power and empty slot.");
  }
  return { weapon, preset };
}

export function insertWeapon(document, choice, capacity = 36) {
  const { weapon, preset } = weaponChoice(choice);
  const { slot } = choice;
  const { inventory, entries, positions, free } = inventoryLayout(document, capacity);
  if (!free.has(slot)) throw new Error("This slot is occupied. Choose an empty slot.");
  const index = positions.get(slot) ?? entries.length;
  inventory.value.type = "compound";
  entries[index] = {
    Slot: { type: "byte", value: slot },
    Name: { type: "string", value: weapon.id },
    Count: { type: "byte", value: 1 },
    Damage: { type: "short", value: 0 },
    WasPickedUp: { type: "byte", value: 0 }
  };
  if (preset) applyEnchantments(document, "Inventory", index, preset.enchantments);
  return 1;
}
