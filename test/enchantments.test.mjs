import test from "node:test";
import assert from "node:assert/strict";
import { ENCHANTMENTS, POWER_PRESETS, presetsForItem } from "../src/core/enchantments.mjs";

test("ships a broad, valid assortment of quick powers", () => {
  assert.equal(ENCHANTMENTS.length, 41);
  assert.equal(new Set(ENCHANTMENTS.map(({ id }) => id)).size, ENCHANTMENTS.length);
  assert.ok(POWER_PRESETS.length >= 30);
  assert.equal(new Set(POWER_PRESETS.map(({ id }) => id)).size, POWER_PRESETS.length);

  const knownIds = new Set(ENCHANTMENTS.map(({ id }) => id));
  for (const preset of POWER_PRESETS) {
    assert.ok(preset.name && preset.blurb && preset.icon, `${preset.id} needs complete display information`);
    assert.ok(preset.categories.length > 0, `${preset.id} needs an item category`);
    assert.ok(preset.enchantments.length > 0, `${preset.id} needs an enchantment`);
    for (const enchantment of preset.enchantments) {
      assert.ok(knownIds.has(enchantment.id), `${preset.id} uses unknown enchantment ${enchantment.id}`);
      assert.ok(Number.isInteger(enchantment.level) && enchantment.level >= 1 && enchantment.level <= 32767);
    }
  }
});

test("offers several distinct powers for representative equipment", () => {
  const minimums = new Map([
    ["minecraft:diamond_sword", 5],
    ["minecraft:diamond_pickaxe", 4],
    ["minecraft:bow", 4],
    ["minecraft:crossbow", 3],
    ["minecraft:diamond_boots", 8],
    ["minecraft:trident", 3],
    ["minecraft:mace", 5],
    ["minecraft:fishing_rod", 3],
    ["minecraft:shield", 2],
    ["minecraft:elytra", 2],
    ["minecraft:stick", 3]
  ]);
  for (const [item, minimum] of minimums) {
    assert.ok(presetsForItem(item).length >= minimum, `${item} should have at least ${minimum} quick powers`);
  }
});

test("offers classic overpowered stick powers", () => {
  const stickPowers = presetsForItem("minecraft:stick");
  assert.deepEqual(stickPowers.map(({ id }) => id), ["yeet-stick", "boss-bonk-stick", "fire-stick"]);
  assert.deepEqual(stickPowers[0].enchantments, [[12, 255]]);
});
