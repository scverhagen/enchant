import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import { checkForUpdate, downloadInstaller, verifyInstaller } from "./core/updates.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { discoverWorlds, chooseWorldFolder, backupWorld, platformSummary, listBackups, isBackupForWorld } from "./core/worlds.mjs";
import { listPlayers, getInventory, enchantItem, enchantBatch, repairEverything, removeEnchantment, restorePlayerRecord } from "./core/bedrock-db.mjs";
import { ENCHANTMENTS, POWER_PRESETS } from "./core/enchantments.mjs";
import { WEAPONS, ARMOR, AMMO, weaponChoice } from "./core/weapons.mjs";
import { scanStorage, editStorage } from "./core/storage.mjs";
import { weaponSlots, giveWeapon } from "./core/bedrock-db.mjs";
import { readPreferences, setPlayerAlias, setGuidedMode } from "./core/preferences.mjs";

// Electron's GPU compositor can paint a fully interactive window black on some
// Windows 11 graphics drivers. This editor is intentionally lightweight, so
// software rendering is the safer default and has no noticeable UX cost.
app.disableHardwareAcceleration();

const execFileAsync = promisify(execFile);
const currentDir = path.dirname(fileURLToPath(import.meta.url));
let knownWorlds = new Map();
let extraRoots = [];
let preferencesPath;

async function refreshWorlds() {
  const worlds = await discoverWorlds(extraRoots);
  knownWorlds = new Map(worlds.map((world) => [world.id, world]));
  return worlds;
}

function requireWorld(worldId) {
  const world = knownWorlds.get(worldId);
  if (!world) throw new Error("World is no longer available. Refresh the world list.");
  return world;
}

async function minecraftIsRunning() {
  try {
    const { stdout } = await execFileAsync("tasklist.exe", ["/fo", "csv", "/nh"]);
    return /Minecraft(?:\.Windows)?\.exe/i.test(stdout);
  } catch {
    throw new Error("Could not check whether Minecraft is closed. Try again before saving.");
  }
}

async function preferences() {
  return readPreferences(preferencesPath);
}

async function playersWithAliases(worldId) {
  const world = requireWorld(worldId);
  const [players, prefs] = await Promise.all([listPlayers(world.path), preferences()]);
  const aliases = prefs.playerAliases[worldId] ?? {};
  return players.map((player) => ({
    ...player,
    originalName: player.name,
    name: aliases[player.id] || player.name,
    alias: aliases[player.id] || ""
  }));
}

function safeEnchantments(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 64) throw new Error("Choose between 1 and 64 enchantments.");
  const knownIds = new Set(ENCHANTMENTS.map((enchantment) => enchantment.id));
  return value.map((enchantment) => {
    const id = Number(enchantment.id);
    const level = Number(enchantment.level);
    if (!Number.isInteger(id) || !knownIds.has(id)) throw new Error("That enchantment is not supported.");
    if (!Number.isInteger(level) || level < 1 || level > 32767) throw new Error("Power level must be between 1 and 32767.");
    return { id, level };
  });
}

async function makeEditBackup(world, request, action, details) {
  return backupWorld(world.path, {
    action,
    playerId: request.playerId,
    playerName: request.playerName || "Player",
    itemId: request.itemId,
    itemName: request.itemName || "Item",
    details
  });
}

function registerUpdates() {
  let offer, file, busy = false;
  ipcMain.handle("updates:action", async (event, action) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window || busy || !app.isPackaged || process.platform !== "win32") return null;
    busy = true;
    try {
      if (action === "check" && !file) offer = await checkForUpdate(app.getVersion());
      if (!offer) return null;
      if (action === "download" && !file) {
        file = await downloadInstaller(offer, app.getPath("temp"), percent => {
          if (!window.isDestroyed()) {
            window.setProgressBar(percent / 100);
            event.sender.send("updates:progress", percent);
          }
        });
      }
      if (action === "install" && file) {
        const { response } = await dialog.showMessageBox(window, {
          type: "question", buttons: ["Install and close", "Later"], cancelId: 1, defaultId: 1,
          message: `Install Enchant Bedrock ${offer.version}?`,
          detail: "This closes the editor and starts Windows Setup. The installer is unsigned. Windows may show a SmartScreen warning."
        });
        if (response === 0) {
          try { await verifyInstaller(file, offer); }
          catch (error) { file = null; throw error; }
          const error = await shell.openPath(file);
          if (error) throw new Error("Could not start Windows Setup.");
          app.quit();
        }
      }
      return { version: offer.version, size: offer.size, ready: Boolean(file) };
    } finally {
      busy = false;
      if (!window.isDestroyed()) window.setProgressBar(-1);
    }
  });
}

function registerIpc() {
  registerUpdates();
  const ensureClosed = async () => {
    if (await minecraftIsRunning()) throw new Error("Close Minecraft before opening storage.");
  };
  ipcMain.handle("storage:scan", async (event, worldId) => {
    await ensureClosed();
    return scanStorage(requireWorld(worldId).path, progress => {
      if (!event.sender.isDestroyed()) event.sender.send("storage:progress", progress);
    });
  });
  ipcMain.handle("storage:edit", (_event, request) =>
    editStorage(requireWorld(request.worldId).path, request, ensureClosed));
  ipcMain.handle("app:bootstrap", async () => ({
    installedVersion: app.getVersion(),
    updatesEnabled: app.isPackaged && process.platform === "win32",
    worlds: await refreshWorlds(),
    enchantments: ENCHANTMENTS,
    presets: POWER_PRESETS,
    weapons: WEAPONS,
    armor: ARMOR,
    arrows: AMMO,
    preferences: await preferences(),
    platform: platformSummary()
  }));
  ipcMain.handle("worlds:refresh", refreshWorlds);
  ipcMain.handle("worlds:choose", async () => {
    const folder = await chooseWorldFolder(dialog);
    if (folder) extraRoots.push(path.dirname(folder));
    return refreshWorlds();
  });
  ipcMain.handle("players:list", async (_event, worldId) => playersWithAliases(worldId));
  ipcMain.handle("inventory:get", async (_event, worldId, playerId) => getInventory(requireWorld(worldId).path, playerId));
  ipcMain.handle("weapons:slots", (_event, worldId, playerId) => weaponSlots(requireWorld(worldId).path, playerId));
  ipcMain.handle("weapons:give", async (_event, request) => {
    const { playerId, revision, slot } = request;
    const world = requireWorld(request.worldId);
    const { weapon, preset, quantity, itemId } = weaponChoice(request);
    if (await minecraftIsRunning()) throw new Error("Close Minecraft before giving an item.");
    const current = await weaponSlots(world.path, playerId);
    if (revision !== current.revision || !current.slots.includes(slot)) {
      throw new Error("Backpack changed. Close the picker and open it again.");
    }
    const backup = await makeEditBackup(world, { ...request, itemName: weapon.name, itemId },
      `Gave ${quantity} × ${weapon.name} · slot ${slot}`, preset?.enchantments ?? []);
    if (await minecraftIsRunning()) throw new Error("Minecraft opened during backup. No items changed.");
    await giveWeapon(world.path, playerId, revision, request);
    return { backupId: Buffer.from(backup).toString("base64url") };
  });
  async function saveBatch(request, repair) {
    if (await minecraftIsRunning()) throw new Error("Close Minecraft completely before editing a world.");
    const world = requireWorld(request.worldId);
    const { playerId, revision, edits } = request;
    const inventory = await getInventory(world.path, playerId);
    if (!inventory.length || inventory[0].revision !== revision) {
      throw new Error("Inventory changed. Close the dialog and select this player again.");
    }
    const changes = repair ? inventory.filter(item => item.damage).map(({ id, damage }) => ({ itemId: id, damage })) : edits;
    if (!Array.isArray(changes) || !changes.length || changes.length > inventory.length) throw new Error("No valid changes.");
    const label = `${changes.length} item${changes.length === 1 ? "" : "s"}`;
    const backup = await makeEditBackup(world, { ...request, itemName: repair ? "Repair everything" : "Bulk enchant", itemId: "batch" },
      `${repair ? "Repaired" : "Enchanted"} ${label}`, changes);
    if (await minecraftIsRunning()) throw new Error("Minecraft opened during backup. No items changed.");
    const result = repair ? await repairEverything(world.path, playerId, revision)
      : await enchantBatch(world.path, playerId, revision, edits);
    return { ...result, backupId: Buffer.from(backup).toString("base64url") };
  }
  ipcMain.handle("items:enchant", (_event, request) => saveBatch(request, false));
  ipcMain.handle("items:repair", (_event, request) => saveBatch(request, true));
  ipcMain.handle("item:enchant", async (_event, request) => {
    if (await minecraftIsRunning()) throw new Error("Close Minecraft completely before editing a world. This prevents database corruption.");
    const world = requireWorld(request.worldId);
    const enchantments = safeEnchantments(request.enchantments);
    const details = enchantments.map(({ id, level }) => ({
      id, level, name: ENCHANTMENTS.find((entry) => entry.id === id)?.name ?? `Enchant ${id}`
    }));
    const backupPath = await makeEditBackup(world, request, `Powered up ${request.itemName || "item"}`, details);
    try {
      const result = await enchantItem(world.path, request.playerId, request.itemId, enchantments);
      return { ...result, backupId: Buffer.from(backupPath, "utf8").toString("base64url") };
    } catch (error) {
      error.message = `${error.message} Your untouched backup is at ${backupPath}`;
      throw error;
    }
  });
  ipcMain.handle("item:remove-enchantment", async (_event, request) => {
    if (await minecraftIsRunning()) throw new Error("Close Minecraft completely before changing an item.");
    const world = requireWorld(request.worldId);
    const enchantment = ENCHANTMENTS.find((entry) => entry.id === Number(request.enchantmentId));
    if (!enchantment) throw new Error("That enchantment is not supported.");
    const backupPath = await makeEditBackup(world, request, `Removed ${enchantment.name}`, [{ id: enchantment.id, name: enchantment.name, removed: true }]);
    const result = await removeEnchantment(world.path, request.playerId, request.itemId, enchantment.id);
    return { ...result, backupId: Buffer.from(backupPath, "utf8").toString("base64url") };
  });
  ipcMain.handle("backups:list", async (_event, worldId) => {
    const backups = await listBackups(requireWorld(worldId).path);
    return backups.map(({ path: _path, ...backup }) => backup);
  });
  ipcMain.handle("backups:undo", async (_event, worldId, backupId) => {
    if (await minecraftIsRunning()) throw new Error("Close Minecraft completely before undoing a change.");
    const world = requireWorld(worldId);
    const backup = (await listBackups(world.path)).find((entry) => entry.id === backupId);
    if (!backup || !isBackupForWorld(world.path, backup.path)) throw new Error("That undo point is no longer available.");
    if (backup.storageId) {
      const result = await editStorage(world.path, { storageId: backup.storageId }, ensureClosed, backup.path);
      return { ...result, message: `Restored contents of ${backup.playerName}.` };
    }
    if (!backup.playerId) throw new Error("Player backup unavailable.");
    await backupWorld(world.path, {
      action: `Before undo: ${backup.action}`,
      playerId: backup.playerId,
      playerName: backup.playerName,
      itemId: backup.itemId,
      itemName: backup.itemName,
      details: []
    });
    await restorePlayerRecord(world.path, backup.path, backup.playerId);
    return { playerId: backup.playerId, message: `Undid “${backup.action}” for ${backup.playerName}.` };
  });
  ipcMain.handle("preferences:set-alias", async (_event, worldId, playerId, alias) => {
    requireWorld(worldId);
    const updated = await setPlayerAlias(preferencesPath, worldId, playerId, alias);
    return updated.playerAliases[worldId]?.[playerId] ?? "";
  });
  ipcMain.handle("preferences:set-guided-mode", async (_event, value) => (await setGuidedMode(preferencesPath, value)).guidedMode);
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 1040,
    minHeight: 680,
    backgroundColor: "#0b0f0c",
    title: "Enchant Bedrock",
    webPreferences: {
      preload: path.join(currentDir, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  window.removeMenu();
  window.loadFile(path.join(currentDir, "renderer", "index.html"));
}

app.whenReady().then(() => {
  preferencesPath = path.join(app.getPath("userData"), "preferences.json");
  registerIpc();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
