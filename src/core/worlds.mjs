import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

async function directoriesAt(root) {
  try {
    const entries = await fs.readdir(root, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory()).map((entry) => path.join(root, entry.name));
  } catch {
    return [];
  }
}

export async function candidateWorldRoots(env = process.env) {
  const roots = [];
  const local = env.LOCALAPPDATA;
  const roaming = env.APPDATA;
  if (local) {
    roots.push(path.join(local, "Packages", "Microsoft.MinecraftUWP_8wekyb3d8bbwe", "LocalState", "games", "com.mojang", "minecraftWorlds"));
    roots.push(path.join(local, "Packages", "Microsoft.MinecraftWindowsBeta_8wekyb3d8bbwe", "LocalState", "games", "com.mojang", "minecraftWorlds"));
  }
  for (const edition of ["Minecraft Bedrock", "Minecraft Bedrock Preview"]) {
    if (!roaming) continue;
    const usersRoot = path.join(roaming, edition, "Users");
    for (const userDir of await directoriesAt(usersRoot)) {
      roots.push(path.join(userDir, "games", "com.mojang", "minecraftWorlds"));
    }
  }
  return [...new Set(roots.map((root) => path.resolve(root)))];
}

export async function discoverWorlds(extraRoots = []) {
  const roots = [...await candidateWorldRoots(), ...extraRoots.map((root) => path.resolve(root))];
  const worlds = [];
  for (const root of [...new Set(roots)]) {
    for (const folder of await directoriesAt(root)) {
      try {
        await fs.access(path.join(folder, "db"));
        const name = (await fs.readFile(path.join(folder, "levelname.txt"), "utf8").catch(() => path.basename(folder))).trim() || path.basename(folder);
        const stat = await fs.stat(path.join(folder, "level.dat")).catch(() => fs.stat(folder));
        const iconPath = path.join(folder, "world_icon.jpeg");
        const hasIcon = await fs.access(iconPath).then(() => true).catch(() => false);
        worlds.push({
          id: Buffer.from(path.resolve(folder), "utf8").toString("base64url"),
          name,
          folderName: path.basename(folder),
          path: path.resolve(folder),
          modifiedAt: stat.mtime.toISOString(),
          source: root.includes("Minecraft Bedrock Preview") || root.includes("MinecraftWindowsBeta") ? "Preview" : "Bedrock",
          iconDataUrl: hasIcon ? `data:image/jpeg;base64,${(await fs.readFile(iconPath)).toString("base64")}` : null
        });
      } catch {
        // A directory without a database is not a Bedrock world.
      }
    }
  }
  return worlds.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}

export async function chooseWorldFolder(dialog) {
  const result = await dialog.showOpenDialog({
    title: "Choose a Minecraft Bedrock world folder",
    properties: ["openDirectory"]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  let selected = path.resolve(result.filePaths[0]);
  if (path.basename(selected).toLowerCase() === "db") selected = path.dirname(selected);
  await fs.access(path.join(selected, "db", "CURRENT"));
  return selected;
}

export function backupDestination(worldPath, date = new Date()) {
  const stamp = date.toISOString().replaceAll(":", "-").replace(".", "-");
  return path.join(path.dirname(worldPath), ".enchant-backups", `${path.basename(worldPath)}-${stamp}`);
}

export async function backupWorld(worldPath, metadata = {}) {
  const destination = backupDestination(worldPath);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.cp(worldPath, destination, { recursive: true, errorOnExist: true, force: false });
  const record = {
    version: 1,
    createdAt: new Date().toISOString(),
    worldFolder: path.basename(worldPath),
    ...metadata
  };
  await fs.writeFile(path.join(destination, ".enchant-backup.json"), JSON.stringify(record, null, 2), "utf8");
  return destination;
}

export function backupRoot(worldPath) {
  return path.join(path.dirname(worldPath), ".enchant-backups");
}

export function isBackupForWorld(worldPath, backupPath) {
  const root = path.resolve(backupRoot(worldPath));
  const target = path.resolve(backupPath);
  const relative = path.relative(root, target);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative) && path.basename(target).startsWith(`${path.basename(worldPath)}-`);
}

export async function listBackups(worldPath) {
  const root = backupRoot(worldPath);
  const folders = await directoriesAt(root);
  const backups = [];
  for (const folder of folders) {
    if (!isBackupForWorld(worldPath, folder)) continue;
    try {
      const metadata = JSON.parse(await fs.readFile(path.join(folder, ".enchant-backup.json"), "utf8"));
      const stat = await fs.stat(folder);
      backups.push({
        id: Buffer.from(path.resolve(folder), "utf8").toString("base64url"),
        path: path.resolve(folder),
        createdAt: metadata.createdAt ?? stat.mtime.toISOString(),
        action: metadata.action ?? "Safety backup",
        playerId: metadata.playerId ?? null,
        storageId: metadata.storageId ?? null,
        playerName: metadata.playerName ?? "Player",
        itemId: metadata.itemId ?? null,
        itemName: metadata.itemName ?? "Item",
        details: Array.isArray(metadata.details) ? metadata.details : []
      });
    } catch {
      // Older backups without metadata stay on disk but are not offered as one-click undo points.
    }
  }
  return backups.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function platformSummary() {
  return `${os.type()} ${os.release()}`;
}
