import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

const htmlUrl = new URL("../src/renderer/index.html", import.meta.url);
const appUrl = new URL("../src/renderer/app.js", import.meta.url);

test("every dialog dismiss control is a non-submitting button with an explicit close handler", async () => {
  const [html, app] = await Promise.all([
    fs.readFile(htmlUrl, "utf8"),
    fs.readFile(appUrl, "utf8")
  ]);
  const dialogCount = [...html.matchAll(/<dialog\b/g)].length;
  const explicitCloseButtons = [...html.matchAll(/<button[^>]*type="button"[^>]*data-close-dialog[^>]*>/g)].length;

  assert.equal(dialogCount, 5);
  assert.equal(explicitCloseButtons, 10);
  assert.match(app, /querySelectorAll\("\[data-close-dialog\]"\)/);
  assert.match(app, /closest\("dialog"\)\?\.close\("cancel"\)/);
});

test("manual enchantments are directly available for every item", async () => {
  const [html, app] = await Promise.all([
    fs.readFile(htmlUrl, "utf8"),
    fs.readFile(appUrl, "utf8")
  ]);
  assert.match(html, /data-power-tab="custom"[^>]*>.*Manual enchantment/);
  assert.match(html, /id="enchantmentSelect"/);
  assert.match(html, /id="levelInput"[^>]*min="1"[^>]*max="32767"/);
  assert.match(html, /id="manualFromEmpty"/);
  assert.doesNotMatch(app, /customTab\.hidden\s*=\s*state\.guidedMode/);
  assert.doesNotMatch(app, /tab === "custom" && state\.guidedMode/);
});
