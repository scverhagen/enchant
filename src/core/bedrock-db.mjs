import { LevelDB } from "@8crafter/leveldb-zlib/node";
import nbt from "prismarine-nbt";
import path from "node:path";
import { listItems, playerDisplayName, applyEnchantments, removeEnchantment as removeEnchantmentFromDocument } from "./nbt-items.mjs";

function isPlayerKey(buffer) {
  const text = buffer.toString("utf8");
  return text === "~local_player" || /^player_[^\0]+$/.test(text);
}

async function parsePlayer(raw) {
  const result = await nbt.parse(raw, "little");
  return result.parsed;
}

async function withDb(worldPath, createIfMissing, callback) {
  const db = new LevelDB(path.join(worldPath, "db"), { createIfMissing });
  await db.open();
  try {
    return await callback(db);
  } finally {
    await db.close();
  }
}

export async function listPlayers(worldPath) {
  return withDb(worldPath, false, async (db) => {
    const players = [];
    for await (const [key, raw] of db.getIterator({ keys: true, keyAsBuffer: true, values: true, valueAsBuffer: true })) {
      if (!isPlayerKey(key)) continue;
      try {
        const document = await parsePlayer(raw);
        const keyText = key.toString("utf8");
        players.push({
          id: key.toString("base64url"),
          key: keyText,
          name: playerDisplayName(document, keyText),
          itemCount: listItems(document).length,
          isLocal: keyText === "~local_player"
        });
      } catch (error) {
        players.push({
          id: key.toString("base64url"),
          key: key.toString("utf8"),
          name: key.toString("utf8"),
          itemCount: 0,
          isLocal: false,
          warning: `Could not parse player data: ${error.message}`
        });
      }
    }
    return players.sort((a, b) => Number(b.isLocal) - Number(a.isLocal) || a.name.localeCompare(b.name));
  });
}

function playerKeyFromId(playerId) {
  const key = Buffer.from(playerId, "base64url");
  if (!isPlayerKey(key)) throw new Error("Invalid player record.");
  return key;
}

export async function getInventory(worldPath, playerId) {
  return withDb(worldPath, false, async (db) => {
    const key = playerKeyFromId(playerId);
    const raw = await db.get(key);
    const document = await parsePlayer(raw);
    return listItems(document);
  });
}

function itemLocation(itemId) {
  const separator = itemId.lastIndexOf(":");
  if (separator < 1) throw new Error("Invalid item selection.");
  return { container: itemId.slice(0, separator), index: Number(itemId.slice(separator + 1)) };
}

export async function enchantItem(worldPath, playerId, itemId, enchantments) {
  return withDb(worldPath, false, async (db) => {
    const key = playerKeyFromId(playerId);
    const raw = await db.get(key);
    const document = await parsePlayer(raw);
    const { container, index } = itemLocation(itemId);
    const updatedEnchantments = applyEnchantments(document, container, index, enchantments);
    const output = nbt.writeUncompressed(document, "little");
    await db.put(key, output);
    return { enchantments: updatedEnchantments };
  });
}

export async function removeEnchantment(worldPath, playerId, itemId, enchantmentId) {
  return withDb(worldPath, false, async (db) => {
    const key = playerKeyFromId(playerId);
    const raw = await db.get(key);
    const document = await parsePlayer(raw);
    const { container, index } = itemLocation(itemId);
    const enchantments = removeEnchantmentFromDocument(document, container, index, Number(enchantmentId));
    await db.put(key, nbt.writeUncompressed(document, "little"));
    return { enchantments };
  });
}

export async function restorePlayerRecord(worldPath, backupWorldPath, playerId) {
  const key = playerKeyFromId(playerId);
  const original = await withDb(backupWorldPath, false, (db) => db.get(key));
  if (!original) throw new Error("That backup does not contain this player.");
  await parsePlayer(original);
  await withDb(worldPath, false, (db) => db.put(key, original));
  return true;
}
