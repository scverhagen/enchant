import test from "node:test";
import assert from "node:assert/strict";
import { applyEnchantment, applyEnchantments, removeEnchantment, listItems, playerDisplayName } from "../src/core/nbt-items.mjs";
import { classifyItem, presetsForItem, recommendedEnchantments } from "../src/core/enchantments.mjs";

function fixture(itemName = "minecraft:diamond_sword") {
  return {
    type: "compound",
    name: "",
    value: {
      PlayerName: { type: "string", value: "Alex" },
      Inventory: {
        type: "list",
        value: {
          type: "compound",
          value: [{
            Name: { type: "string", value: itemName },
            Count: { type: "byte", value: 1 },
            Slot: { type: "byte", value: 2 },
            tag: { type: "compound", value: {} }
          }]
        }
      }
    }
  };
}

test("lists real inventory items and player name", () => {
  const document = fixture();
  assert.equal(playerDisplayName(document, "player_123"), "Alex");
  assert.deepEqual(listItems(document).map(({ id, name, slot }) => ({ id, name, slot })), [
    { id: "Inventory:0", name: "minecraft:diamond_sword", slot: 2 }
  ]);
});

test("adds Knockback 255 using Bedrock short tags", () => {
  const document = fixture();
  const enchantments = applyEnchantment(document, "Inventory", 0, 12, 255);
  assert.deepEqual(enchantments, [{ id: 12, level: 255, name: "Knockback" }]);
  const entry = document.value.Inventory.value.value[0].tag.value.ench.value.value[0];
  assert.deepEqual(entry.id, { type: "short", value: 12 });
  assert.deepEqual(entry.lvl, { type: "short", value: 255 });
});

test("updates an existing enchantment without duplicates", () => {
  const document = fixture();
  applyEnchantment(document, "Inventory", 0, 12, 5);
  applyEnchantment(document, "Inventory", 0, 12, 255);
  const entries = document.value.Inventory.value.value[0].tag.value.ench.value.value;
  assert.equal(entries.length, 1);
  assert.equal(entries[0].lvl.value, 255);
});

test("rejects levels outside NBT short range", () => {
  assert.throws(() => applyEnchantment(fixture(), "Inventory", 0, 12, 32768), /between 1 and 32767/);
});

test("applies and removes multi-enchantment kid presets", () => {
  const document = fixture();
  const applied = applyEnchantments(document, "Inventory", 0, [
    { id: 9, level: 255 }, { id: 14, level: 25 }, { id: 17, level: 255 }
  ]);
  assert.deepEqual(applied.map(({ id, level }) => [id, level]), [[9, 255], [14, 25], [17, 255]]);
  const remaining = removeEnchantment(document, "Inventory", 0, 14);
  assert.deepEqual(remaining.map(({ id }) => id), [9, 17]);
});

test("offers item-specific recommendations and quick powers", () => {
  assert.deepEqual(classifyItem("minecraft:diamond_sword"), ["sword", "gear"]);
  assert.ok(recommendedEnchantments("minecraft:diamond_sword").some(({ name }) => name === "Knockback"));
  assert.ok(!recommendedEnchantments("minecraft:diamond_sword").some(({ name }) => name === "Aqua Affinity"));
  assert.ok(presetsForItem("minecraft:diamond_sword").some(({ id }) => id === "cosmic-launch"));
});

test("uses friendly fallback names instead of long player identifiers", () => {
  const document = fixture();
  delete document.value.PlayerName;
  assert.equal(playerDisplayName(document, "player_server_2968d288-115b-4f67-aebd-18f6bad21952"), "Multiplayer guest D21952");
});

test("writes overpowered enchantments to a stick item", () => {
  const document = fixture("minecraft:stick");
  const enchantments = applyEnchantments(document, "Inventory", 0, [
    { id: 12, level: 255 },
    { id: 9, level: 255 }
  ]);
  assert.deepEqual(enchantments.map(({ id, level }) => [id, level]), [[12, 255], [9, 255]]);
  assert.equal(document.value.Inventory.value.value[0].tag.value.ench.value.value.length, 2);
});
