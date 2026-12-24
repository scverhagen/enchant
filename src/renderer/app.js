const api = window.enchantAPI;
const checked = new Set();
let shown = [];
let batch = null;
const state = {
  worlds: [], enchantments: [], presets: [], world: null, players: [], player: null,
  items: [], backups: [], container: "all", itemQuery: "", playerQuery: "",
  selectedItem: null, selectedPreset: null, powerTab: "quick", guidedMode: true
};

const $ = (id) => document.getElementById(id);
const worldsView = $("worldsView");
const editorView = $("editorView");
const worldGrid = $("worldGrid");
const playerList = $("playerList");
const itemsGrid = $("itemsGrid");
const enchantDialog = $("enchantDialog");
const aliasDialog = $("aliasDialog");
const historyDialog = $("historyDialog");
let toastTimer;
let toastAction = null;

function escapeHtml(value) {
  const node = document.createElement("div");
  node.textContent = String(value ?? "");
  return node.innerHTML.replaceAll('"', "&quot;");
}

function setLoading(active, text = "Reading world...", hint = "This can take a moment for big worlds.") {
  document.querySelectorAll("main, header, dialog, #toast, #updateBar").forEach(node => { node.inert = active; });
  $("loading").hidden = !active;
  $("loadingText").textContent = text;
  $("loadingHint").textContent = hint;
}

function toast(message, { error = false, actionLabel = "", action = null, duration = 6000 } = {}) {
  clearTimeout(toastTimer);
  const element = $("toast");
  (document.querySelector("dialog[open]") || document.body).append(element);
  $("toastMessage").textContent = message;
  element.className = `toast show${error ? " error" : ""}`;
  toastAction = action;
  $("toastAction").hidden = !action;
  $("toastAction").textContent = actionLabel;
  toastTimer = setTimeout(() => { element.className = "toast"; toastAction = null; }, error ? 9000 : duration);
}

function messageOf(error) {
  return error?.message?.replace(/^Error invoking remote method '[^']+': Error: /, "") || String(error);
}

function formatDate(value, includeTime = false) {
  return new Intl.DateTimeFormat(undefined, includeTime
    ? { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
    : { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

function enchantmentById(id) {
  return state.enchantments.find((entry) => entry.id === Number(id));
}

function applyMode() {
  document.body.classList.toggle("advanced-mode", !state.guidedMode);
  $("modeToggle").setAttribute("aria-pressed", String(state.guidedMode));
  $("modeLabel").textContent = state.guidedMode ? "Guided mode" : "Advanced mode";
}

function renderWorlds() {
  const query = $("worldSearch").value.trim().toLowerCase();
  const matches = state.worlds.filter(world => world.name.toLowerCase().includes(query));
  $("worldCount").textContent = `${matches.length} world${matches.length === 1 ? "" : "s"}${query ? " matching your search" : " on this computer"}`;
  $("worldEmpty").hidden = state.worlds.length > 0;
  worldGrid.innerHTML = matches.map((world) => `
    <button class="world-card" data-world-id="${world.id}" aria-label="Open ${escapeHtml(world.name)}">
      <div class="world-art ${world.iconDataUrl ? "" : "no-icon"}">
        ${world.iconDataUrl ? `<img src="${escapeHtml(world.iconDataUrl)}" alt="">` : ""}
        <span class="edition">${escapeHtml(world.source).toUpperCase()}</span>
      </div>
      <div class="world-info">
        <h3>${escapeHtml(world.name)}</h3>
        <div class="world-meta"><span>Ready to open</span><span>Played ${formatDate(world.modifiedAt)}</span></div>
      </div><span class="arrow">&rarr;</span>
    </button>`).join("");
  worldGrid.querySelectorAll("[data-world-id]").forEach((button) => button.addEventListener("click", () => openWorld(button.dataset.worldId)));
}

function showWorlds() {
  storageCache = previousPlayer = null;
  $("storageSearch").value = "";
  leaveStorage();
  $("toast").className = "toast";
  toastAction = null;
  state.world = state.player = null;
  worldsView.classList.add("active");
  editorView.classList.remove("active");
  $("worldSwitcher").hidden = true;
}

async function openWorld(worldId) {
  state.world = state.worlds.find((world) => world.id === worldId);
  if (!state.world) return;
  setLoading(true, `Opening ${state.world.name}...`, "Finding players and their items.");
  try {
    [state.players, state.backups] = await Promise.all([api.listPlayers(worldId), api.listBackups(worldId)]);
    state.player = null;
    state.playerQuery = $("playerSearch").value = "";
    $("inventorySubtitle").textContent = "";
    resetInventory();
    state.items = [];
    worldsView.classList.remove("active");
    editorView.classList.add("active");
    $("worldSwitcher").hidden = false;
    $("currentWorldName").textContent = state.world.name;
    $("playerTitle").textContent = "Choose a player";
    $("nicknameButton").hidden = true;
    renderPlayers();
    renderItems();
    const firstUsable = state.players.find((player) => !player.warning);
    if (firstUsable) await openPlayer(firstUsable.id);
  } catch (error) {
    toast(messageOf(error), { error: true });
  } finally { setLoading(false); }
}

function renderPlayers() {
  const query = state.playerQuery.toLowerCase();
  const visible = state.players.filter((player) => `${player.name} ${player.originalName} ${player.key}`.toLowerCase().includes(query));
  $("playerCount").textContent = state.players.length;
  playerList.innerHTML = visible.map((player) => `
    <button class="player-row ${state.player?.id === player.id ? "active" : ""}" data-player-id="${player.id}" ${player.warning ? "disabled" : ""} title="${escapeHtml(player.warning || player.key)}">
      <span class="avatar">${escapeHtml(player.name.slice(0, 1).toUpperCase())}</span>
      <span><strong>${escapeHtml(player.name)}${player.alias ? '<span class="alias-mark">NICKNAME</span>' : ""}</strong><small>${player.isLocal ? "THIS COMPUTER" : `${player.itemCount} ITEM${player.itemCount === 1 ? "" : "S"}`}</small></span>
      <span class="chevron">&rsaquo;</span>
    </button>`).join("");
  playerList.querySelectorAll("[data-player-id]").forEach((button) => button.addEventListener("click", () => openPlayer(button.dataset.playerId)));
}

async function openPlayer(playerId) {
  leaveStorage();
  const player = state.players.find((entry) => entry.id === playerId);
  if (!player) return;
  resetInventory();
  state.player = player;
  renderPlayers();
  setLoading(true, `Opening ${player.name}'s items...`, "Checking backpack, armor, hands, and Ender Chest.");
  try {
    state.items = await api.getInventory(state.world.id, playerId);
    $("playerTitle").textContent = player.name;
    $("inventorySubtitle").textContent = "Open an item to edit it, or check slots to enchant them together.";
    $("nicknameButton").hidden = false;
    $("nicknameButton").innerHTML = player.alias ? "&#9998; Change nickname" : "&#9998; Add nickname";
    renderItems();
  } catch (error) {
    state.player = null;
    $("playerTitle").textContent = "Choose a player";
    $("nicknameButton").hidden = true;
    $("inventorySubtitle").textContent = "";
    renderPlayers();
    renderItems();
    toast(messageOf(error), { error: true });
  }
  finally { setLoading(false); }
}

let storageCache = null;
let activeBox = null;
let previousPlayer = null;
function sourceMode(storage) {
  editorView.classList.toggle("storage-mode", storage);
  $("storageTab").classList.toggle("active", storage);
  $("playersTab").classList.toggle("active", !storage);
  $("playerPanel").hidden = $("containerTabs").hidden = storage;
  $("storagePanel").hidden = !storage;
  $("sourceLabel").textContent = storage ? "WORLD STORAGE" : "PLAYER INVENTORY";
  $("giveButton").textContent = storage ? "＋ Add item" : "＋ Give item";
}
function leaveStorage() {
  activeBox = null;
  sourceMode(false);
}

function openBox(box) {
  resetInventory();
  activeBox = box;
  state.player = box;
  state.items = box?.locked ? [] : box?.items ?? [];
  $("nicknameButton").hidden = true;
  $("playerTitle").textContent = box?.name ?? "World storage";
  $("inventorySubtitle").textContent = box ? `${box.type} · ${box.location} · ${box.items.length} / ${box.capacity} slots` :
    storageCache ? "Search all storage by item, power, container name, dimension or coordinates." :
    "Scan this world to find chests, barrels, shulker boxes, hoppers, dispensers and droppers.";
  renderItems();
  $("giveButton").hidden = !box || box.locked;
  if (!box || box.locked) {
    $("itemEmpty").querySelector("h3").textContent = box ? "Open this loot container in Minecraft first." :
      storageCache ? (storageCache.storage.length ? "Choose a container from the list" : "No supported storage found") : "Start with Scan storage";
  }
  renderStorage();
}

function renderStorage() {
  const query = $("storageSearch").value.trim().toLowerCase();
  const player = state.players.find(p => p.id === $("nearPlayer").value);
  const rows = [];
  for (const box of storageCache?.storage ?? []) {
    const matches = query ? box.items.filter(i => matchesItem(i,query)) : [];
    if (!matches.length && !`${box.name} ${box.type} ${box.location}`.toLowerCase().includes(query)) continue;
    const distance = player && box.dimension === player.dimension ?
      Math.hypot(...box.position.map((v,i) => v - player.position[i])) : Infinity;
    rows.push({ box, distance, matches });
  }
  rows.sort((a,b) => a.distance - b.distance || a.box.name.localeCompare(b.box.name));
  $("scanSummary").textContent = storageCache ?
    `${rows.length} of ${storageCache.storage.length} containers · ${storageCache.scanned} records${storageCache.skipped ? ` · ${storageCache.skipped} unreadable` : ""}` :
    "Close Minecraft first. Results stay here until you leave the world.";
  $("storageList").innerHTML = rows.map(({box, distance, matches}, index) =>
    `<button class="${activeBox === box ? "active" : ""}" data-storage="${index}" aria-pressed="${activeBox === box}">
      <strong>${escapeHtml(box.name)}</strong>
      <small>${escapeHtml(box.type)} · ${box.items.length}/${box.capacity}${Number.isFinite(distance) ? ` · ${Math.round(distance)} blocks` : ""}</small>
      <small>${escapeHtml(box.location)}</small>
      ${query && matches.length ? `<em>${escapeHtml(matches[0].displayName)} · ${matches.length} matching slots</em>` : ""}
    </button>`).join("") || (storageCache && query ? "<p>No matches. Try a shorter name.</p>" : "");
  $("storageList").querySelectorAll("button").forEach((button,i) => {
    button.onclick = () => {
      openBox(rows[i].box);
      if (query && rows[i].matches.length) {
        state.itemQuery = $("itemSearch").value = query;
        renderItems();
      }
    };
  });
}

function enterStorage() {
  if (!editorView.classList.contains("storage-mode")) previousPlayer = state.player;
  sourceMode(true);
  const nearby = state.players.filter(p => p.position?.length === 3 && p.position.every(Number.isFinite));
  $("nearPlayer").replaceChildren(new Option("Name only", ""), ...nearby.map(p => new Option(p.name,p.id)));
  $("nearPlayer").value = nearby.find(p => p.id === previousPlayer?.id)?.id ?? "";
  $("scanStorage").textContent = storageCache ? "Rescan storage" : "Scan storage";
  openBox(activeBox);
}
$("storageTab").onclick = enterStorage;
$("playersTab").onclick = () => {
  if ($("storagePanel").hidden) return;
  if (previousPlayer) return openPlayer(previousPlayer.id);
  leaveStorage();
  state.player = null;
  resetInventory();
  $("playerTitle").textContent = "Choose a player";
  $("inventorySubtitle").textContent = "";
  renderItems();
};
$("storageSearch").oninput = $("nearPlayer").onchange = renderStorage;
api.onStorageProgress(({ scanned, found }) => {
  $("loadingHint").textContent = `${scanned.toLocaleString()} records checked · ${found} containers found`;
});
$("scanStorage").onclick = async () => {
  setLoading(true, "Scanning world storage…", "Looking through saved chunks in every dimension.");
  try {
    storageCache = await api.scanStorage(state.world.id);
    $("storageSearch").value = "";
    $("scanStorage").textContent = "Rescan storage";
    openBox(null);
  } catch (error) { toast(messageOf(error), {error:true}); }
  finally { setLoading(false); }
};

function updateBox(result) {
  const box = storageCache?.storage.find(b => b.id === result.storageId);
  if (box) {
    const { type, name } = box;
    Object.assign(box, result.updated, { type, name });
    box.items.forEach(item => { item.containerLabel = type; });
    if (activeBox === box) openBox(box);
    else renderStorage();
  }
}

async function store(operation, request) {
  const result = await api.editStorage({ ...request, operation, worldId: state.world.id,
    storageId: activeBox.id, revision: activeBox.revision });
  updateBox(result);
  return result;
}

function resetInventory() {
  checked.clear();
  state.items = [];
  state.selectedItem = null;
  state.itemQuery = $("itemSearch").value = "";
  state.container = "all";
  document.querySelectorAll("[data-container]").forEach(button => button.classList.toggle("active", button.dataset.container === "all"));
}

let visual = true;
let repairing = false;
function setView(value) {
  visual = value;
  $("gridView").setAttribute("aria-pressed", String(value));
  $("cardView").setAttribute("aria-pressed", String(!value));
  renderItems();
}
$("gridView").onclick = () => setView(true);
$("cardView").onclick = () => setView(false);

function slotLayout(items, markup) {
  const groups = activeBox ? [["Inventory", activeBox.type, 0, activeBox.capacity]] : [
    ["Inventory", "Hotbar", 0, 9], ["Inventory", "Backpack", 9, 27],
    ["Armor", "Armor", 0, 4], ["Offhand", "Offhand", 0, 1],
    ["EnderChestInventory", "Ender chest", 0, 27]
  ];
  const remaining = new Set(items);
  const rows = groups.map(([container, title, first, size]) => {
    const slots = Array(size).fill("");
    let count = 0;
    for (const item of remaining) {
      const index = item.slot - first;
      if (item.container !== container || !Number.isInteger(index) || index < 0 || index >= size || slots[index]) continue;
      slots[index] = markup(item);
      remaining.delete(item);
      count++;
    }
    if (!count && !activeBox) return "";
    return `<section><h3>${title} <span>${count} / ${size}</span></h3><div class="rack">
      ${slots.map((html,i) => html || `<div class="vacant" aria-hidden="true">${first+i}</div>`).join("")}</div></section>`;
  });
  if (remaining.size) rows.push(`<section><h3>Additional slots</h3><div class="rack">${[...remaining].map(markup).join("")}</div></section>`);
  return rows.join("");
}

function matchesItem(item, query) {
  return `${item.name} ${item.displayName} ${item.customName ?? ""} ${item.enchantments.map(e => e.name).join(" ")}`.toLowerCase().includes(query);
}

function renderItems() {
  const query = state.itemQuery.trim().toLowerCase();
  const visible = state.items.filter((item) =>
    (state.container === "all" || item.container === state.container) &&
    matchesItem(item, query));
  shown = visible;
  $("allCount").textContent = state.items.length;
  $("itemEmpty").style.display = visible.length || (activeBox && !activeBox.locked && !query && visual) ? "none" : "block";
  if (!visible.length) {
    $("itemEmpty").querySelector("h3").textContent = !state.player ? "Select a player to see their items" :
      !state.items.length ? (activeBox ? "Empty container" : "This player has no items yet") : query ? "No matches here. Try clearing your search." : "No items in this section";
  }
  $("viewTools").hidden = !state.items.length && !activeBox;
  $("giveButton").hidden = !state.player || !!activeBox?.locked;
  const worn = state.items.filter(item => item.damage).length;
  $("repairButton").disabled = !worn;
  $("repairButton").textContent = worn ? `⚒ Repair everything (${worn})` : "✓ No repairs needed";
  $("slotInfo").hidden = !visual || !visible.length;
  $("slotInfo").textContent = "Hover or focus a slot for details · Purple = enchanted · Amber = damaged";
  itemsGrid.classList.toggle("visual", visual);
  const describe = item => [item.customName, item.displayName, `${item.containerLabel} ${item.slot}`,
    ...item.enchantments.map(e => `${e.name} ${e.level}`), item.damage ? `${item.damage} durability lost` : ""].filter(Boolean).join(" · ");
  const markup = item => `
    <div class="slot">
    <input type="checkbox" data-check="${item.id}" aria-label="Select ${escapeHtml(item.displayName)}, ${item.containerLabel} slot ${item.slot}">
    <button class="item-card ${item.enchantments.length ? "has-powers" : ""}" data-item-id="${escapeHtml(item.id)}" aria-label="Power up ${escapeHtml(item.displayName)}, ${item.containerLabel} slot ${item.slot}">
      <span class="count">${item.count > 1 ? `×${item.count}` : ""}</span><div class="item-icon">${itemArt(item.name)}</div>
      ${item.damage ? `<span class="wear">⚒ ${item.damage}</span>` : ""}
      ${item.enchantments.length ? `<span class="power-count">${item.enchantments.length} power${item.enchantments.length === 1 ? "" : "s"}</span>` : ""}
      <h3>${escapeHtml(item.displayName)}</h3><small>${escapeHtml(item.containerLabel)} &middot; SLOT ${item.slot}</small>
      <div class="enchants">${item.enchantments.slice(0, 2).map((ench) => `<span class="enchant-chip">${escapeHtml(ench.name)} ${ench.level}</span>`).join("")}</div>
      ${item.presetCount ? '<span class="quick-badge">&#10024; QUICK POWERS</span>' : ""}
    </button></div>`;
  itemsGrid.innerHTML = visual ? slotLayout(visible, markup) : visible.map(markup).join("");
  itemsGrid.querySelectorAll(".slot").forEach(slot => {
    const item = visible.find(entry => entry.id === slot.firstElementChild.dataset.check);
    slot.title = describe(item);
    slot.onmouseenter = () => { $("slotInfo").textContent = slot.title; };
    slot.addEventListener("focusin", slot.onmouseenter);
  });
  updateSelection();
  itemsGrid.querySelectorAll("[data-item-id]").forEach((button) => button.addEventListener("click", () => openEnchant(button.dataset.itemId)));
}

function updateSelection() {
  const count = shown.filter(item => checked.has(item.id)).length;
  $("batchBar").hidden = !state.items.length;
  $("selectShown").disabled = !shown.length;
  $("selectShown").checked = count > 0 && count === shown.length;
  $("selectShown").indeterminate = count > 0 && count < shown.length;
  $("shownLabel").textContent = `Select shown (${shown.length})`;
  $("clearSelection").hidden = !checked.size;
  $("selectionStatus").textContent = checked.size ? `${checked.size} selected${checked.size > count ? ` · ${checked.size - count} hidden` : ""}` :
    `${shown.filter(item => item.enchantments.length).length} enchanted`;
  $("bulkButton").disabled = !checked.size && !shown.length;
  $("bulkButton").textContent = checked.size ? `✦ Enchant selected (${checked.size})` :
    `✦ Enchant ${shown.length === state.items.length ? "all" : "shown"} (${shown.length})`;
  itemsGrid.querySelectorAll("[data-check]").forEach(box => { box.checked = checked.has(box.dataset.check); });
}

itemsGrid.addEventListener("change", ({target}) => {
  if (!target.dataset.check) return;
  if (target.checked) checked.add(target.dataset.check);
  else checked.delete(target.dataset.check);
  updateSelection();
});
$("selectShown").onchange = event => {
  for (const item of shown) {
    if (event.target.checked) checked.add(item.id);
    else checked.delete(item.id);
  }
  updateSelection();
};
$("clearSelection").onclick = () => { checked.clear(); updateSelection(); };
$("worldSearch").oninput = renderWorlds;

function matchingPresets(item) {
  const categories = new Set(item.categories);
  return state.presets.filter((preset) => preset.categories.some((category) => categories.has(category)));
}

function setPowerTab(tab) {
  $("levelInput").disabled = tab !== "custom";
  state.powerTab = tab;
  $("powerTabs").querySelectorAll("button").forEach((button) => button.classList.toggle("active", button.dataset.powerTab === tab));
  $("quickPowerPanel").hidden = tab !== "quick";
  $("customPowerPanel").hidden = tab !== "custom";
  updateSaveButton();
}

function renderPowerCards() {
  const presets = matchingPresets(state.selectedItem);
  if (!presets.some((preset) => preset.id === state.selectedPreset)) state.selectedPreset = presets[0]?.id ?? null;
  $("powerCardGrid").innerHTML = presets.map((preset) => `
    <button type="button" class="power-card ${state.selectedPreset === preset.id ? "active" : ""}" data-preset-id="${preset.id}">
      <span class="power-icon" aria-hidden="true">${escapeHtml(preset.icon)}</span><span><strong>${escapeHtml(preset.name)}</strong><small>${escapeHtml(preset.blurb)}</small></span>
    </button>`).join("");
  $("noPowerPresets").hidden = presets.length > 0;
  $("presetPreview").hidden = !state.selectedPreset;
  $("powerCardGrid").querySelectorAll("[data-preset-id]").forEach((button) => button.addEventListener("click", () => {
    state.selectedPreset = button.dataset.presetId;
    renderPowerCards();
    updateSaveButton();
  }));
  const selected = presets.find((preset) => preset.id === state.selectedPreset);
  if (selected) {
    $("presetPreviewIcon").textContent = selected.icon;
    $("presetPreviewName").textContent = `${selected.name} adds:`;
    $("presetPreviewDetails").textContent = selected.enchantments.map(({ id, level }) => `${enchantmentById(id)?.name ?? id} ${level}`).join(" • ");
  }
}

function renderCustomOptions() {
  const recommended = new Set(batch ? [] : state.selectedItem.recommendedEnchantmentIds);
  $("recommendationText").textContent = batch ? "Applies to every selected slot." : "★ Recommended powers appear first.";
  const ordered = [...state.enchantments].sort((a, b) => Number(recommended.has(b.id)) - Number(recommended.has(a.id)) || a.name.localeCompare(b.name));
  $("enchantmentSelect").innerHTML = ordered.map((enchantment) =>
    `<option value="${enchantment.id}">${recommended.has(enchantment.id) ? "&#9733; " : ""}#${enchantment.id} ${escapeHtml(enchantment.name)}</option>`).join("");
  const preferred = ordered.find((entry) => recommended.has(entry.id)) ?? ordered[0];
  $("enchantmentSelect").value = String(recommended.size ? preferred.id : 12);
  updateEnchantmentExplanation();
}

function renderCurrentEnchantments() {
  $("currentEnchants").innerHTML = state.selectedItem.enchantments.length
    ? state.selectedItem.enchantments.map((enchantment) => `<span class="removable-enchant">${escapeHtml(enchantment.name)} ${enchantment.level}<button type="button" data-remove-enchantment="${enchantment.id}" aria-label="Remove ${escapeHtml(enchantment.name)}">&times;</button></span>`).join("")
    : "";
  $("currentEnchants").querySelectorAll("[data-remove-enchantment]").forEach((button) => button.addEventListener("click", () => removePower(Number(button.dataset.removeEnchantment))));
}

function updateEnchantmentExplanation() {
  const enchantment = enchantmentById($("enchantmentSelect").value);
  if (!enchantment) return;
  $("enchantmentDescription").textContent = enchantment.description;
  $("normalLevelHint").textContent = `Minecraft normally stops at level ${enchantment.normalMax}. You can go all the way to 32,767.`;
  const normalButton = $("normalLevelButton");
  normalButton.dataset.level = String(enchantment.normalMax);
  normalButton.querySelector("strong").textContent = enchantment.normalMax;
}

function previewBatch() {
  const edits = [];
  const custom = state.powerTab === "custom";
  const manual = { id: Number($("enchantmentSelect").value), level: Number($("levelInput").value) };
  const valid = !custom || $("levelInput").validity.valid;
  $("changes").innerHTML = batch.map(item => {
    const preset = custom ? null : matchingPresets(item)[0];
    const powers = custom ? [manual] : preset?.enchantments || [];
    const current = new Map(item.enchantments.map(e => [e.id, e.level]));
    const upgrades = powers.filter(e => valid && e.level > (current.get(e.id) ?? 0));
    if (upgrades.length) edits.push({ itemId: item.id, enchantments: upgrades });
    const detail = upgrades.map(e => `${enchantmentById(e.id).name} ${current.has(e.id) ? current.get(e.id) + " → " : ""}${e.level}`).join(" · ");
    return `<div class="change ${upgrades.length ? "" : "skip"}">
      <div><strong>${escapeHtml(item.displayName)} ×${item.count}</strong><small>${item.containerLabel} · Slot ${item.slot}</small></div>
      <div>${detail ? `${preset ? `<strong>${escapeHtml(preset.name)}</strong>` : ""}${escapeHtml(detail)}` :
        !valid ? "Enter a valid level" : powers.length ? "Already equal or stronger" : "Skipped · No matching preset"}</div></div>`;
  }).join("");
  $("batchSummary").textContent = valid ? `${edits.length} of ${batch.length} slots will change` : "Enter a whole level from 1 to 32,767";
  $("saveButton").disabled = !edits.length;
  $("saveButton").textContent = edits.length ? `Enchant ${edits.length} slot${edits.length === 1 ? "" : "s"}` : "No changes";
  return edits;
}

function configureDialog(bulk) {
  repairing = false;
  $("enchantmentSelect").disabled = false;
  $("powerTabs").hidden = false;
  $("batchSummary").nextElementSibling.textContent = "Stronger powers stay. One backup for the batch.";
  $("singlePresets").hidden = $("singleCurrent").hidden = bulk;
  $("smartPanel").hidden = $("batchPreview").hidden = !bulk;
  $("editKind").textContent = bulk ? "BULK ENCHANT" : "POWER UP ITEM";
  $("powerTabs").firstElementChild.textContent = bulk ? "✦ Smart loadout" : "✨ Quick powers";
  $("levelInput").value = "255";
  highlightLevel();
}

let weaponPlan;
let giftKind = "weapons";
const selectedWeapon = () => state[giftKind].find(w => w.id === $("weaponSelect").value);
function chooseKind(kind) {
  giftKind = kind;
  for (const button of $("giftKinds").children) {
    button.classList.toggle("active",button.dataset.kind === kind);
    button.setAttribute("aria-pressed",String(button.dataset.kind === kind));
  }
  $("weaponSelect").replaceChildren(...state[kind].map(w => new Option(w.name,w.id)));
  $("weaponPower").parentElement.hidden = kind === "arrows";
  $("arrowCount").disabled = $("arrowCount").parentElement.hidden = kind !== "arrows";
  chooseWeapon();
}
for (const button of $("giftKinds").children) button.onclick = () => chooseKind(button.dataset.kind);
$("arrowCount").oninput = previewWeapon;
function previewWeapon() {
  const weapon = selectedWeapon();
  const power = weapon.powers.find(p => p.id === $("weaponPower").value);
  const arrows = giftKind === "arrows";
  $("weaponArt").innerHTML = itemArt(arrows ? "minecraft:arrow" : weapon.id);
  const verb = activeBox ? "Add" : "Give";
  if (arrows) {
    const count = $("arrowCount").valueAsNumber;
    $("weaponPreview").textContent = $("arrowCount").validity.valid ?
      `${count} × ${weapon.name} → ${$("slotSelect").selectedOptions[0].text}` : "Choose a whole number from 1 to 64.";
    $("giveConfirm").textContent = `${verb} arrows`;
    return;
  }
  const effects = power?.enchantments.map(e => `${enchantmentById(e.id).name} ${e.level}`).join(" · ");
  $("weaponPreview").textContent = `${weapon.name} → ${$("slotSelect").selectedOptions[0].text}. ${effects || "No enchantments. You can add powers later."}`;
  $("giveConfirm").textContent = `${verb} ${weapon.name}`;
}
function chooseWeapon() {
  $("weaponPower").replaceChildren(new Option("No enchantments", ""),
    ...selectedWeapon().powers.map(p => new Option(`${p.icon} ${p.name}`, p.id)));
  previewWeapon();
}
$("weaponSelect").onchange = chooseWeapon;
$("slotSelect").onchange = $("weaponPower").onchange = previewWeapon;
$("giveButton").onclick = async () => {
  setLoading(true, "Looking for free slots…");
  try {
    const { id, name } = state.player;
    const { slots, revision } = activeBox ?? await api.weaponSlots(state.world.id, id);
    weaponPlan = { worldId: state.world.id, playerId: id, playerName: name, revision };
    $("weaponTitle").textContent = activeBox ? `Add to ${name}` : `Give to ${name}`;
    $("weaponLocation").textContent = `${activeBox?.location ?? state.world.name} · ${slots.length ? slots.length + " free slots" : "Full. Free a slot in Minecraft, close the game and reopen this world."}`;
    $("weaponOptions").hidden = $("giveConfirm").disabled = $("giveConfirm").hidden = !slots.length;
    if (slots.length) {
      $("slotSelect").replaceChildren(...slots.map(s => new Option(`${activeBox ? "Slot" : s < 9 ? "Hotbar" : "Backpack"} ${s}`, s)));
      $("arrowCount").value = "64";
      chooseKind("weapons");
    } else $("weaponArt").replaceChildren();
    setLoading(false);
    $("weaponDialog").showModal();
  } catch (error) { toast(messageOf(error), { error: true }); }
  finally { setLoading(false); }
};
$("weaponForm").onsubmit = async event => {
  event.preventDefault();
  if ($("giveConfirm").disabled) return;
  const weapon = selectedWeapon();
  const slot = Number($("slotSelect").value);
  $("giveConfirm").disabled = true;
  $("giveConfirm").textContent = "Backing up and saving…";
  setLoading(true, "Backing up your world…");
  try {
    const quantity = giftKind === "arrows" ? $("arrowCount").valueAsNumber : 1;
    const choice = { ...weaponPlan, weaponId: weapon.id, slot, quantity, presetId: $("weaponPower").value || null };
    const result = activeBox ? await store("give", choice) : await api.giveWeapon(choice);
    $("weaponDialog").close();
    if (!activeBox) await openPlayer(weaponPlan.playerId);
    if (!activeBox && state.player) {
      state.player.itemCount = state.items.length;
      renderPlayers();
      const added = state.items.find(i => i.container === "Inventory" && i.slot === slot);
      if (added) itemsGrid.querySelector(`[data-item-id="${added.id}"]`)?.focus();
    }
    toast(`${activeBox ? "Added" : "Gave"} ${quantity} × ${weapon.name} to ${weaponPlan.playerName} in slot ${slot}.`,
      { actionLabel: "Undo", action: () => undoBackup(result.backupId), duration: 12000 });
  } catch (error) { toast(messageOf(error), { error: true }); }
  finally { setLoading(false); $("giveConfirm").disabled = false; previewWeapon(); }
};

$("repairButton").onclick = () => {
  batch = state.items.filter(item => item.damage > 0);
  if (!batch.length) return;
  configureDialog(true);
  repairing = true;
  $("powerTabs").hidden = $("quickPowerPanel").hidden = $("customPowerPanel").hidden = true;
  $("levelInput").disabled = $("enchantmentSelect").disabled = true;
  $("editKind").textContent = "REPAIR EVERYTHING";
  $("dialogItemName").textContent = state.player.name;
  $("dialogItemLocation").textContent = activeBox ? `${activeBox.location} · All slots in this container` : `${state.world.name} · All containers, including hidden and unchecked slots`;
  $("batchSummary").textContent = `${batch.length} damaged · ${batch.reduce((n,i) => n + i.damage, 0)} durability to restore`;
  $("batchSummary").nextElementSibling.textContent = "All powers stay. One backup.";
  $("changes").innerHTML = batch.map(item => `<div class="change"><div><strong>${escapeHtml(item.displayName)}</strong>
    <small>${item.containerLabel} · Slot ${item.slot}</small></div><div>${item.damage} damage → Fully repaired</div></div>`).join("");
  $("saveButton").disabled = false;
  $("saveButton").textContent = `Repair all (${batch.length})`;
  enchantDialog.showModal();
  enchantDialog.scrollTop = $("changes").scrollTop = 0;
};

$("bulkButton").onclick = () => {
  batch = checked.size ? state.items.filter(item => checked.has(item.id)) : [...shown];
  state.selectedItem = null;
  configureDialog(true);
  $("dialogItemName").textContent = `${state.player.name} · ${batch.length} slot${batch.length === 1 ? "" : "s"}`;
  $("dialogItemLocation").textContent = activeBox?.location ?? state.world.name;
  renderCustomOptions();
  setPowerTab(state.guidedMode && batch.some(item => item.presetCount) ? "quick" : "custom");
  enchantDialog.showModal();
  enchantDialog.scrollTop = $("changes").scrollTop = 0;
};

function updateSaveButton() {
  if (batch) return previewBatch();
  const button = $("saveButton");
  const selected = state.presets.find((preset) => preset.id === state.selectedPreset);
  if (state.powerTab === "quick") {
    button.disabled = !selected;
    button.innerHTML = selected ? `<span aria-hidden="true">&#10024;</span> Add ${escapeHtml(selected.name)}` : "Choose a power first";
  } else {
    button.disabled = false;
    button.innerHTML = '<span aria-hidden="true">&#10024;</span> Add this power';
  }
}

function openEnchant(itemId) {
  batch = null;
  configureDialog(false);
  state.selectedItem = state.items.find((item) => item.id === itemId);
  if (!state.selectedItem) return;
  state.powerTab = "quick";
  state.selectedPreset = null;
  $("levelInput").value = "255";
  document.querySelectorAll(".level-choices button").forEach((button) => button.classList.toggle("active", button.dataset.level === "255"));
  $("dialogItemName").textContent = state.selectedItem.displayName;
  $("dialogItemLocation").textContent = `${state.selectedItem.containerLabel}, slot ${state.selectedItem.slot}`;
  renderPowerCards();
  renderCustomOptions();
  renderCurrentEnchantments();
  setPowerTab(state.guidedMode && state.selectedPreset ? "quick" : "custom");
  enchantDialog.showModal();
  enchantDialog.scrollTop = 0;
}

function editRequestBase() {
  return {
    worldId: state.world.id,
    playerId: state.player.id,
    playerName: state.player.name,
    itemId: state.selectedItem.id,
    itemName: state.selectedItem.displayName
  };
}

async function reloadCurrentPlayer() {
  state.items = await api.getInventory(state.world.id, state.player.id);
  if (state.selectedItem) state.selectedItem = state.items.find((item) => item.id === state.selectedItem.id) ?? null;
  renderItems();
}

async function saveEnchant(event) {
  event.preventDefault();
  if (event.submitter?.value === "cancel") {
    enchantDialog.close("cancel");
    return;
  }
  if (batch) {
    const edits = repairing ? batch : previewBatch();
    if (!edits.length) return;
    setLoading(true, "Backing up your world...");
    $("saveButton").textContent = "Backing up and saving…";
    try {
      const request = {
        worldId: state.world.id, playerId: state.player.id, playerName: state.player.name,
        revision: batch[0].revision
      };
      const result = activeBox ? await store(repairing ? "repair" : "batch", repairing ? {} : { edits }) :
        repairing ? await api.repairEverything(request) : await api.enchantBatch({ ...request, edits });
      enchantDialog.close();
      batch = null;
      checked.clear();
      if (!activeBox) await openPlayer(state.player.id);
      toast(`${repairing ? "Repaired" : "Enchanted"} ${result.changed} slot${result.changed === 1 ? "" : "s"} for ${state.player?.name || "this player"}.`,
        { actionLabel: "Undo batch", action: () => undoBackup(result.backupId), duration: 12000 });
    } catch (error) { toast(messageOf(error), { error: true }); }
    finally {
      setLoading(false);
      if (batch && repairing) $("saveButton").textContent = `Repair all (${batch.length})`;
      else if (batch) updateSaveButton();
    }
    return;
  }
  let enchantments;
  let powerName;
  if (state.powerTab === "quick") {
    const preset = state.presets.find((entry) => entry.id === state.selectedPreset);
    if (!preset) return;
    enchantments = preset.enchantments;
    powerName = preset.name;
  } else {
    enchantments = [{ id: Number($("enchantmentSelect").value), level: Number($("levelInput").value) }];
    powerName = enchantmentById(enchantments[0].id)?.name ?? "Power";
  }
  $("saveButton").disabled = true;
  $("saveButton").textContent = "Making a backup...";
  setLoading(true, "Creating a safety backup...", "Then we will add the new power.");
  try {
    const request = { ...editRequestBase(), enchantments };
    const result = activeBox ? await store("enchant", request) : await api.enchantItem(request);
    enchantDialog.close();
    if (!activeBox) await reloadCurrentPlayer();
    state.backups = await api.listBackups(state.world.id);
    toast(`${powerName} was added to ${request.itemName}!`, {
      actionLabel: "Undo",
      action: () => undoBackup(result.backupId)
    });
  } catch (error) { toast(messageOf(error), { error: true }); }
  finally { setLoading(false); updateSaveButton(); }
}

async function removePower(enchantmentId) {
  const enchantment = enchantmentById(enchantmentId);
  if (!enchantment || !window.confirm(`Remove ${enchantment.name} from this item? A backup will be made first.`)) return;
  setLoading(true, `Removing ${enchantment.name}...`, "Making a safety backup first.");
  try {
    const request = { ...editRequestBase(), enchantmentId };
    const result = activeBox ? await store("remove", request) : await api.removeEnchantment(request);
    enchantDialog.close();
    if (!activeBox) await reloadCurrentPlayer();
    if (state.selectedItem) renderCurrentEnchantments();
    state.backups = await api.listBackups(state.world.id);
    toast(`${enchantment.name} was removed.`, { actionLabel: "Undo", action: () => undoBackup(result.backupId) });
  } catch (error) { toast(messageOf(error), { error: true }); }
  finally { setLoading(false); }
}

function openAliasDialog() {
  if (!state.player) return;
  $("aliasInput").value = state.player.alias || "";
  $("aliasRecordId").textContent = `Saved player ID: ${state.player.key}`;
  aliasDialog.showModal();
  setTimeout(() => $("aliasInput").focus(), 50);
}

async function saveAlias(event) {
  event.preventDefault();
  if (event.submitter?.value === "cancel") {
    aliasDialog.close("cancel");
    return;
  }
  try {
    const alias = await api.setPlayerAlias(state.world.id, state.player.id, $("aliasInput").value);
    state.player.alias = alias;
    state.player.name = alias || state.player.originalName;
    $("playerTitle").textContent = state.player.name;
    $("nicknameButton").innerHTML = alias ? "&#9998; Change nickname" : "&#9998; Add nickname";
    renderPlayers();
    aliasDialog.close();
    toast(alias ? `We will call this player “${alias}”.` : "Nickname removed.");
  } catch (error) { toast(messageOf(error), { error: true }); }
}

function renderHistory() {
  $("emptyHistory").hidden = state.backups.length > 0;
  $("historyList").innerHTML = state.backups.map((backup) => `
    <div class="history-row">
      <span class="history-icon" aria-hidden="true">&#8634;</span>
      <span><strong>${escapeHtml(backup.action)}</strong><small>${escapeHtml(backup.playerName)} &middot; ${escapeHtml(backup.itemName)} &middot; ${formatDate(backup.createdAt, true)}</small></span>
      <button type="button" class="undo-button" data-backup-id="${backup.id}">Undo this</button>
    </div>`).join("");
  $("historyList").querySelectorAll("[data-backup-id]").forEach((button) => button.addEventListener("click", () => undoBackup(button.dataset.backupId)));
}

async function openHistory() {
  if (!state.world) return;
  setLoading(true, "Opening your safety timeline...", "Looking for backups from this world.");
  try {
    state.backups = await api.listBackups(state.world.id);
    renderHistory();
    historyDialog.showModal();
  } catch (error) { toast(messageOf(error), { error: true }); }
  finally { setLoading(false); }
}

async function undoBackup(backupId) {
  setLoading(true, "Checking the backup...");
  try {
    const backup = (await api.listBackups(state.world.id)).find(entry => entry.id === backupId);
    if (!backup) throw new Error("This backup is no longer available.");
    const target = backup.storageId ? `contents of ${backup.playerName} at ${backup.itemName}` : `${backup.playerName}’s entire player record`;
    if (!window.confirm(`Restore ${target} to ${formatDate(backup.createdAt, true)}? Later changes will be replaced. A new backup will be made first.`)) return;
    historyDialog.close();
    setLoading(true, "Undoing that change...", "Your current version is being backed up too.");
    const result = await api.undoBackup(state.world.id, backupId);
    state.backups = await api.listBackups(state.world.id);
    if (result.storageId) updateBox(result);
    else {
      state.players = await api.listPlayers(state.world.id);
      await openPlayer(result.playerId);
    }
    toast(result.message);
  } catch (error) { toast(messageOf(error), { error: true }); }
  finally { setLoading(false); }
}

async function refresh() {
  setLoading(true, "Looking for Minecraft worlds...", "Checking both new and older Bedrock save folders.");
  try { state.worlds = await api.refreshWorlds(); renderWorlds(); }
  catch (error) { toast(messageOf(error), { error: true }); }
  finally { setLoading(false); }
}

async function browse() {
  try { state.worlds = await api.chooseWorld(); renderWorlds(); }
  catch (error) { toast(`That does not look like a Bedrock world. ${messageOf(error)}`, { error: true }); }
}

$("refreshButton").addEventListener("click", refresh);
$("browseButton").addEventListener("click", browse);
$("backButton").addEventListener("click", showWorlds);
$("changeWorldButton").addEventListener("click", showWorlds);
$("helpButton").addEventListener("click", () => $("helpDialog").showModal());
$("historyButton").addEventListener("click", openHistory);
$("nicknameButton").addEventListener("click", openAliasDialog);
$("aliasForm").addEventListener("submit", saveAlias);
$("playerSearch").addEventListener("input", (event) => { state.playerQuery = event.target.value; renderPlayers(); });
$("itemSearch").addEventListener("input", (event) => { state.itemQuery = event.target.value; renderItems(); });
$("containerTabs").querySelectorAll("button").forEach((button) => button.addEventListener("click", () => {
  state.container = button.dataset.container;
  $("containerTabs").querySelectorAll("button").forEach((entry) => entry.classList.toggle("active", entry === button));
  renderItems();
}));
$("powerTabs").querySelectorAll("button").forEach((button) => button.addEventListener("click", () => setPowerTab(button.dataset.powerTab)));
$("manualFromEmpty").addEventListener("click", () => setPowerTab("custom"));
function highlightLevel() {
  $("levelInput").closest("section")?.querySelectorAll(".level-choices button").forEach((button) => button.classList.toggle("active", Number(button.dataset.level) === Number($("levelInput").value)));
}
$("levelInput").addEventListener("input", () => { highlightLevel(); updateSaveButton(); });
document.querySelectorAll(".level-choices button").forEach((button) => button.addEventListener("click", () => {
  $("levelInput").value = button.dataset.level;
  updateSaveButton();
  document.querySelectorAll(".level-choices button").forEach((entry) => entry.classList.toggle("active", entry === button));
}));
$("enchantmentSelect").addEventListener("change", () => { updateEnchantmentExplanation(); highlightLevel(); updateSaveButton(); });
document.querySelectorAll("dialog").forEach(dialog => {
  dialog.addEventListener("cancel", event => { if (dialog.inert) event.preventDefault(); });
});
$("enchantForm").addEventListener("submit", saveEnchant);
document.querySelectorAll("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => {
  button.closest("dialog")?.close("cancel");
}));
$("toastAction").addEventListener("click", () => { const action = toastAction; toastAction = null; $("toast").className = "toast"; action?.(); });
$("modeToggle").addEventListener("click", async () => {
  state.guidedMode = !state.guidedMode;
  applyMode();
  try { await api.setGuidedMode(state.guidedMode); }
  catch (error) { toast(messageOf(error), { error: true }); }
});

function setupUpdates({ updatesEnabled, installedVersion }) {
  if (!updatesEnabled) return;
  const check = $("checkUpdates"), bar = $("updateBar"), label = $("updateText");
  const action = $("updateAction"), later = $("updateLater");
  check.hidden = false;
  check.title = `Installed version ${installedVersion}`;
  later.onclick = () => { bar.hidden = true; };
  api.onUpdateProgress(percent => {
    label.textContent = percent === 100 ? "Verifying installer…" : `Downloading update · ${percent}%`;
  });
  async function run(step, silent = false) {
    check.disabled = true;
    action.hidden = true;
    later.hidden = true;
    if (!silent) {
      bar.hidden = false;
      bar.scrollIntoView({ block: "center" });
      label.textContent = { check: "Checking GitHub…", download: "Starting download…", install: "Opening Setup…" }[step];
    }
    if (step === "install") setLoading(true, "Preparing Windows Setup…", "Checking the downloaded installer.");
    try {
      const update = await api.updateAction(step);
      if (!update) {
        label.textContent = `Enchant Bedrock ${installedVersion} is up to date.`;
        later.textContent = "Dismiss";
        return;
      }
      label.textContent = update.ready ? `Version ${update.version} is verified and ready.` :
        `Enchant Bedrock ${update.version} is available. You have ${installedVersion}.`;
      action.textContent = update.ready ? "Install update" : `Download (${Math.ceil(update.size / 1048576)} MB)`;
      action.onclick = () => run(update.ready ? "install" : "download");
      action.hidden = bar.hidden = false;
      later.textContent = "Later";
    } catch {
      if (!silent) {
        label.textContent = step === "check" ? "Could not check GitHub. You can keep editing offline." :
          "Update failed. Check your connection and try again.";
        action.textContent = "Try again";
        action.onclick = () => run("check");
        action.hidden = false;
        later.textContent = "Dismiss";
      }
    } finally {
      if (step === "install") setLoading(false);
      later.hidden = check.disabled = false;
    }
  }
  check.onclick = () => run("check");
  run("check", true);
}

(async function bootstrap() {
  setLoading(true, "Finding your worlds...", "This only looks at files on this computer.");
  try {
    const data = await api.bootstrap();
    setupUpdates(data);
    state.worlds = data.worlds;
    state.enchantments = data.enchantments;
    state.presets = data.presets;
    state.weapons = data.weapons;
    state.armor = data.armor;
    state.arrows = data.arrows;
    state.guidedMode = data.preferences.guidedMode;
    applyMode();
    renderWorlds();
  } catch (error) { toast(messageOf(error), { error: true }); }
  finally { setLoading(false); }
})();
