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
- The Undo & backups timeline can restore only the affected player from any app-created backup.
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

## Give a weapon

Close Minecraft, open the world and select a player. Choose **Give weapon**, pick a weapon and an empty hotbar or backpack slot, then optionally add a starting power. Review the preview and confirm. If the backpack is full, free a slot in Minecraft first. Undo restores the player's entire saved record from the backup.

## Inventory and repairs

Use **Slots** to see occupied rows by location. Hover or focus an item for its name and powers. Purple marks enchanted gear and amber shows durability lost. **Details** switches to labeled cards. Some items share a generic block icon.

**Repair everything** previews all damaged items for the selected player across the backpack, armor, offhand and Ender chest, including filtered and unchecked items. Confirm to reset positive integer wear in `tag.Damage` with one backup. Top-level item metadata, anvil costs and enchantments stay intact. Undo restores the whole player record.

## Enchant several items

Close Minecraft and select a player. **Enchant all** covers every occupied slot, including armor, the offhand and the Ender chest. Search or choose a tab to narrow the list. **Enchant shown** uses the filtered list. Checking boxes overrides the filter and keeps selections across tabs until you clear them.

- **Smart loadout** previews a matching quick power per item. Slots without a preset are skipped.
- **Manual enchantment** applies one power and level to every selected stack, including sticks. Bedrock may ignore effects on incompatible items.

Review the slot list before saving. Both modes keep stronger powers and unrelated enchantments. One backup covers the entire batch. Undo restores the whole player record, including other progress since the backup.

Run `pnpm test:ui` to exercise the interface with synthetic items in a hidden window.

## GitHub automation

- **CI** runs on every pull request and push to `main` or `master`. A Windows runner performs syntax checks, executes the full test suite (including the temporary Bedrock LevelDB integration test), builds the NSIS installer, and uploads it with a SHA-256 manifest as a 14-day workflow artifact.
- **Release** runs when a `vMAJOR.MINOR.PATCH` tag is pushed. The tag must exactly match the version in `package.json`; the workflow repeats all checks, builds the installer, creates `SHA256SUMS.txt`, and publishes the files in a GitHub Release.
- **Dependabot** checks npm and GitHub Actions dependencies weekly.

To release package version `0.3.1` after its release commit is on the default branch:

```powershell
git tag v0.3.1
git push origin v0.3.1
```

The installer is not commercially code-signed. Users may therefore see a Windows SmartScreen warning even when its SHA-256 checksum matches the release checksum file.

## Supported save locations

- GDK stable: `%APPDATA%\Minecraft Bedrock\Users\<account>\games\com.mojang\minecraftWorlds`
- GDK Preview: `%APPDATA%\Minecraft Bedrock Preview\Users\<account>\games\com.mojang\minecraftWorlds`
- Legacy UWP stable and Preview under `%LOCALAPPDATA%\Packages`
- Any manually selected Bedrock world folder

## Current scope

The editor handles the `Inventory`, `Armor`, `Offhand`, and `EnderChestInventory` lists in local and Xbox player LevelDB records. It intentionally does not edit active Realm/server data or arbitrary entities/containers.

## License

Enchant Bedrock is open-source software released under the [MIT License](LICENSE). You may use, copy, modify, merge, publish, distribute, sublicense, and sell copies subject to the license terms. The software is provided without warranty.
