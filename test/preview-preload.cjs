const { contextBridge } = require("electron");
const data = JSON.parse(decodeURIComponent(process.argv.find(arg => arg.startsWith("--fixture=")).slice(10)));
contextBridge.exposeInMainWorld("enchantAPI", {
  bootstrap: async () => ({ ...data, updatesEnabled: true, installedVersion: "0.4.0" }),
  onUpdateProgress: () => {},
  updateAction: async action => {
    if (action === "install") throw new Error("Preview must never launch setup");
    return {version:"0.5.0",size:1048576,ready:action==="download"};
  },
  onStorageProgress: () => {},
  scanStorage: async () => ({scanned:50,skipped:0,storage:[
    {id:"far",name:"A barrel",type:"Barrel",capacity:27,position:[80,0,0],dimension:0,location:"Overworld",items:[],slots:[0]},
    {id:"near",name:"Vault",type:"Double chest",capacity:54,position:[3,4,0],dimension:0,location:"Overworld · 3, 4, 0",items:data.items,slots:[53],revision:"scan"}
  ]}),
  editStorage: async request => {
    if (request.storageId !== "near" || request.worldId !== "w") throw new Error("Wrong destination");
    if (request.operation === "batch" && request.revision === "scan" && request.edits.length === 4) {
      return {storageId:"near",changed:4,updated:{items:data.items,revision:"edited"}};
    }
    if (request.operation === "give" && request.revision === "edited" && request.slot === 53) {
      return {storageId:"near",updated:{slots:[],items:[...data.items,{...data.items[1],slot:53,id:"1:1"}]}};
    }
    throw new Error("Unexpected storage operation");
  },
  listPlayers: async () => [{ id: "p", name: "Explorer", key: "test",position:[0,0,0],dimension:0 }],
  listBackups: async () => [],
  getInventory: async () => data.items,
  weaponSlots: async () => ({ slots: data.given ? [] : [6], revision: "fixture" }),
  giveWeapon: async request => {
    if (request.presetId !== "yeet-stick" || request.slot !== 6 || request.playerId !== "p") throw new Error("Unexpected gift");
    data.given = true;
    return { backupId: "test" };
  },
  repairEverything: async () => {
    const worn = data.items.filter(item => item.damage);
    worn.forEach(item => { item.damage = 0; });
    return { changed: worn.length };
  },
  enchantBatch: async ({ edits }) => ({ changed: edits.length })
});
