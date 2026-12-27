// Smart select: auto-checks only the stats people pay for on each item type,
// and unchecks the rest. Tune the tables below; nothing else needs to change.
//
// How it works:
//  1. Each item type has a list of valued stats. Each entry has a weight
//     (how much buyers care) and a minimum value (below it the stat is junk).
//  2. Every stat on the item that is on the list and above its minimum gets a
//     score = weight x roll quality (from the mod tier, T1 best).
//  3. The best MAX_CHECKED stats are checked, everything else is unchecked.
//     Their search minimums are rounded down where a small drop does not
//     matter (see ROUND_DOWN), and kept exact where it does.
//  4. If nothing on the item is valuable, the normal Exiled Exchange 2
//     defaults are kept, so the search still works.

import { ItemCategory, ItemRarity, ParsedItem } from "@/parser";
import { FilterTag, StatFilter } from "./interfaces";

export const MAX_CHECKED = 4;

export interface ValuedStat {
  ref: string;
  weight: number;
  min?: number;
  // only the best-scoring stat of a group is checked
  group?: string;
}

const v = (
  ref: string,
  weight: number,
  min?: number,
  group?: string,
): ValuedStat => ({ ref, weight, min, group });

// ---- shared pieces ---------------------------------------------------------

const LIFE = v("+# total maximum Life", 6, 70);
const ELE_RES = v("#% total Elemental Resistance", 4, 60);
const CHAOS_RES = v("#% total to Chaos Resistance", 3, 17);
const FLAT_ES = v("+# total maximum Energy Shield", 5, 40);
const PCT_ES = v("#% total increased maximum Energy Shield", 3, 20);
const RARITY = v("#% increased Rarity of Items found", 3, 15);
const SPIRIT = v("# to Spirit", 6, 30);
const ALL_ATTR = v("+# total to all Attributes", 2, 10);
const STR = v("+# total to Strength", 1, 25);
const DEX = v("+# total to Dexterity", 1, 25);
const INT = v("+# total to Intelligence", 1, 25);
const MANA = v("+# total maximum Mana", 1, 100);
// evasion armour suffix, (8-11)% at level 1 up to (24-26)% at 81 (PoB ModItem)
const DEFLECT = v(
  "Gain Deflection Rating equal to #% of Evasion Rating",
  4,
  18,
);

// item defence totals (armour pieces): only count when the piece is strong
const DEF_PROPS = [
  v("Armour: #", 5, 600),
  v("Evasion Rating: #", 5, 600),
  v("Energy Shield: #", 5, 150),
];
const DEF_PROPS_BODY = [
  v("Armour: #", 6, 1000),
  v("Evasion Rating: #", 6, 1000),
  v("Energy Shield: #", 6, 300),
];

// +levels
const LVL_ALL = v("# to Level of all Skills", 12, 1);
const LVL_SPELL = v("# to Level of all Spell Skills", 12, 1);
const LVL_ELE_SPELL = [
  v("# to Level of all Fire Spell Skills", 9, 1),
  v("# to Level of all Cold Spell Skills", 9, 1),
  v("# to Level of all Lightning Spell Skills", 9, 1),
  v("# to Level of all Chaos Spell Skills", 9, 1),
  v("# to Level of all Physical Spell Skills", 8, 1),
];
const LVL_MINION = v("# to Level of all Minion Skills", 10, 1);
const LVL_MELEE = v("# to Level of all Melee Skills", 10, 1);
const LVL_PROJ = v("# to Level of all Projectile Skills", 10, 1);
const LVL_ATTACK = v("# to Level of all Attack Skills", 10, 1);

// caster
const SPELL_DMG = v("#% increased Spell Damage", 6, 50);
const ELE_DMG_CASTER = [
  v("#% increased Fire Damage", 4, 50),
  v("#% increased Cold Damage", 4, 50),
  v("#% increased Lightning Damage", 4, 50),
  v("#% increased Chaos Damage", 4, 50),
];
const EXTRA_DMG = [
  v("Gain #% of Damage as Extra Fire Damage", 5, 10),
  v("Gain #% of Damage as Extra Cold Damage", 5, 10),
  v("Gain #% of Damage as Extra Lightning Damage", 5, 10),
  v("Gain #% of Damage as Extra Chaos Damage", 5, 10),
  v("Gain #% of Damage as Extra Physical Damage", 5, 10),
  v("Gain #% of Damage as Extra Damage of all Elements", 5, 8),
];
const CAST_SPEED = v("#% increased Cast Speed", 6, 15);
const SPELL_CRIT = v("#% increased Critical Hit Chance for Spells", 3, 40);
const SPELL_CRIT_DMG = v("#% increased Critical Spell Damage Bonus", 3, 25);

// attack
const ATTACK_SPEED = v("#% increased Attack Speed", 5, 8);
const CRIT = v("#% increased Critical Hit Chance", 3, 20);
const CRIT_DMG = v("#% increased Critical Damage Bonus", 3, 20);
const ATTACK_CRIT = v("#% increased Critical Hit Chance for Attacks", 3, 20);
const ATTACK_CRIT_DMG = v(
  "#% increased Critical Damage Bonus for Attack Damage",
  3,
  20,
);
const ACCURACY = v("# to Accuracy Rating", 1, 200);
const FLAT_ATTACK = [
  v("Adds # to # Physical Damage to Attacks", 3, 8),
  v("Adds # to # Fire damage to Attacks", 2, 15),
  v("Adds # to # Cold damage to Attacks", 2, 15),
  v("Adds # to # Lightning damage to Attacks", 2, 15),
];

// weapons: DPS totals already cover % phys, flat damage and attack speed
// Physical DPS wins on mostly-physical weapons, Total DPS on hybrid ones
// (Exiled Exchange hides Physical DPS when it is under 67% of the total).
const WEAPON_DPS = [
  v("Physical DPS: #", 10, 150, "dps"),
  v("Total DPS: #", 9, 200, "dps"),
  v("Elemental DPS: #", 8, 150, "dps"),
];
const WEAPON_LOCAL_CRIT = v("#% to Critical Hit Chance", 3, 3);

// ---- search minimums ---------------------------------------------------------
// How far below the item's own roll the search may go, to see a wider range of
// prices. A number rounds the minimum DOWN to that step (fire res 35 -> 30,
// life 87 -> 80). 0 means "search the exact value" for stats where a small drop
// changes the price a lot (movement speed 30 -> 25 is a different item).
// Stats not listed keep Exiled Exchange's normal minimum.
// The minimum never goes below the stat's "valuable" threshold above.
export const ROUND_DOWN: Record<string, number> = {
  // exact
  "#% increased Movement Speed": 0,
  "# to Level of all Skills": 0,
  "# to Level of all Spell Skills": 0,
  "# to Level of all Fire Spell Skills": 0,
  "# to Level of all Cold Spell Skills": 0,
  "# to Level of all Lightning Spell Skills": 0,
  "# to Level of all Chaos Spell Skills": 0,
  "# to Level of all Physical Spell Skills": 0,
  "# to Level of all Minion Skills": 0,
  "# to Level of all Melee Skills": 0,
  "# to Level of all Projectile Skills": 0,
  "# to Level of all Attack Skills": 0,
  "#% increased Cast Speed": 0,
  "#% increased Attack Speed": 0,
  "Gain #% of Damage as Extra Fire Damage": 0,
  "Gain #% of Damage as Extra Cold Damage": 0,
  "Gain #% of Damage as Extra Lightning Damage": 0,
  "Gain #% of Damage as Extra Chaos Damage": 0,
  "Gain #% of Damage as Extra Physical Damage": 0,
  "Gain #% of Damage as Extra Damage of all Elements": 0,
  // round down
  "+# total maximum Life": 10,
  "#% total Elemental Resistance": 10,
  "#% total to Chaos Resistance": 5,
  "+# total maximum Energy Shield": 10,
  "#% total increased maximum Energy Shield": 10,
  "#% increased Rarity of Items found": 5,
  "Gain Deflection Rating equal to #% of Evasion Rating": 5,
  "# to Spirit": 5,
  "#% increased Spirit": 5,
  "+# total to all Attributes": 5,
  "+# total to Strength": 5,
  "+# total to Dexterity": 5,
  "+# total to Intelligence": 5,
  "+# total maximum Mana": 10,
  "Armour: #": 50,
  "Evasion Rating: #": 50,
  "Energy Shield: #": 20,
  "#% increased Spell Damage": 10,
  "#% increased Fire Damage": 10,
  "#% increased Cold Damage": 10,
  "#% increased Lightning Damage": 10,
  "#% increased Chaos Damage": 10,
  "#% increased Critical Hit Chance for Spells": 10,
  "#% increased Critical Spell Damage Bonus": 5,
  "#% increased Critical Hit Chance": 5,
  "#% increased Critical Damage Bonus": 5,
  "#% increased Critical Hit Chance for Attacks": 5,
  "#% increased Critical Damage Bonus for Attack Damage": 5,
  "# to Accuracy Rating": 50,
  "#% increased Projectile Damage": 10,
  "#% increased Projectile Speed": 10,
  "Physical DPS: #": 10,
  "Total DPS: #": 10,
  "Elemental DPS: #": 10,
  "#% to Critical Hit Chance": 0.5,
};

/** The search minimum for a checked stat, or undefined to keep EE2's. */
// Largest share a minimum may be rounded down by (35 -> 30 is ~14%: ok).
export const MAX_ROUND_DOWN_CUT = 0.15;

export function smartMinimum(
  rule: ValuedStat,
  value: number,
): number | undefined {
  const step = ROUND_DOWN[rule.ref];
  if (step == null) return undefined;
  if (step === 0) return value;
  const rounded = Math.round(Math.floor(value / step) * step * 100) / 100;
  // never cut more than MAX_ROUND_DOWN_CUT: on low-level items the steps
  // above are large compared to the value (life 38 -> 30 would be -21%)
  const floor = Math.ceil(value * (1 - MAX_ROUND_DOWN_CUT) - 1e-9);
  return Math.max(rounded, floor, rule.min ?? rounded);
}

// ---- rules per item type ---------------------------------------------------

const MARTIAL_MELEE = [
  ...WEAPON_DPS,
  LVL_MELEE,
  LVL_ATTACK,
  WEAPON_LOCAL_CRIT,
  CRIT_DMG,
];
const MARTIAL_RANGED = [
  ...WEAPON_DPS,
  LVL_PROJ,
  LVL_ATTACK,
  WEAPON_LOCAL_CRIT,
  CRIT_DMG,
];
const CASTER_WEAPON = [
  LVL_ALL,
  LVL_SPELL,
  ...LVL_ELE_SPELL,
  SPELL_DMG,
  ...ELE_DMG_CASTER,
  ...EXTRA_DMG,
  CAST_SPEED,
  SPELL_CRIT,
  SPELL_CRIT_DMG,
];

const RULES = new Map<ItemCategory, ValuedStat[]>([
  // caster weapons / off-hands
  [ItemCategory.Wand, CASTER_WEAPON],
  [ItemCategory.Staff, CASTER_WEAPON],
  [
    ItemCategory.Sceptre,
    [SPIRIT, v("#% increased Spirit", 6, 30), LVL_MINION, LVL_ALL, ALL_ATTR],
  ],
  [
    ItemCategory.Focus,
    [
      LVL_SPELL,
      ...LVL_ELE_SPELL,
      LVL_MINION,
      SPELL_DMG,
      CAST_SPEED,
      SPELL_CRIT,
      v("Energy Shield: #", 4, 100),
      LIFE,
      ELE_RES,
    ],
  ],

  // martial weapons
  [ItemCategory.OneHandedSword, MARTIAL_MELEE],
  [ItemCategory.TwoHandedSword, MARTIAL_MELEE],
  [ItemCategory.OneHandedAxe, MARTIAL_MELEE],
  [ItemCategory.TwoHandedAxe, MARTIAL_MELEE],
  [ItemCategory.OneHandedMace, MARTIAL_MELEE],
  [ItemCategory.TwoHandedMace, MARTIAL_MELEE],
  [ItemCategory.Warstaff, MARTIAL_MELEE],
  [ItemCategory.Flail, MARTIAL_MELEE],
  [ItemCategory.Claw, MARTIAL_MELEE],
  [ItemCategory.Dagger, MARTIAL_MELEE],
  [ItemCategory.Talisman, MARTIAL_MELEE],
  [ItemCategory.Spear, [...MARTIAL_MELEE, LVL_PROJ]],
  [ItemCategory.Bow, MARTIAL_RANGED],
  [ItemCategory.Crossbow, MARTIAL_RANGED],
  [
    ItemCategory.Quiver,
    [
      LVL_PROJ,
      ATTACK_SPEED,
      ...FLAT_ATTACK,
      CRIT,
      ATTACK_CRIT,
      CRIT_DMG,
      ATTACK_CRIT_DMG,
      v("#% increased Projectile Damage", 3, 30),
      v("#% increased Projectile Speed", 1, 30),
      LIFE,
    ],
  ],

  // armour
  [
    ItemCategory.Helmet,
    [
      LIFE,
      ...DEF_PROPS,
      DEFLECT,
      ELE_RES,
      CHAOS_RES,
      LVL_MINION,
      CRIT,
      RARITY,
      ACCURACY,
    ],
  ],
  [
    ItemCategory.BodyArmour,
    [LIFE, ...DEF_PROPS_BODY, SPIRIT, ELE_RES, CHAOS_RES, LVL_ALL, DEFLECT],
  ],
  [
    ItemCategory.Gloves,
    [
      LIFE,
      ...DEF_PROPS,
      DEFLECT,
      ELE_RES,
      CHAOS_RES,
      ATTACK_SPEED,
      LVL_MELEE,
      CRIT_DMG,
      ATTACK_CRIT_DMG,
      ...FLAT_ATTACK,
      ACCURACY,
      RARITY,
    ],
  ],
  [
    ItemCategory.Boots,
    [
      v("#% increased Movement Speed", 12, 20),
      LIFE,
      ...DEF_PROPS,
      DEFLECT,
      ELE_RES,
      CHAOS_RES,
      RARITY,
    ],
  ],
  [ItemCategory.Buckler, [LIFE, ...DEF_PROPS, ELE_RES, CHAOS_RES, DEFLECT]],
  [
    ItemCategory.TowerShield,
    [LIFE, ...DEF_PROPS, ELE_RES, CHAOS_RES, LVL_MELEE],
  ],
  [ItemCategory.Targe, [LIFE, ...DEF_PROPS, ELE_RES, CHAOS_RES]],
  [ItemCategory.CrestShield, [LIFE, ...DEF_PROPS, ELE_RES, CHAOS_RES]],

  // jewellery
  [
    ItemCategory.Amulet,
    [
      LVL_ALL,
      LVL_SPELL,
      LVL_MINION,
      LVL_MELEE,
      LVL_PROJ,
      SPIRIT,
      LIFE,
      FLAT_ES,
      PCT_ES,
      ELE_RES,
      CHAOS_RES,
      RARITY,
      CRIT,
      CRIT_DMG,
      CAST_SPEED,
      ALL_ATTR,
      STR,
      DEX,
      INT,
      MANA,
    ],
  ],
  [
    ItemCategory.Ring,
    [
      ELE_RES,
      CHAOS_RES,
      LIFE,
      RARITY,
      ATTACK_SPEED,
      CAST_SPEED,
      ...FLAT_ATTACK,
      FLAT_ES,
      ALL_ATTR,
      STR,
      DEX,
      INT,
      ACCURACY,
      MANA,
    ],
  ],
  [ItemCategory.Belt, [LIFE, ELE_RES, CHAOS_RES, STR, RARITY, FLAT_ES, MANA]],
]);

// The minimum values above are for endgame gear. Levelling gear has smaller
// numbers but is still valuable for its level, so the minimums scale down
// with the item's required level (level 65+ = full, never below 30%).
// "+1 to levels" style minimums (1) are never scaled.
export const FULL_VALUE_LEVEL = 65;
export const MIN_LEVEL_SCALE = 0.3;

export function levelScale(level: number | undefined): number {
  if (!level) return 1;
  return Math.min(1, Math.max(MIN_LEVEL_SCALE, level / FULL_VALUE_LEVEL));
}

export function scaleRulesForLevel(
  rules: ValuedStat[],
  level: number | undefined,
): ValuedStat[] {
  const scale = levelScale(level);
  if (scale === 1) return rules;
  return rules.map((r) =>
    r.min != null && r.min > 1
      ? { ...r, min: Math.round(r.min * scale * 10) / 10 }
      : r,
  );
}

export function smartSelectRules(item: ParsedItem): ValuedStat[] | undefined {
  if (item.rarity !== ItemRarity.Rare && item.rarity !== ItemRarity.Magic) {
    return undefined;
  }
  return item.category ? RULES.get(item.category) : undefined;
}

const SELECTABLE_TAGS = new Set<FilterTag>([
  FilterTag.Pseudo,
  FilterTag.Explicit,
  FilterTag.Implicit,
  FilterTag.Property,
  FilterTag.Fractured,
  FilterTag.Desecrated,
  FilterTag.Crafted,
  FilterTag.Enchant,
]);

function bestTier(filter: StatFilter): number | undefined {
  let best: number | undefined;
  for (const s of filter.sources) {
    const t = s.modifier.info.tier;
    if (t != null && (best == null || t < best)) best = t;
  }
  return best;
}

function tierQuality(tier: number | undefined): number {
  if (tier == null) return 0.8;
  if (tier <= 1) return 1;
  if (tier === 2) return 0.85;
  if (tier === 3) return 0.7;
  return 0.5;
}

export interface SmartPick {
  filter: StatFilter;
  rule: ValuedStat;
  score: number;
  group?: string;
}

/** Scores the item's filters; exported for tests. */
export function scoreFilters(
  filters: StatFilter[],
  rules: ValuedStat[],
): SmartPick[] {
  const picks: SmartPick[] = [];
  for (const filter of filters) {
    if (!SELECTABLE_TAGS.has(filter.tag)) continue;
    const rule = rules.find((r) => r.ref === filter.statRef);
    if (!rule) continue;
    // a property Exiled Exchange hid is not meaningful for this item
    if (filter.tag === FilterTag.Property && filter.hidden) continue;
    const value = filter.roll?.value;
    if (rule.min != null && (value == null || value < rule.min)) continue;
    picks.push({
      filter,
      rule,
      group: rule.group,
      score: rule.weight * tierQuality(bestTier(filter)),
    });
  }
  picks.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  return picks.filter((p) => {
    if (!p.group) return true;
    if (seen.has(p.group)) return false;
    seen.add(p.group);
    return true;
  });
}

/**
 * Checks only the valuable stats. Returns true when it changed anything,
 * false when the item had nothing valuable (defaults are kept).
 */
export function applySmartSelect(
  item: ParsedItem,
  filters: StatFilter[],
): boolean {
  const baseRules = smartSelectRules(item);
  if (!baseRules) return false;
  const rules = scaleRulesForLevel(
    baseRules,
    item.requires?.level || item.itemLevel,
  );

  const picks = scoreFilters(filters, rules).slice(0, MAX_CHECKED);
  if (!picks.length) return false;

  const chosen = new Set(picks.map((p) => p.filter));
  for (const filter of filters) {
    if (!SELECTABLE_TAGS.has(filter.tag)) continue;
    // keep fixed "rule" filters (e.g. empty modifier) untouched
    if (filter.statRef === "# Empty Modifier") continue;
    filter.disabled = !chosen.has(filter);
    if (chosen.has(filter)) filter.hidden = undefined;
  }
  for (const { filter, rule } of picks) {
    const roll = filter.roll;
    if (!roll || roll.isNegated) continue;
    const min = smartMinimum(rule, roll.value);
    if (min == null || min > roll.value) continue;
    roll.min = min;
    roll.default.min = min;
  }
  return true;
}

// A magic item, or a rare with an open prefix or suffix, that has a tier 1
// prefix/suffix may be worth more to crafters than its finished-item price
// (tiers need the advanced item copy; T1 = best tier in the game).
export function likelyCraftingBase(item: ParsedItem): boolean {
  if (item.rarity !== ItemRarity.Magic && item.rarity !== ItemRarity.Rare)
    return false;
  if (item.isCorrupted || item.isSanctified || item.isUnidentified)
    return false;
  let prefixes = 0;
  let suffixes = 0;
  let hasT1 = false;
  for (const mod of item.newMods) {
    const gen = mod.info.generation;
    if (gen !== "prefix" && gen !== "suffix") continue;
    if (gen === "prefix") prefixes++;
    else suffixes++;
    if (mod.info.tier === 1) hasT1 = true;
  }
  if (!hasT1) return false;
  const maxPerSide = item.rarity === ItemRarity.Magic ? 1 : 3;
  return (
    item.rarity === ItemRarity.Magic ||
    prefixes < maxPerSide ||
    suffixes < maxPerSide
  );
}
