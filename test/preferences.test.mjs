import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { readPreferences, sanitizePlayerAlias, setGuidedMode, setPlayerAlias } from "../src/core/preferences.mjs";

test("preferences default to kid-friendly Guided mode", async (context) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "enchant-prefs-test-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  const file = path.join(root, "preferences.json");
  assert.equal((await readPreferences(file)).guidedMode, true);
  await setGuidedMode(file, false);
  assert.equal((await readPreferences(file)).guidedMode, false);
  await setGuidedMode(file, true);
  assert.equal((await readPreferences(file)).guidedMode, true);
});

test("stores friendly player nicknames locally and validates length", async (context) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "enchant-prefs-test-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  const file = path.join(root, "preferences.json");
  await setPlayerAlias(file, "world", "player", "  Alex  ");
  assert.equal((await readPreferences(file)).playerAliases.world.player, "Alex");
  assert.throws(() => sanitizePlayerAlias("x".repeat(25)), /24 characters/);
});
