import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs/promises";
import os from "node:os";
import { backupDestination, backupWorld, candidateWorldRoots, isBackupForWorld, listBackups } from "../src/core/worlds.mjs";

test("discovers the legacy UWP world locations", async () => {
  const roots = await candidateWorldRoots({ LOCALAPPDATA: "C:\\Local", APPDATA: "C:\\Roaming" });
  assert.ok(roots.some((root) => root.endsWith(path.join("Microsoft.MinecraftUWP_8wekyb3d8bbwe", "LocalState", "games", "com.mojang", "minecraftWorlds"))));
  assert.ok(roots.some((root) => root.endsWith(path.join("Microsoft.MinecraftWindowsBeta_8wekyb3d8bbwe", "LocalState", "games", "com.mojang", "minecraftWorlds"))));
});

test("puts backups outside the world being copied", () => {
  const destination = backupDestination("C:\\worlds\\abc", new Date("2026-08-03T12:34:56.000Z"));
  assert.equal(destination, path.join("C:\\worlds", ".enchant-backups", "abc-2026-08-03T12-34-56-000Z"));
});

test("records safe, kid-readable undo history", async (context) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "enchant-world-test-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  const world = path.join(root, "abc");
  await fs.mkdir(path.join(world, "db"), { recursive: true });
  await fs.writeFile(path.join(world, "levelname.txt"), "Test World");
  const backup = await backupWorld(world, {
    action: "Powered up Diamond Sword",
    playerId: "player-id",
    playerName: "Alex",
    itemId: "Inventory:0",
    itemName: "Diamond Sword",
    details: [{ id: 12, name: "Knockback", level: 255 }]
  });
  assert.equal(isBackupForWorld(world, backup), true);
  assert.equal(isBackupForWorld(world, path.join(root, "not-a-backup")), false);
  const [entry] = await listBackups(world);
  assert.equal(entry.action, "Powered up Diamond Sword");
  assert.equal(entry.playerName, "Alex");
  assert.equal(entry.details[0].level, 255);
});
