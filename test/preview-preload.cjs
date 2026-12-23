const { contextBridge } = require("electron");
const data = JSON.parse(decodeURIComponent(process.argv.find(arg => arg.startsWith("--fixture=")).slice(10)));
contextBridge.exposeInMainWorld("enchantAPI", {
  bootstrap: async () => data,
  listPlayers: async () => [{ id: "p", name: "Explorer", key: "test" }],
  listBackups: async () => [],
  getInventory: async () => data.items,
  repairEverything: async () => {
    const worn = data.items.filter(item => item.damage);
    worn.forEach(item => { item.damage = 0; });
    return { changed: worn.length };
  },
  enchantBatch: async ({ edits }) => ({ changed: edits.length })
});
