import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { LevelDB } from "@8crafter/leveldb-zlib/node";
import nbt from "prismarine-nbt";
import { enchantBatch, enchantItem, getInventory, listPlayers, repairEverything, restorePlayerRecord } from "../src/core/bedrock-db.mjs";
import { backupWorld, listBackups } from "../src/core/worlds.mjs";
import { weaponSlots, giveWeapon } from "../src/core/bedrock-db.mjs";
import { WEAPONS, ARMOR, AMMO, freeSlots, insertWeapon } from "../src/core/weapons.mjs";

test("give armor with a power and a tipped arrow stack without equipping over worn items", async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "enchant-armor-"));
  t.after(() => fs.rm(root, {recursive:true,force:true}));
  const doc = playerDocument();
  doc.value.Armor = structuredClone(doc.value.Inventory);
  doc.value.Armor.value.value[0].Name.value = "minecraft:iron_helmet";
  const world = path.join(root, "world");
  await seedWorld(world, nbt.writeUncompressed(doc, "little"));
  const [player] = await listPlayers(world);
  const give = async choice => giveWeapon(world,player.id,(await weaponSlots(world,player.id)).revision,choice);
  await give({slot:0,weaponId:"minecraft:diamond_boots",presetId:"mega-armor"});
  await give({slot:1,weaponId:"arrow-26",quantity:32});
  const items = await getInventory(world,player.id);
  assert.equal(items.find(i=>i.container==="Armor").name,"minecraft:iron_helmet");
  assert.ok(items.find(i=>i.name==="minecraft:diamond_boots").enchantments.length);
  const arrow = items.find(i=>i.name==="minecraft:arrow");
  assert.equal(arrow.count,32);
  assert.equal(arrow.displayName,"Arrow of Poison");
  assert.equal(arrow.damage,0);
  for (const quantity of [0,65,1.5]) await assert.rejects(give({slot:2,weaponId:"arrow-0",quantity}),/arrows/);
  assert.equal(ARMOR.length,27);
  for (const arrow of AMMO) {
    const fresh = playerDocument();
    insertWeapon(fresh,{slot:0,weaponId:arrow.id,quantity:64});
    const stack = fresh.value.Inventory.value.value.at(-1);
    assert.deepEqual(stack.Damage,nbt.short(arrow.damage));
    assert.deepEqual(stack.Count,nbt.byte(64));
    assert.equal(stack.Name.value,"minecraft:arrow");
  }
});

test("give an enchanted weapon without overwriting a sparse backpack, then restore", async context => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "enchant-gift-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  const world = path.join(root, "world");
  await seedWorld(world, nbt.writeUncompressed(playerDocument(), "little"));
  const [player] = await listPlayers(world);
  const plan = await weaponSlots(world, player.id);
  assert.equal(plan.slots.length, 35);
  assert.ok(!plan.slots.includes(4));
  const choice = { slot: 0, weaponId: "minecraft:netherite_sword", presetId: "cosmic-launch" };
  const give = change => giveWeapon(world, player.id, plan.revision, { ...choice, ...change });
  await assert.rejects(give({ slot: 4 }), /occupied/);
  await assert.rejects(give({ presetId: "yeet-stick" }), /valid/);
  await assert.rejects(give({ weaponId: "minecraft:air" }), /valid/);
  const backup = await backupWorld(world, { playerId: player.id });
  await give();
  await assert.rejects(give({ slot: 7 }), /changed/);
  const [original, added] = await getInventory(world, player.id);
  assert.equal(original.name, "minecraft:diamond_sword");
  assert.equal(added.name, choice.weaponId);
  assert.equal(added.slot, 0);
  assert.equal(added.count, 1);
  assert.deepEqual(added.enchantments.map(e => [e.id,e.level]), [[12,255]]);
  await restorePlayerRecord(world, backup, player.id);
  assert.deepEqual(await weaponSlots(world, player.id), plan);
});

test("empty, placeholder and full inventories support only unoccupied slots", () => {
  const doc = playerDocument();
  const list = doc.value.Inventory.value;
  list.value = [];
  list.type = "end";
  insertWeapon(doc, { slot: 0, weaponId: "minecraft:bow" });
  assert.equal(list.type, "compound");
  assert.equal(list.value[0].Name.value, "minecraft:bow");
  assert.equal(list.value[0].tag, undefined);
  list.value.push({ Name: {type:"string",value:""}, Count: {type:"byte",value:0} });
  for (let slot = 1; slot < 36; slot++) {
    insertWeapon(doc, { slot, weaponId: WEAPONS[slot % WEAPONS.length].id });
  }
  assert.equal(list.value.length, 36);
  assert.deepEqual(freeSlots(doc), []);
  assert.throws(() => insertWeapon(doc, { slot: 35, weaponId: "minecraft:bow" }), /occupied/);
});

function playerDocument() {
  return {
    type: "compound",
    name: "",
    value: {
      PlayerName: { type: "string", value: "Test Kid" },
      Inventory: {
        type: "list",
        value: {
          type: "compound",
          value: [{
            Name: { type: "string", value: "minecraft:diamond_sword" },
            Count: { type: "byte", value: 1 },
            Slot: { type: "byte", value: 4 },
            tag: { type: "compound", value: {} }
          }]
        }
      }
    }
  };
}

async function seedWorld(worldPath, raw) {
  const dbPath = path.join(worldPath, "db");
  await fs.mkdir(dbPath, { recursive: true });
  const db = new LevelDB(dbPath, { createIfMissing: true });
  await db.open();
  try {
    await db.put(Buffer.from("~local_player"), raw);
  } finally {
    await db.close();
  }
}

test("repair resets only nested wear, preserves metadata and powers, and undoes as one operation", async context => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "enchant-repair-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  const world = path.join(root, "world");
  const doc = playerDocument();
  const sword = doc.value.Inventory.value.value[0];
  sword.Damage = { type: "short", value: 7 };
  sword.tag.value.Damage = { type: "int", value: 45 };
  sword.tag.value.RepairCost = { type: "int", value: 4 };
  for (const [key, name] of [["Armor","diamond_boots"], ["Offhand","shield"], ["EnderChestInventory","bow"]]) {
    doc.value[key] = structuredClone(doc.value.Inventory);
    doc.value[key].value.value[0].Name.value = "minecraft:" + name;
  }
  const variant = structuredClone(sword);
  variant.Name.value = "minecraft:wool";
  delete variant.tag;
  doc.value.Inventory.value.value.push(variant);
  await seedWorld(world, nbt.writeUncompressed(doc, "little"));
  const [player] = await listPlayers(world);
  await enchantItem(world, player.id, "Inventory:0", [{ id: 12, level: 255 }]);
  const before = await getInventory(world, player.id);
  assert.deepEqual(before.map(item => item.damage), [45, 0, 45, 45, 45]);
  const backup = await backupWorld(world, { playerId: player.id });
  assert.equal((await repairEverything(world, player.id, before[0].revision)).changed, 4);
  await assert.rejects(repairEverything(world, player.id, before[0].revision), /changed/);
  const after = await getInventory(world, player.id);
  assert.ok(after.every(item => item.damage === 0));
  assert.deepEqual(after[0].enchantments, before[0].enchantments);
  assert.equal((await repairEverything(world, player.id, after[0].revision)).changed, 0);
  const db = new LevelDB(path.join(world, "db"), { createIfMissing: false });
  await db.open();
  try {
    const { parsed } = await nbt.parse(await db.get(Buffer.from("~local_player")), "little");
    const [fixed, wool] = parsed.value.Inventory.value.value;
    assert.deepEqual(fixed.Damage, sword.Damage);
    assert.deepEqual(fixed.tag.value.RepairCost, sword.tag.value.RepairCost);
    assert.deepEqual(wool, variant);
  } finally { await db.close(); }
  await restorePlayerRecord(world, backup, player.id);
  assert.deepEqual(await getInventory(world, player.id), before);
});

test("edits and restores a player record through a real temporary Bedrock LevelDB", async (context) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "enchant-bedrock-db-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  const world = path.join(root, "world");
  const backup = path.join(root, "backup");
  const original = nbt.writeUncompressed(playerDocument(), "little");
  await seedWorld(world, original);
  await seedWorld(backup, original);

  const [player] = await listPlayers(world);
  assert.equal(player.name, "Test Kid");
  assert.equal(player.itemCount, 1);

  await enchantItem(world, player.id, "Inventory:0", [
    { id: 12, level: 255 },
    { id: 17, level: 255 }
  ]);
  const [powered] = await getInventory(world, player.id);
  assert.deepEqual(powered.enchantments.map(({ id, level }) => [id, level]), [[12, 255], [17, 255]]);

  await restorePlayerRecord(world, backup, player.id);
  const [restored] = await getInventory(world, player.id);
  assert.deepEqual(restored.enchantments, []);
});

test("batch validates the whole selection, commits across containers and restores together", async context => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "enchant-batch-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  const world = path.join(root, "world");
  const doc = playerDocument();
  doc.value.EnderChestInventory = structuredClone(doc.value.Inventory);
  const stack = doc.value.EnderChestInventory.value.value[0];
  stack.Name.value = "minecraft:stick";
  stack.Count.value = 32;
  await seedWorld(world, nbt.writeUncompressed(doc, "little"));
  const [player] = await listPlayers(world);
  await enchantItem(world, player.id, "Inventory:0", [{ id: 17, level: 300 }]);
  const before = await getInventory(world, player.id);
  const upgrade = before.map(item => ({ itemId: item.id, enchantments: [{ id: 12, level: 255 }] }));
  const save = edits => enchantBatch(world, player.id, before[0].revision, edits);
  for (const invalid of [
    [upgrade[0], upgrade[0]],
    [upgrade[0], { ...upgrade[1], itemId: "Armor:0" }],
    [upgrade[0], { ...upgrade[1], enchantments: [{ id: 12, level: 32768 }] }],
    [upgrade[1], { ...upgrade[0], enchantments: [{ id: 17, level: 100 }] }]
  ]) {
    await assert.rejects(save(invalid));
    assert.deepEqual(await getInventory(world, player.id), before);
  }
  const backup = await backupWorld(world, { playerId: player.id, action: "Batch" });
  assert.equal((await save(upgrade)).changed, 2);
  assert.equal((await listBackups(world)).length, 1);
  const after = await getInventory(world, player.id);
  assert.deepEqual(after.map(item => item.enchantments.map(e => e.level)), [[300, 255], [255]]);
  assert.equal(after[1].count, 32);
  await assert.rejects(save(upgrade), /changed/);
  await restorePlayerRecord(world, backup, player.id);
  assert.deepEqual(await getInventory(world, player.id), before);
});
