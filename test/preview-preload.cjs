const { contextBridge } = require("electron");
const data = JSON.parse(decodeURIComponent(process.argv.find(arg => arg.startsWith("--fixture=")).slice(10)));
contextBridge.exposeInMainWorld("enchantAPI", {
  bootstrap: async () => data,
  listPlayers: async () => [{ id: "p", name: "Explorer", key: "test" }],
  listBackups: async () => [],
  getInventory: async () => data.items,
  enchantBatch: async ({ edits }) => ({ changed: edits.length })
});
