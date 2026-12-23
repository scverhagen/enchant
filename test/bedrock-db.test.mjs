import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { LevelDB } from "@8crafter/leveldb-zlib/node";
import nbt from "prismarine-nbt";
import { enchantItem, getInventory, listPlayers, restorePlayerRecord } from "../src/core/bedrock-db.mjs";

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
