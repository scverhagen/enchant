const api = window.enchantAPI;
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
  return node.innerHTML;
}

function setLoading(active, text = "Reading world...", hint = "This can take a moment for big worlds.") {
  $("loading").hidden = !active;
  $("loadingText").textContent = text;
  $("loadingHint").textContent = hint;
}

function toast(message, { error = false, actionLabel = "", action = null, duration = 6000 } = {}) {
  clearTimeout(toastTimer);
  const element = $("toast");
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
  $("worldCount").textContent = `${state.worlds.length} world${state.worlds.length === 1 ? "" : "s"} ready to play with`;
  $("worldEmpty").hidden = state.worlds.length > 0;
  worldGrid.innerHTML = state.worlds.map((world) => `
    <button class="world-card" data-world-id="${world.id}" aria-label="Open ${escapeHtml(world.name)}">
      <div class="world-art ${world.iconDataUrl ? "" : "no-icon"}" ${world.iconDataUrl ? `style="background-image:url('${world.iconDataUrl}')"` : ""}>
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
  const player = state.players.find((entry) => entry.id === playerId);
  if (!player) return;
  state.player = player;
  renderPlayers();
  setLoading(true, `Opening ${player.name}'s items...`, "Checking backpack, armor, hands, and Ender Chest.");
  try {
    state.items = await api.getInventory(state.world.id, playerId);
    $("playerTitle").textContent = player.name;
    $("inventorySubtitle").textContent = `${state.items.length} item${state.items.length === 1 ? "" : "s"} found. Click one to give it a superpower.`;
    $("nicknameButton").hidden = false;
    $("nicknameButton").innerHTML = player.alias ? "&#9998; Change nickname" : "&#9998; Add nickname";
    renderItems();
  } catch (error) { toast(messageOf(error), { error: true }); }
  finally { setLoading(false); }
}

function renderItems() {
  const query = state.itemQuery.toLowerCase();
  const visible = state.items.filter((item) =>
    (state.container === "all" || item.container === state.container) &&
    `${item.name} ${item.displayName}`.toLowerCase().includes(query));
  $("allCount").textContent = state.items.length;
  $("itemEmpty").style.display = visible.length ? "none" : "block";
  if (!visible.length) {
    $("itemEmpty").querySelector("h3").textContent = state.player ? "No items match that search" : "Select a player to see their items";
  }
  itemsGrid.innerHTML = visible.map((item) => `
    <button class="item-card ${item.enchantments.length ? "has-powers" : ""}" data-item-id="${escapeHtml(item.id)}" aria-label="Power up ${escapeHtml(item.displayName)}">
      <span class="count">&times;${item.count}</span><div class="item-icon">${escapeHtml(item.displayName.slice(0, 1))}</div>
      ${item.enchantments.length ? `<span class="power-count">${item.enchantments.length} power${item.enchantments.length === 1 ? "" : "s"}</span>` : ""}
      <h3>${escapeHtml(item.displayName)}</h3><small>${escapeHtml(item.containerLabel)} &middot; SLOT ${item.slot}</small>
      <div class="enchants">${item.enchantments.slice(0, 2).map((ench) => `<span class="enchant-chip">${escapeHtml(ench.name)} ${ench.level}</span>`).join("")}</div>
      ${item.presetCount ? '<span class="quick-badge">&#10024; QUICK POWERS</span>' : ""}
    </button>`).join("");
  itemsGrid.querySelectorAll("[data-item-id]").forEach((button) => button.addEventListener("click", () => openEnchant(button.dataset.itemId)));
}

function matchingPresets(item) {
  const categories = new Set(item.categories);
  return state.presets.filter((preset) => preset.categories.some((category) => categories.has(category)));
}

function setPowerTab(tab) {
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
  const recommended = new Set(state.selectedItem.recommendedEnchantmentIds);
  const ordered = [...state.enchantments].sort((a, b) => Number(recommended.has(b.id)) - Number(recommended.has(a.id)) || a.name.localeCompare(b.name));
  $("enchantmentSelect").innerHTML = ordered.map((enchantment) =>
    `<option value="${enchantment.id}">${recommended.has(enchantment.id) ? "&#9733; " : ""}#${enchantment.id} ${escapeHtml(enchantment.name)}</option>`).join("");
  const preferred = ordered.find((entry) => recommended.has(entry.id)) ?? ordered[0];
  $("enchantmentSelect").value = String(preferred?.id ?? 12);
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

function updateSaveButton() {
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
  setPowerTab("quick");
  enchantDialog.showModal();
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
    const result = await api.enchantItem({ ...editRequestBase(), enchantments });
    enchantDialog.close();
    await reloadCurrentPlayer();
    state.backups = await api.listBackups(state.world.id);
    toast(`${powerName} was added to ${state.selectedItem?.displayName ?? "the item"}!`, {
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
    const result = await api.removeEnchantment({ ...editRequestBase(), enchantmentId });
    await reloadCurrentPlayer();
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
  setLoading(true, "Undoing that change...", "Your current version is being backed up too.");
  try {
    const result = await api.undoBackup(state.world.id, backupId);
    historyDialog.close();
    state.backups = await api.listBackups(state.world.id);
    if (state.player?.id === result.playerId) await reloadCurrentPlayer();
    state.players = await api.listPlayers(state.world.id);
    state.player = state.players.find((player) => player.id === result.playerId) ?? state.player;
    renderPlayers();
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
$("levelInput").addEventListener("input", () => {
  $("levelInput").value = Math.min(32767, Math.max(1, Number($("levelInput").value) || 1));
  $("levelInput").closest("section")?.querySelectorAll(".level-choices button").forEach((button) => button.classList.toggle("active", Number(button.dataset.level) === Number($("levelInput").value)));
});
document.querySelectorAll(".level-choices button").forEach((button) => button.addEventListener("click", () => {
  $("levelInput").value = button.dataset.level;
  document.querySelectorAll(".level-choices button").forEach((entry) => entry.classList.toggle("active", entry === button));
}));
$("enchantmentSelect").addEventListener("change", updateEnchantmentExplanation);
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

(async function bootstrap() {
  setLoading(true, "Finding your worlds...", "This only looks at files on this computer.");
  try {
    const data = await api.bootstrap();
    state.worlds = data.worlds;
    state.enchantments = data.enchantments;
    state.presets = data.presets;
    state.guidedMode = data.preferences.guidedMode;
    $("platformText").textContent = data.platform;
    applyMode();
    renderWorlds();
  } catch (error) { toast(messageOf(error), { error: true }); }
  finally { setLoading(false); }
})();
