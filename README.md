# Enchant Bedrock

Enchant Bedrock is a kid-friendly Windows desktop editor for Minecraft Bedrock player inventories. It discovers both current GDK saves and legacy UWP saves, lists every player and their items, and adds enchantments beyond normal gameplay limits (for example, Knockback 255).

## Easy mode and power-ups

- Guided mode turns editing into three clear steps: choose a world, choose a player, then choose an item.
- 37 item-aware Quick Powers include Cosmic Launch, Inferno Blade, Treasure Magnet, Arrow Storm, Mega Armor, Riptide Rocket, Meteor Mace, Yeet Stick, and more.
- Manual enchantments are available for every item in both Guided and Advanced mode. Choose any enchantment and an exact level from 1 to 32,767, with one-click normal, 10, 100, 255, and maximum choices.
- Friendly nicknames make anonymous multiplayer records easy to recognize.
- Search and inventory tabs make large player and item lists manageable.
- Built-in explanations, warnings, keyboard-friendly controls, and reduced-motion support keep the interface approachable.

## Safety model

- Minecraft must be fully closed before a write.
- The app makes a complete timestamped copy of the world before every edit.
- Undo restores the affected player record or the selected container's contents from its backup.
- Undo creates another complete backup before restoring, so it is itself reversible.
- Backups are stored in a sibling `.enchant-backups` directory under `minecraftWorlds`.
- The renderer is sandboxed; filesystem and database access stay in Electron's main process.
- The database engine is the Bedrock-compatible zlib LevelDB adapter, loaded only in Electron's trusted main process.
- World and player identifiers are revalidated before database access.

Even with backups, keep a separate copy of important worlds. Bedrock's save format can change between game versions.

## Development

The project requires Windows 11, Node.js 22, and pnpm 11.19.0. The lockfile is committed so local and automated builds install the same dependency graph.

```powershell
pnpm install --frozen-lockfile
pnpm check
pnpm start
```

Build a Windows installer with:

```powershell
pnpm dist
```

The installer and block map are written to `dist/`. Generated artifacts, local preferences, backups, and Minecraft worlds are excluded from version control.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full development and safety workflow.

## Find and edit world storage

Close Minecraft, open a world, then choose **Storage → Scan storage**. Progress counts database records and containers. Results stay in memory until you leave the world. Use **Rescan storage** after playing. If a record has changed since the scan, the editor stops the save.

- Search across containers for an item, enchantment, name, dimension or coordinates. Select a result to see matching slots. Clear the item search to see everything in that container.
- Choose a player with saved coordinates to put nearby containers first. Distances are in blocks within that player's dimension.
- Open a chest, double chest, trapped chest, barrel, placed shulker box, hopper, dropper or dispenser. Use **Add item**, individual powers, bulk enchantments or repairs. Bulk actions apply to one open container at a time. Repairs include filtered slots.
- Each save backs up the world. Undo replaces the selected container's contents, including both halves of a double chest. This replaces later changes to those slots. Other containers in the same chunk keep their current contents.

Unopened loot tables are read-only. Nested boxes inside items and moving storage such as minecarts are outside this scan. Trapped chest detection uses saved terrain palettes when available. Missing terrain can leave a chest labeled as ordinary.

## Give equipment and arrows

Close Minecraft, open the world and select a player. Choose **Give item**, then **Weapons**, **Armor** or **Arrows**. Pick a free hotbar or backpack slot. Weapons and armor can start with a power. Armor goes into the chosen slot and leaves worn gear alone. For arrows, choose a type and a stack size from 1 to 64. Review the preview and confirm. If the backpack is full, free a slot in Minecraft first. Undo restores the player's entire saved record from the backup.

## Inventory and repairs

Use **Slots** to see occupied rows by location. Hover or focus an item for its name and powers. Purple marks enchanted gear and amber shows durability lost. **Details** switches to labeled cards. Some items share a generic block icon.

**Repair everything** previews all damaged items for the selected player across the backpack, armor, offhand and Ender chest, including filtered and unchecked items. Confirm to reset positive integer wear in `tag.Damage` with one backup. Top-level item metadata, anvil costs and enchantments stay intact. Undo restores the whole player record.

## Enchant several items

Close Minecraft and select a player. **Enchant all** covers every occupied slot, including armor, the offhand and the Ender chest. Search or choose a tab to narrow the list. **Enchant shown** uses the filtered list. Checking boxes overrides the filter and keeps selections across tabs until you clear them.

- **Smart loadout** previews a matching quick power per item. Slots without a preset are skipped.
- **Manual enchantment** applies one power and level to every selected stack, including sticks. Bedrock may ignore effects on incompatible items.

Review the slot list before saving. Both modes keep stronger powers and unrelated enchantments. One backup covers the entire batch. Undo restores the whole player record, including other progress since the backup.

Run `pnpm test:ui` to exercise the interface with synthetic items in a hidden window.

## App updates

On startup the packaged Windows app checks the latest public stable release on GitHub. Use **Check for updates** to retry or reopen a dismissed offer. Choose **Download**, then **Install update** and confirm to close the editor and launch Windows Setup. Windows may display a warning because the installer is unsigned.

The app verifies the versioned installer against GitHub's published file size and SHA-256 digest before offering installation and again before launching it. This checks file integrity and relies on the security of the GitHub release account. No world or player information is sent. Editing works offline. Existing versions without this feature need one manual upgrade.

## GitHub automation

- **CI** runs on every pull request and push to `main` or `master`. A Windows runner performs syntax checks, executes the full test suite (including the temporary Bedrock LevelDB integration test), builds the NSIS installer, and uploads it with a SHA-256 manifest as a 14-day workflow artifact.
- **Release** runs when a `vMAJOR.MINOR.PATCH` tag is pushed. The tag must exactly match the version in `package.json`; the workflow repeats all checks, builds the installer, creates `SHA256SUMS.txt`, and publishes the files in a GitHub Release.
- **Dependabot** checks npm and GitHub Actions dependencies weekly.

After updating `package.json` and adding a matching version heading to `CHANGELOG.md`, push the release commit and its tag. For example, for version `0.4.0` run

```powershell
git tag v0.4.0
git push --atomic origin HEAD:master refs/tags/v0.4.0
```

The installer is not commercially code-signed. Users may therefore see a Windows SmartScreen warning even when its SHA-256 checksum matches the release checksum file.

## Supported save locations

- GDK stable: `%APPDATA%\Minecraft Bedrock\Users\<account>\games\com.mojang\minecraftWorlds`
- GDK Preview: `%APPDATA%\Minecraft Bedrock Preview\Users\<account>\games\com.mojang\minecraftWorlds`
- Legacy UWP stable and Preview under `%LOCALAPPDATA%\Packages`
- Any manually selected Bedrock world folder

## Current scope

The editor handles local and Xbox player inventories and supported placed storage in local Bedrock saves. Active Realms and live server data are outside its scope.

## License

Enchant Bedrock is open-source software released under the [MIT License](LICENSE). You may use, copy, modify, merge, publish, distribute, sublicense, and sell copies subject to the license terms. The software is provided without warranty.
