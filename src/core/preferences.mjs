import fs from "node:fs/promises";
import path from "node:path";

const DEFAULTS = Object.freeze({ guidedMode: true, playerAliases: {} });

export async function readPreferences(filePath) {
  try {
    const parsed = JSON.parse(await fs.readFile(filePath, "utf8"));
    return {
      guidedMode: parsed.guidedMode !== false,
      playerAliases: parsed.playerAliases && typeof parsed.playerAliases === "object" ? parsed.playerAliases : {}
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export async function writePreferences(filePath, preferences) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(preferences, null, 2), "utf8");
  await fs.rename(temporary, filePath);
}

export function sanitizePlayerAlias(value) {
  const alias = String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (alias.length > 24) throw new Error("A nickname can be at most 24 characters.");
  return alias;
}

export async function setPlayerAlias(filePath, worldId, playerId, aliasValue) {
  const preferences = await readPreferences(filePath);
  const alias = sanitizePlayerAlias(aliasValue);
  const worldAliases = { ...(preferences.playerAliases[worldId] ?? {}) };
  if (alias) worldAliases[playerId] = alias;
  else delete worldAliases[playerId];
  preferences.playerAliases[worldId] = worldAliases;
  await writePreferences(filePath, preferences);
  return preferences;
}

export async function setGuidedMode(filePath, guidedMode) {
  const preferences = await readPreferences(filePath);
  preferences.guidedMode = Boolean(guidedMode);
  await writePreferences(filePath, preferences);
  return preferences;
}
