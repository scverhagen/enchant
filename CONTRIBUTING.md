# Contributing

Enchant Bedrock edits local Minecraft Bedrock data, so changes should be small, reviewable, and tested against temporary fixtures before they ever touch a real world.

## Prerequisites

- Windows 11
- Node.js 22
- pnpm 11.19.0

The versions are recorded in `.nvmrc`, `package.json`, and the GitHub Actions workflows.

## Local workflow

```powershell
pnpm install --frozen-lockfile
pnpm check
pnpm start
```

Build the same NSIS installer produced by CI:

```powershell
pnpm dist
```

Generated files under `dist`, `release-*`, and `node_modules` are intentionally ignored.

## Safety requirements

- Never commit Minecraft worlds, `.enchant-backups`, preference files, or other user data.
- Never use a real world in automated tests. Create an isolated temporary LevelDB and remove it after the test.
- Preserve the full-world backup-before-write invariant.
- Keep filesystem and LevelDB access in Electron's main process; the renderer must remain sandboxed.
- Add a regression test for every database mutation or restore behavior.
- Visually verify UI changes in the packaged Windows application without saving to a real world.

## Pull requests

Explain the user-facing behavior, safety implications, and verification performed. CI runs syntax checks, all Node tests, and a complete Windows installer build on every pull request.

## Releases

1. Update `version` in `package.json` and update the lockfile when needed.
2. Run `pnpm check` and `pnpm dist` locally.
3. Commit and merge the release changes.
4. Create and push an exact matching tag, such as `v0.3.1` for package version `0.3.1`.

The Release workflow rejects mismatched tags, runs all checks, builds the installer, creates a SHA-256 checksum file, and publishes the assets to a GitHub Release.
