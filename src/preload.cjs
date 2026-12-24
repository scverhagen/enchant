const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("enchantAPI", Object.freeze({
  bootstrap: () => ipcRenderer.invoke("app:bootstrap"),
  updateAction: action => ipcRenderer.invoke("updates:action", action),
  onUpdateProgress: callback => { ipcRenderer.on("updates:progress", (_event, percent) => callback(percent)); },
  scanStorage: worldId => ipcRenderer.invoke("storage:scan", worldId),
  onStorageProgress: callback => { ipcRenderer.on("storage:progress", (_event, value) => callback(value)); },
  editStorage: request => ipcRenderer.invoke("storage:edit", request),
  weaponSlots: (worldId, playerId) => ipcRenderer.invoke("weapons:slots", worldId, playerId),
  giveWeapon: request => ipcRenderer.invoke("weapons:give", request),
  refreshWorlds: () => ipcRenderer.invoke("worlds:refresh"),
  chooseWorld: () => ipcRenderer.invoke("worlds:choose"),
  listPlayers: (worldId) => ipcRenderer.invoke("players:list", worldId),
  getInventory: (worldId, playerId) => ipcRenderer.invoke("inventory:get", worldId, playerId),
  enchantItem: (request) => ipcRenderer.invoke("item:enchant", request),
  enchantBatch: (request) => ipcRenderer.invoke("items:enchant", request),
  repairEverything: (request) => ipcRenderer.invoke("items:repair", request),
  removeEnchantment: (request) => ipcRenderer.invoke("item:remove-enchantment", request),
  listBackups: (worldId) => ipcRenderer.invoke("backups:list", worldId),
  undoBackup: (worldId, backupId) => ipcRenderer.invoke("backups:undo", worldId, backupId),
  setPlayerAlias: (worldId, playerId, alias) => ipcRenderer.invoke("preferences:set-alias", worldId, playerId, alias),
  setGuidedMode: (value) => ipcRenderer.invoke("preferences:set-guided-mode", value)
}));
