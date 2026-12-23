const definitions = [
  [0, "Protection", 4, "Reduces most damage", ["armor"]],
  [1, "Fire Protection", 4, "Protects against fire and lava", ["armor"]],
  [2, "Feather Falling", 4, "Makes big falls safer", ["boots"]],
  [3, "Blast Protection", 4, "Protects against explosions", ["armor"]],
  [4, "Projectile Protection", 4, "Protects against arrows", ["armor"]],
  [5, "Thorns", 3, "Hurts attackers who hit you", ["armor"]],
  [6, "Respiration", 3, "Lets you breathe underwater longer", ["helmet"]],
  [7, "Depth Strider", 3, "Lets you move faster underwater", ["boots"]],
  [8, "Aqua Affinity", 1, "Lets you mine faster underwater", ["helmet"]],
  [9, "Sharpness", 5, "Adds more attack damage", ["sword", "axe", "mace"]],
  [10, "Smite", 5, "Adds huge damage to undead mobs", ["sword", "axe", "mace"]],
  [11, "Bane of Arthropods", 5, "Adds damage to spiders and silverfish", ["sword", "axe"]],
  [12, "Knockback", 2, "Launches enemies farther away", ["sword", "mace"]],
  [13, "Fire Aspect", 2, "Sets enemies on fire", ["sword"]],
  [14, "Looting", 3, "Makes mobs drop more loot", ["sword"]],
  [15, "Efficiency", 5, "Mines blocks much faster", ["tool", "shears"]],
  [16, "Silk Touch", 1, "Drops special blocks exactly as they are", ["tool", "shears"]],
  [17, "Unbreaking", 3, "Makes an item last much longer", ["gear"]],
  [18, "Fortune", 3, "Makes ores drop more treasure", ["tool"]],
  [19, "Power", 5, "Makes arrows deal more damage", ["bow"]],
  [20, "Punch", 2, "Makes arrows launch enemies backward", ["bow"]],
  [21, "Flame", 1, "Makes arrows set targets on fire", ["bow"]],
  [22, "Infinity", 1, "Lets one arrow last forever", ["bow"]],
  [23, "Luck of the Sea", 3, "Finds better fishing treasure", ["fishing_rod"]],
  [24, "Lure", 3, "Makes fish bite faster", ["fishing_rod"]],
  [25, "Frost Walker", 2, "Turns water beneath you into ice", ["boots"]],
  [26, "Mending", 1, "Repairs gear using experience", ["gear"]],
  [27, "Curse of Binding", 1, "Stops worn armor from being removed", ["armor"]],
  [28, "Curse of Vanishing", 1, "Makes the item vanish when you die", ["gear"]],
  [29, "Impaling", 5, "Adds damage to underwater mobs", ["trident"]],
  [30, "Riptide", 3, "Launches you through water and rain", ["trident"]],
  [31, "Loyalty", 3, "Makes a thrown trident return", ["trident"]],
  [32, "Channeling", 1, "Calls lightning during storms", ["trident"]],
  [33, "Multishot", 1, "Shoots three arrows at once", ["crossbow"]],
  [34, "Piercing", 4, "Makes arrows pass through targets", ["crossbow"]],
  [35, "Quick Charge", 3, "Loads a crossbow faster", ["crossbow"]],
  [36, "Soul Speed", 3, "Runs faster on soul sand", ["boots"]],
  [37, "Swift Sneak", 3, "Moves faster while sneaking", ["leggings"]],
  [38, "Wind Burst", 3, "Launches you upward after a smash", ["mace"]],
  [39, "Density", 5, "Adds more mace smash damage", ["mace"]],
  [40, "Breach", 4, "Breaks through enemy armor", ["mace"]]
];

export const ENCHANTMENTS = definitions.map(([id, name, normalMax, description, appliesTo]) => ({
  id, name, normalMax, description, appliesTo
}));

export const ENCHANTMENT_NAMES = new Map(ENCHANTMENTS.map((entry) => [entry.id, entry.name]));

const PRESETS = [
  { id: "cosmic-launch", name: "Cosmic Launch", icon: "\u{1F680}", blurb: "Send mobs flying across the map!", categories: ["sword"], enchantments: [[12, 255]] },
  { id: "one-hit", name: "One-Hit Wonder", icon: "\u{1F4A5}", blurb: "Massive damage and lots of loot.", categories: ["sword"], enchantments: [[9, 255], [14, 25], [17, 255]] },
  { id: "inferno-blade", name: "Inferno Blade", icon: "\u{1F525}", blurb: "A blazing sword with huge damage.", categories: ["sword"], enchantments: [[9, 100], [13, 25], [14, 10], [17, 255]] },
  { id: "undead-destroyer", name: "Undead Destroyer", icon: "\u{1F480}", blurb: "Delete zombies, skeletons, and the Wither.", categories: ["sword", "axe", "mace"], enchantments: [[10, 255], [17, 255], [26, 1]] },
  { id: "titan-axe", name: "Titan Axe", icon: "\u{1FA93}", blurb: "A super-fast axe that hits like a truck.", categories: ["axe"], enchantments: [[9, 255], [15, 100], [17, 255], [26, 1]] },
  { id: "lumber-legend", name: "Lumber Legend", icon: "\u{1F332}", blurb: "Chop and gather resources at wild speed.", categories: ["axe"], enchantments: [[15, 255], [18, 100], [17, 255], [26, 1]] },
  { id: "instant-miner", name: "Instant Miner", icon: "\u{26CF}\u{FE0F}", blurb: "Dig at super speed and find tons of treasure.", categories: ["tool"], enchantments: [[15, 255], [18, 255], [17, 255], [26, 1]] },
  { id: "treasure-magnet", name: "Treasure Magnet", icon: "\u{1F48E}", blurb: "Turn ore blocks into mountains of loot.", categories: ["tool"], enchantments: [[15, 50], [18, 255], [17, 255], [26, 1]] },
  { id: "silk-wizard", name: "Silk Wizard", icon: "\u{2728}", blurb: "Collect special blocks without breaking them.", categories: ["tool", "shears"], enchantments: [[15, 100], [16, 1], [17, 255], [26, 1]] },
  { id: "super-shears", name: "Super Shears", icon: "\u{2702}\u{FE0F}", blurb: "Clip leaves, wool, and vines instantly.", categories: ["shears"], enchantments: [[15, 255], [17, 255], [26, 1]] },
  { id: "super-bow", name: "Super Bow", icon: "\u{1F3F9}", blurb: "Powerful flaming arrows with a big punch.", categories: ["bow"], enchantments: [[19, 255], [20, 25], [21, 1], [22, 1], [17, 255]] },
  { id: "sky-launcher", name: "Sky Launcher", icon: "\u{1F4AB}", blurb: "Send anything hit by an arrow into the distance.", categories: ["bow"], enchantments: [[19, 100], [20, 255], [22, 1], [17, 255]] },
  { id: "flame-sniper", name: "Flame Sniper", icon: "\u{1F3AF}", blurb: "Maximum arrow damage with endless fiery shots.", categories: ["bow"], enchantments: [[19, 255], [21, 1], [22, 1], [17, 255]] },
  { id: "turbo-crossbow", name: "Arrow Storm", icon: "\u{26A1}", blurb: "Load instantly and fire three shots at once.", categories: ["crossbow"], enchantments: [[35, 10], [33, 1], [17, 255], [26, 1]] },
  { id: "laser-crossbow", name: "Laser Crossbow", icon: "\u{1F52B}", blurb: "Punch a single arrow through a whole crowd.", categories: ["crossbow"], enchantments: [[35, 10], [34, 255], [17, 255], [26, 1]] },
  { id: "mega-armor", name: "Mega Armor", icon: "\u{1F6E1}\u{FE0F}", blurb: "Become incredibly tough and reflect damage.", categories: ["armor"], enchantments: [[0, 255], [5, 25], [17, 255], [26, 1]] },
  { id: "fire-guardian", name: "Fire Guardian", icon: "\u{1F30B}", blurb: "Walk through fire and punish attackers.", categories: ["armor"], enchantments: [[1, 255], [5, 25], [17, 255], [26, 1]] },
  { id: "blast-tank", name: "Blast Tank", icon: "\u{1F4A3}", blurb: "Shrug off creepers, TNT, and explosions.", categories: ["armor"], enchantments: [[3, 255], [17, 255], [26, 1]] },
  { id: "arrow-shield", name: "Arrow Shield", icon: "\u{1F3F9}", blurb: "Make skeleton arrows feel like raindrops.", categories: ["armor"], enchantments: [[4, 255], [17, 255], [26, 1]] },
  { id: "deep-sea-helmet", name: "Deep Sea Helmet", icon: "\u{1F420}", blurb: "Breathe and mine underwater with ease.", categories: ["helmet"], enchantments: [[6, 255], [8, 1], [0, 100], [17, 255], [26, 1]] },
  { id: "ninja-leggings", name: "Ninja Leggings", icon: "\u{1F977}", blurb: "Sneak at ridiculous speed.", categories: ["leggings"], enchantments: [[37, 25], [0, 100], [17, 255], [26, 1]] },
  { id: "adventure-boots", name: "Adventure Boots", icon: "\u{1F97E}", blurb: "Swim, explore, and survive giant falls.", categories: ["boots"], enchantments: [[0, 100], [2, 255], [7, 25], [17, 255], [26, 1]] },
  { id: "ice-road-boots", name: "Ice Road Boots", icon: "\u{2744}\u{FE0F}", blurb: "Freeze a huge path across the water.", categories: ["boots"], enchantments: [[25, 25], [2, 100], [17, 255]] },
  { id: "soul-sprinter", name: "Soul Sprinter", icon: "\u{1F4A8}", blurb: "Race across soul sand at extreme speed.", categories: ["boots"], enchantments: [[36, 25], [2, 100], [17, 255]] },
  { id: "sea-king", name: "Sea King", icon: "\u{1F531}", blurb: "Rule the ocean and summon lightning.", categories: ["trident"], enchantments: [[29, 255], [31, 25], [32, 1], [17, 255], [26, 1]] },
  { id: "riptide-rocket", name: "Riptide Rocket", icon: "\u{1F30A}", blurb: "Launch yourself through rain and water.", categories: ["trident"], enchantments: [[30, 25], [29, 100], [17, 255], [26, 1]] },
  { id: "meteor-mace", name: "Meteor Mace", icon: "\u{2604}\u{FE0F}", blurb: "Bounce skyward and return with a giant smash.", categories: ["mace"], enchantments: [[39, 255], [38, 50], [17, 255], [26, 1]] },
  { id: "armor-breaker", name: "Armor Breaker", icon: "\u{1F528}", blurb: "Crush even heavily armored enemies.", categories: ["mace"], enchantments: [[40, 255], [38, 25], [17, 255], [26, 1]] },
  { id: "wind-cannon", name: "Wind Cannon", icon: "\u{1F32A}\u{FE0F}", blurb: "Blast yourself upward after every smash.", categories: ["mace"], enchantments: [[38, 100], [39, 100], [17, 255]] },
  { id: "treasure-fisher", name: "Treasure Fisher", icon: "\u{1F3A3}", blurb: "Catch amazing treasure almost instantly.", categories: ["fishing_rod"], enchantments: [[23, 255], [24, 25], [17, 255], [26, 1]] },
  { id: "instant-angler", name: "Instant Angler", icon: "\u{1F41F}", blurb: "Make fish bite at unbelievable speed.", categories: ["fishing_rod"], enchantments: [[24, 255], [23, 25], [17, 255], [26, 1]] },
  { id: "yeet-stick", name: "Yeet Stick", icon: "\u{1F4AB}", blurb: "Launch anything you bonk across the map.", categories: ["stick"], enchantments: [[12, 255]] },
  { id: "boss-bonk-stick", name: "Boss Bonk Stick", icon: "\u{1F4A5}", blurb: "Deal huge damage, knock mobs back, and grab more loot.", categories: ["stick"], enchantments: [[9, 255], [12, 10], [14, 25]] },
  { id: "fire-stick", name: "Fire Stick", icon: "\u{1F525}", blurb: "Set mobs ablaze when you hit them.", categories: ["stick"], enchantments: [[13, 25], [12, 5]] },
  { id: "unbreakable-shield", name: "Unbreakable Shield", icon: "\u{1F6E1}\u{FE0F}", blurb: "Keep your shield ready for nearly forever.", categories: ["shield"], enchantments: [[17, 255], [26, 1]] },
  { id: "forever-flight", name: "Forever Flight", icon: "\u{1FAB6}", blurb: "Keep your elytra repaired and ready to fly.", categories: ["elytra"], enchantments: [[17, 255], [26, 1]] },
  { id: "forever-gear", name: "Forever Gear", icon: "\u{1F49A}", blurb: "Make this item last an amazingly long time.", categories: ["gear"], enchantments: [[17, 255], [26, 1]] }
];

export const POWER_PRESETS = PRESETS.map((preset) => ({
  ...preset,
  enchantments: preset.enchantments.map(([id, level]) => ({ id, level }))
}));

export function classifyItem(itemName) {
  const name = String(itemName).replace(/^minecraft:/, "");
  if (name.endsWith("_sword")) return ["sword", "gear"];
  if (name.endsWith("_pickaxe") || name.endsWith("_shovel") || name.endsWith("_hoe")) return ["tool", "gear"];
  if (name.endsWith("_axe")) return ["axe", "tool", "gear"];
  if (name === "shears") return ["shears", "gear"];
  if (name === "bow") return ["bow", "gear"];
  if (name === "crossbow") return ["crossbow", "gear"];
  if (name === "trident") return ["trident", "gear"];
  if (name === "mace") return ["mace", "gear"];
  if (name === "fishing_rod") return ["fishing_rod", "gear"];
  if (name === "stick") return ["stick"];
  if (name.endsWith("_helmet") || name === "turtle_helmet") return ["helmet", "armor", "gear"];
  if (name === "elytra") return ["elytra", "chestplate", "gear"];
  if (name.endsWith("_chestplate")) return ["chestplate", "armor", "gear"];
  if (name.endsWith("_leggings")) return ["leggings", "armor", "gear"];
  if (name.endsWith("_boots")) return ["boots", "armor", "gear"];
  if (name === "shield") return ["shield", "gear"];
  return ["other"];
}

export function recommendedEnchantments(itemName) {
  const categories = new Set(classifyItem(itemName));
  return ENCHANTMENTS.filter((enchantment) =>
    enchantment.appliesTo.some((category) => categories.has(category) || (category === "gear" && categories.has("gear")))
  );
}

export function presetsForItem(itemName) {
  const categories = new Set(classifyItem(itemName));
  return PRESETS.filter((preset) => preset.categories.some((category) => categories.has(category)));
}

export function presetById(presetId) {
  return PRESETS.find((preset) => preset.id === presetId) ?? null;
}
