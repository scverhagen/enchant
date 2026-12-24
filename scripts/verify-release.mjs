import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(repositoryRoot, "package.json"), "utf8"));
const tag = process.argv[2] || process.env.GITHUB_REF_NAME;

if (!tag) {
  throw new Error("Pass a release tag, for example: pnpm verify:release v0.4.0");
}

const expected = `v${packageJson.version}`;
if (tag !== expected) {
  throw new Error(`Release tag ${tag} does not match package version ${packageJson.version}. Expected ${expected}.`);
}

if (!/^v\d+\.\d+\.\d+$/.test(tag)) {
  throw new Error(`Release tag ${tag} must use the stable vMAJOR.MINOR.PATCH format.`);
}

console.log(`Release metadata is valid: ${tag}`);
