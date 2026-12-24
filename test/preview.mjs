import { app, BrowserWindow } from "electron";
import { fileURLToPath } from "node:url";
import { ENCHANTMENTS, POWER_PRESETS } from "../src/core/enchantments.mjs";
import { listItems } from "../src/core/nbt-items.mjs";
import { WEAPONS, ARMOR, AMMO } from "../src/core/weapons.mjs";
import assert from "node:assert/strict";

app.disableHardwareAcceleration();
setTimeout(() => { console.error("Preview timed out"); app.exit(1); }, 60000).unref();
app.whenReady().then(async () => {
try {
  const names = ["diamond_sword", "stick", "torch", "diamond_boots", "iron_pickaxe", "bow"];
  const items = listItems({ type: "compound", value: { Inventory: { type: "list", value: {
    type: "compound", value: names.map(name => ({ Name: { value: "minecraft:" + name }, Count: { value: 1 } }))
  } } } });
  items[0].enchantments = [{ id: 12, level: 300, name: "Knockback" }];
  items[0].damage = 20;
  items[3].damage = 40;
  const fixture = { worlds: [{ name: "Test", id: "w", source: "test", modifiedAt: 0 }],
    preferences: { guidedMode: true }, enchantments: ENCHANTMENTS, weapons: WEAPONS.filter(w => w.id === "minecraft:stick"),
    armor: ARMOR.slice(0,1), arrows: AMMO,
    presets: POWER_PRESETS.filter(p => items.some(item => item.categories.includes(p.categories[0]))).filter(p => ["cosmic-launch","yeet-stick","mega-armor","instant-miner","super-bow"].includes(p.id)), items };
  const win = new BrowserWindow({ show: false, width: 1040, height: 680, webPreferences: {
    preload: fileURLToPath(new URL("./preview-preload.cjs", import.meta.url)),
    additionalArguments: ["--fixture=" + encodeURIComponent(JSON.stringify(fixture))]
  } });
  await win.loadFile(fileURLToPath(new URL("../src/renderer/index.html", import.meta.url)));
  const run = code => win.webContents.executeJavaScript(code);
  assert.equal(await run("document.getElementById('updateBar').hidden"),false);
  assert.match(await run("document.getElementById('updateText').textContent"),/0.5.0/);
  await run("document.getElementById('updateLater').click()");
  assert.equal(await run("document.getElementById('updateBar').hidden"),true);
  await run("document.getElementById('checkUpdates').click()");
  await run("document.getElementById('updateAction').click()");
  assert.equal(await run("document.getElementById('updateAction').textContent"),"Install update");
  await run("document.getElementById('updateLater').click()");
  await run("document.querySelector('.world-card').click()");
  assert.equal(await run("document.querySelectorAll('.slot').length"), 6);
  assert.equal(await run("document.querySelectorAll('.rack svg').length"), 6);
  assert.equal(await run("document.querySelectorAll('.vacant').length"), 3);
  await run("document.getElementById('cardView').click(); document.getElementById('repairButton').click()");
  assert.equal(await run("document.querySelectorAll('#changes .change').length"), 2);
  await run("document.getElementById('saveButton').click()");
  assert.match(await run("document.getElementById('toastMessage').textContent"), /Repaired 2 slots/);
  assert.equal(await run("document.getElementById('repairButton').disabled"), true);
  await run("document.getElementById('gridView').click()");
  assert.equal(await run("document.body.scrollWidth <= innerWidth"), true);
  assert.equal(await run("document.getElementById('bulkButton').click(); document.getElementById('batchSummary').textContent"), "4 of 6 slots will change");
  assert.equal(await run(`document.querySelector('[data-power-tab=custom]').click(); document.getElementById('batchSummary').textContent`), "5 of 6 slots will change");
  assert.equal(await run("document.getElementById('saveButton').getBoundingClientRect().bottom <= innerHeight"), true);
  await run("document.getElementById('saveButton').click()");
  assert.match(await run("document.getElementById('toastMessage').textContent"), /Enchanted 5 slots/);
  await run("document.querySelector('[data-check]').click(); document.getElementById('bulkButton').click()");
  assert.equal(await run("document.getElementById('saveButton').disabled"), true);
  await run("document.querySelector('[data-close-dialog]').click()");
  assert.equal(await run("document.querySelector('dialog').open"), false);
  await run("document.getElementById('giveButton').click()");
  assert.equal(await run("document.getElementById('weaponDialog').open"), true);
  await run("document.querySelector('[data-kind=armor]').click()");
  assert.match(await run("document.getElementById('weaponPreview').textContent"), /Netherite Helmet/);
  await run("document.querySelector('[data-kind=arrows]').click()");
  assert.equal(await run("document.getElementById('weaponSelect').options.length"), AMMO.length);
  await run("document.getElementById('arrowCount').value='32'; document.getElementById('weaponSelect').value='arrow-26'; document.getElementById('weaponSelect').onchange()");
  assert.match(await run("document.getElementById('weaponPreview').textContent"), /32 × Arrow of Poison/);
  await run("document.querySelector('[data-kind=weapons]').click()");
  await run("document.getElementById('weaponPower').value='yeet-stick'; document.getElementById('weaponPower').onchange()");
  assert.match(await run("document.getElementById('weaponPreview').textContent"), /Knockback 255/);
  await run("document.getElementById('giveConfirm').click()");
  assert.match(await run("document.getElementById('toastMessage').textContent"), /Stick .*slot 6/);
  await run("document.getElementById('giveButton').click()");
  assert.equal(await run("document.getElementById('giveConfirm').disabled"), true);
  await run("document.getElementById('weaponDialog').close(); document.getElementById('storageTab').click(); document.getElementById('scanStorage').click()");
  assert.match(await run("document.querySelector('#storageList button').innerText"), /Vault.*5 blocks/s);
  await run("document.getElementById('storageSearch').value='diamond sword'; document.getElementById('storageSearch').oninput()");
  assert.equal(await run("document.querySelectorAll('#storageList button').length"),1);
  await run("document.querySelector('#storageList button').click()");
  assert.equal(await run("document.querySelectorAll('.rack .vacant').length"),53);
  assert.equal(await run("document.getElementById('playerTitle').textContent"),"Vault");
  await run("document.getElementById('itemSearch').value=''; document.getElementById('itemSearch').dispatchEvent(new Event('input')); document.getElementById('bulkButton').click(); document.getElementById('saveButton').click()");
  assert.match(await run("document.getElementById('toastMessage').textContent"), /Enchanted 4 slots for Vault/);
  await run("document.getElementById('giveButton').click(); document.getElementById('giveConfirm').click()");
  assert.equal(await run("document.querySelectorAll('.rack .slot').length"),7);
  await run("document.getElementById('playersTab').click()");
  assert.equal(await run("document.getElementById('playerTitle').textContent"),"Explorer");
  await run("document.getElementById('storageTab').click(); document.querySelector('#storageList button').click()");
  assert.match(await run("document.getElementById('inventorySubtitle').textContent"), /7 \/ 54/);
  console.log("Electron inventory and storage preview passed");
  app.exit(0);
} catch (error) {
  console.error(error);
  app.exit(1);
}
});
