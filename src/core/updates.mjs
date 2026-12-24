import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";

const repo = "scverhagen/enchant";
const latest = `https://api.github.com/repos/${repo}/releases/latest`;
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function selectUpdate(current, release) {
  if (release.draft || release.prerelease || !release.tag_name?.startsWith("v")) return null;
  const version = release.tag_name.slice(1);
  if (!stable.test(version) || !stable.test(current)) return null;
  const installed = current.split(".").map(BigInt);
  const differences = version.split(".").map((v, i) => BigInt(v) - installed[i]);
  if (!(differences.find(d => d !== 0n) > 0n)) return null;
  const name = `Enchant-Bedrock-Setup-${version}.exe`;
  const url = `https://github.com/${repo}/releases/download/v${version}/${name}`;
  const asset = release.assets?.find(a => a.name === name && a.browser_download_url === url);
  if (!asset || !Number.isSafeInteger(asset.size) || asset.size <= 0 || asset.size > 512 * 1024 ** 2 ||
      !/^sha256:[a-f0-9]{64}$/i.test(asset.digest)) {
    throw new Error("GitHub has no verifiable installer for this version. Try again later.");
  }
  return { version, name, url, size: asset.size, hash: asset.digest.slice(7).toLowerCase() };
}

export async function checkForUpdate(current, request = fetch) {
  const response = await request(latest, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "Enchant-Bedrock" },
    redirect: "error", signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error("Could not check GitHub for updates.");
  return selectUpdate(current, await response.json());
}

export async function verifyInstaller(file, update) {
  const hash = createHash("sha256");
  let size = 0;
  for await (const chunk of createReadStream(file)) {
    hash.update(chunk);
    size += chunk.length;
    if (size > update.size) break;
  }
  if (size !== update.size || hash.digest("hex") !== update.hash) {
    throw new Error("The installer failed verification. Download it again.");
  }
}

export async function downloadInstaller(update, folder, progress, request = fetch) {
  const signal = AbortSignal.timeout(15 * 60 * 1000);
  const response = await request(update.url, { signal });
  const url = new URL(response.url);
  if (url.protocol !== "https:" || !["github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"].includes(url.host) ||
      response.status !== 200 || !response.body) throw new Error("Unexpected GitHub download response.");
  const dir = await mkdtemp(path.join(folder, "Enchant-update-"));
  const file = path.join(dir, update.name);
  try {
    let received = 0, last = -1;
    await pipeline(response.body, async function* (source) {
      for await (const chunk of source) {
        received += chunk.length;
        if (received > update.size) throw new Error("Installer exceeds the expected size.");
        const percent = Math.floor(100 * received / update.size);
        if (percent !== last) {
          last = percent;
          progress(percent);
        }
        yield chunk;
      }
    }, createWriteStream(file, { flags: "wx" }), { signal });
    await verifyInstaller(file, update);
    return file;
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
}
