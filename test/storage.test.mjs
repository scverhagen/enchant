import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import nbt from "prismarine-nbt";
import { withDb, listPlayers } from "../src/core/bedrock-db.mjs";
import { listBackups } from "../src/core/worlds.mjs";
import { scanStorage, editStorage } from "../src/core/storage.mjs";

const encode = data => nbt.writeUncompressed(nbt.comp(data), "little");
const sword = { Name: nbt.string("minecraft:diamond_sword"), Slot: nbt.byte(3), Count: nbt.byte(1),
  tag: nbt.comp({ Damage: nbt.int(12) }) };
const box = (id, x, extra = {}) => encode({ id: nbt.string(id), x: nbt.int(x), y: nbt.int(10), z: nbt.int(4),
  Items: nbt.list(nbt.comp([sword])), ...extra });
const pair = x => ({ pairx: nbt.int(x), pairz: nbt.int(4) });
const key = x => Buffer.from([x,0,0,0,0,0,0,0,49]);
const closed = async () => {};

test("same-chunk chest undo preserves later hopper edits and refuses stale writes", async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "storage-neighbors-"));
  t.after(() => fs.rm(root, {recursive:true,force:true}));
  const world = path.join(root,"world");
  await fs.mkdir(world);
  await withDb(world,true,db => db.put(key(0),Buffer.concat([
    box("Chest",2,pair(1)),box("Hopper",3),box("Chest",1,{...pair(2),pairlead:nbt.byte(1)})
  ])));
  const {storage} = await scanStorage(world);
  const chest = storage.find(b=>b.capacity===54);
  const hopper = storage.find(b=>b.capacity===5);
  assert.equal(chest.position[0],1);
  assert.deepEqual(hopper.slots,[0,1,2,4]);
  const repair = {operation:"repair",storageId:chest.id,revision:chest.revision};
  const change = await editStorage(world,repair,closed);
  const added = await editStorage(world,{operation:"give",weaponId:"minecraft:stick",
    presetId:"yeet-stick",slot:4,storageId:hopper.id,revision:hopper.revision},closed);
  assert.equal(added.updated.items[1].enchantments[0].level,255);
  const backup = (await listBackups(world)).find(b=>b.id===change.backupId);
  await editStorage(world,{storageId:chest.id},closed,backup.path);
  const latest = (await scanStorage(world)).storage;
  assert.deepEqual(latest.find(b=>b.id===hopper.id).items,added.updated.items);
  assert.deepEqual(latest.find(b=>b.id===chest.id).items,chest.items);
  let checks = 0;
  await assert.rejects(editStorage(world,repair,async () => {
    if (++checks === 2) await withDb(world,false,db => db.put(key(0),box("Barrel",1)));
  }),/changed/);
  assert.equal((await scanStorage(world)).storage[0].type,"Barrel");
});

test("scans dimensions and edits a cross-chunk double chest with isolated undo", async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "storage-test-"));
  t.after(() => fs.rm(root, {recursive:true,force:true}));
  const world = path.join(root,"world");
  await fs.mkdir(world);
  const neighbor = Buffer.concat([box("Sign", 4),box("Barrel", 5),box("Hopper", 6),box("Dropper",7),
    box("Dispenser",8),box("ShulkerBox",9),box("Chest",10),box("Barrel",11,{LootTable:nbt.string("loot")})]);
  await withDb(world,true,async db => {
    await db.put(key(0),Buffer.concat([neighbor,box("Chest",15,{...pair(16),pairlead:nbt.byte(1),CustomName:nbt.string("Armory")})]));
    await db.put(key(1),box("Chest",16,pair(15)));
    const words = Buffer.alloc(512);
    const index = 10*256+4*16+10;
    words[index>>3] = 1 << (index & 7);
    await db.put(Buffer.from([0,0,0,0,0,0,0,0,47,0]),Buffer.concat([Buffer.from([9,1,0,2]),words,
      Buffer.from([2,0,0,0]),encode({name:nbt.string("minecraft:air")}),encode({name:nbt.string("minecraft:trapped_chest")})]));
    await db.put(Buffer.from([0,0,0,0,0,0,0,0,1,0,0,0,49]),box("Chest",1,{Items:nbt.list()}));
    await db.put(Buffer.from([0,0,0,0,0,0,0,0,2,0,0,0,49]),box("Chest",2));
    await db.put(Buffer.from("~local_player"),encode({Pos:nbt.list(nbt.float([1,2,3])),DimensionId:nbt.int(1)}));
    await db.put(key(2),Buffer.from([99]));
  });
  const [player] = await listPlayers(world);
  assert.deepEqual(player.position,[1,2,3]);
  assert.equal(player.dimension,1);
  const progress = [];
  const {storage,skipped} = await scanStorage(world,p => progress.push(p));
  assert.equal(progress.at(-1).found,10);
  assert.equal(skipped,1);
  for (const type of ["Barrel","Hopper","Dispenser","Dropper","Trapped chest","Shulker box","Double chest"]) {
    assert.ok(storage.some(b=>b.type===type),type);
  }
  assert.equal(storage.find(b=>b.dimension===2).location,"End · 2, 10, 4");
  const original = storage.find(b=>b.name==="Armory");
  assert.equal(original.capacity,54);
  assert.deepEqual(original.items.map(i=>i.slot),[3,30]);
  const request = (b,operation,fields={}) => ({storageId:b.id,revision:b.revision,operation,...fields});
  const save = (b,operation,fields) => editStorage(world,request(b,operation,fields),closed);
  const gift = {weaponId:"minecraft:bow",slot:53};
  await assert.rejects(save(original,"give",{...gift,slot:30}),/empty/);
  await assert.rejects(save(storage.find(b=>b.locked),"repair"),/unavailable/);
  await assert.rejects(save(original,"batch",{edits:[{itemId:"0:0",enchantments:[{id:12,level:255}]},{itemId:"4:0"}]}));
  assert.equal((await listBackups(world)).length,0);
  const enchanted = await save(original,"batch",{edits:original.items.map(i=>({itemId:i.id,enchantments:[{id:12,level:255}]}))});
  assert.deepEqual(enchanted.updated.items.map(i=>i.enchantments[0].level),[255,255]);
  await assert.rejects(save(original,"repair"),/changed/);
  const repaired = await save(enchanted.updated,"repair");
  assert.deepEqual(repaired.updated.items.map(i=>i.damage),[0,0]);
  const added = await save(repaired.updated,"give",gift);
  assert.equal(added.updated.items.at(-1).slot,53);
  const removed = await save(added.updated,"remove",{itemId:"0:0",enchantmentId:12});
  assert.equal(removed.updated.items[0].enchantments.length,0);
  const changed = await save(removed.updated,"enchant",{itemId:"0:0",enchantments:[{id:9,level:5}]});
  assert.equal(changed.updated.items[0].enchantments[0].level,5);
  const backup = (await listBackups(world)).find(b=>b.id===enchanted.backupId);
  assert.equal(backup.storageId,original.id);
  const restored = await editStorage(world,{storageId:backup.storageId},closed,backup.path);
  assert.deepEqual(restored.updated.items,original.items);
  const raw = await withDb(world,false,db=>db.get(key(0)));
  assert.deepEqual(raw.subarray(0,neighbor.length),neighbor);
  const nether = storage.find(b=>b.dimension===1);
  assert.equal((await save(nether,"give",{...gift,slot:0})).updated.items[0].name,"minecraft:bow");
});
