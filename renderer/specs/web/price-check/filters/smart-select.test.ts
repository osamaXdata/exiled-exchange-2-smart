import {
  smartMinimum,
  likelyCraftingBase,
} from "@/web/price-check/filters/smart-select";
import { ItemRarity, ParsedItem, parseClipboard } from "@/parser";
import { init } from "@/assets/data";
import { setupTests } from "@specs/vitest.setup";
import { beforeEach, describe, expect, it } from "vitest";
import { initUiModFilters } from "@/web/price-check/filters/create-stat-filters";
import { smartRequiredLevelRange } from "@/web/price-check/filters/create-item-filters";
import { createPresets } from "@/web/price-check/filters/create-presets";
import { WandRareItem, RareItem } from "../../../Parser/items";

const BOOTS = `Item Class: Boots
Rarity: Rare
Gloom Stride
Sandsworn Sandals
--------
Evasion Rating: 120
Energy Shield: 40
--------
Requires: Level 65
--------
Item Level: 80
--------
{ Prefix Modifier "Fleet" (Tier: 1) — Speed }
30% increased Movement Speed
{ Prefix Modifier "Vigorous" (Tier: 3) — Life }
+95(85-99) to maximum Life
{ Suffix Modifier "of the Magma" (Tier: 2) — Elemental, Fire, Resistance }
+38(36-40)% to Fire Resistance
{ Suffix Modifier "of the Ice" (Tier: 3) — Elemental, Cold, Resistance }
+31(31-35)% to Cold Resistance
{ Suffix Modifier "of the Thief" (Tier: 4) }
+12(11-14) to Dexterity
{ Prefix Modifier "Lucky" (Tier: 5) }
8(6-10)% increased Rarity of Items found
`;

const JUNK_RING = `Item Class: Rings
Rarity: Rare
Dusk Loop
Iron Ring
--------
Requires: Level 20
--------
Item Level: 30
--------
{ Implicit Modifier }
Adds 1 to 4 Physical Damage to Attacks (implicit)
--------
{ Suffix Modifier "of the Fox" (Tier: 7) }
+6(5-8) to Dexterity
{ Prefix Modifier "Healthy" (Tier: 8) }
+22(20-29) to maximum Life
{ Suffix Modifier "of the Squall" (Tier: 8) — Elemental, Lightning, Resistance }
+8(6-10)% to Lightning Resistance
`;

const PHYS_BOW = `Item Class: Bows
Rarity: Rare
Storm Thirst
Gemini Bow
--------
Physical Damage: 120-220 (augmented)
Critical Hit Chance: 5.00%
Attacks per Second: 1.32 (augmented)
--------
Requires: Level 78
--------
Item Level: 82
--------
{ Prefix Modifier "Merciless" (Tier: 1) — Damage, Physical, Attack }
170(155-169)% increased Physical Damage
{ Prefix Modifier "Gleaming" (Tier: 1) — Damage, Physical, Attack }
Adds 30(25-35) to 55(50-60) Physical Damage
{ Suffix Modifier "of Celebration" (Tier: 2) — Attack, Speed }
10% increased Attack Speed
{ Prefix Modifier "of the Archer" (Tier: 1) — Attack, Gem }
+3 to Level of all Projectile Skills
{ Suffix Modifier "of the Fox" (Tier: 6) }
+8(5-8) to Dexterity
`;

function picked(text: string, smartSelect = true) {
  const item = parseClipboard(text)._unsafeUnwrap();
  const filters = initUiModFilters(item, {
    searchStatRange: 10,
    defaultAllSelected: false,
    smartSelect,
  });
  return {
    on: filters.filter((f) => !f.disabled).map((f) => f.text),
    mins: Object.fromEntries(
      filters.filter((f) => !f.disabled).map((f) => [f.statRef, f.roll?.min]),
    ),
    off: filters.filter((f) => f.disabled).map((f) => f.text),
  };
}

describe("smart select", () => {
  beforeEach(async () => {
    setupTests();
    await init("en");
  });

  it("wand: checks extra damage + chaos damage, skips mana regen", () => {
    const r = picked(WandRareItem.rawText);
    console.log("WAND", r);
    expect(r.on.some((t) => t.includes("Extra Cold"))).toBe(true);
    expect(r.on.some((t) => t.includes("Chaos Damage"))).toBe(true);
    expect(r.on.some((t) => t.includes("Mana Regeneration"))).toBe(false);
  });

  it("boots: movement speed, life, res; not dex or low rarity", () => {
    const r = picked(BOOTS);
    console.log("BOOTS", r);
    expect(r.on.some((t) => t.includes("Movement Speed"))).toBe(true);
    expect(r.on.some((t) => t.includes("maximum Life"))).toBe(true);
    expect(r.on.some((t) => t.includes("Elemental Resistance"))).toBe(true);
    expect(r.on.some((t) => t.includes("Rarity"))).toBe(false);
    expect(r.on.some((t) => t.includes("Dexterity"))).toBe(false);
    expect(r.on.length).toBeLessThanOrEqual(4);
    // movement speed stays exact, life and res round down
    expect(r.mins["#% increased Movement Speed"]).toBe(30);
    expect(r.mins["+# total maximum Life"]).toBe(90);
    expect(r.mins["#% total Elemental Resistance"]).toBe(60);
  });

  it("low-level ring: minimums scale with level, weak res stays off", () => {
    const smart = picked(JUNK_RING);
    console.log("RING", smart);
    expect(smart.on).toEqual(["+# total maximum Life "]);
  });

  it("bow: uses DPS", () => {
    const r = picked(RareItem.rawText);
    console.log("BOW", r);
  });

  it("phys bow: one DPS filter + projectile levels", () => {
    const r = picked(PHYS_BOW);
    console.log("PHYS BOW", r);
    expect(r.on.filter((t) => t.includes("DPS")).length).toBe(1);
    expect(r.on.some((t) => t.includes("Physical DPS"))).toBe(true);
    expect(r.on.some((t) => t.includes("Projectile Skills"))).toBe(true);
    expect(r.on.some((t) => t.includes("Dexterity"))).toBe(false);
    expect(r.mins["# to Level of all Projectile Skills"]).toBe(3);
  });

  it("checks required level for levelling gear only", () => {
    const opts = {
      league: "Standard",
      currency: null,
      listingType: "online" as const,
      collapseListings: "app" as const,
      activateStockFilter: false,
      useEn: true,
      searchStatRange: 10,
      defaultAllSelected: false,
      smartSelect: true,
    };
    const low = BOOTS.replace("Sandsworn Sandals", "Embossed Boots")
      .replace("Requires: Level 65", "Requires: Level 30")
      .replace("Item Level: 80", "Item Level: 33");
    const lowItem = parseClipboard(low)._unsafeUnwrap();
    const lowReq = createPresets(lowItem, opts).presets[0].filters.requires;
    expect(lowReq?.level?.value).toBe(35);
    expect(lowReq?.level?.disabled).toBe(false);
    expect(lowReq?.levelMin).toBe(25);

    const lowOff = createPresets(lowItem, { ...opts, smartSelect: false })
      .presets[0].filters.requires;
    expect(lowOff?.level?.disabled).toBe(true);

    const high = BOOTS.replace(
      "Requires: Level 65",
      "Requires: Level 72",
    ).replace("Item Level: 80", "Item Level: 74");
    const highItem = parseClipboard(high)._unsafeUnwrap();
    const highReq = createPresets(highItem, opts).presets[0].filters.requires;
    expect(highReq?.level?.disabled ?? true).toBe(true);
  });

  it("levelling weapon: DPS still checked at low level", () => {
    const low = `Item Class: Bows
Rarity: Rare
Storm Thirst
Recurve Bow
--------
Physical Damage: 20-45 (augmented)
Critical Hit Chance: 5.00%
Attacks per Second: 1.20
--------
Requires: Level 20
--------
Item Level: 24
--------
{ Prefix Modifier "Cruel" (Tier: 4) — Damage, Physical, Attack }
65(60-79)% increased Physical Damage
{ Prefix Modifier "Glinting" (Tier: 5) — Damage, Physical, Attack }
Adds 5(4-6) to 11(9-13) Physical Damage
{ Suffix Modifier "of the Fox" (Tier: 6) }
+8(5-8) to Dexterity
`;
    const r = picked(low);
    console.log("LOW BOW", r);
    expect(r.on.some((t) => t.includes("Physical DPS"))).toBe(true);
    expect(r.on.some((t) => t.includes("Dexterity"))).toBe(false);
  });

  it("required level range: -5 to +5", () => {
    expect(smartRequiredLevelRange(20)).toEqual({ min: 15, max: 25 });
    expect(smartRequiredLevelRange(3)).toEqual({ min: 1, max: 8 });
  });

  it("rounding down never cuts more than 15%", () => {
    const res = { ref: "#% total Elemental Resistance", weight: 4 };
    const life = { ref: "+# total maximum Life", weight: 6 };
    expect(smartMinimum(res, 35)).toBe(30);
    expect(smartMinimum(life, 38)).toBe(33);
    expect(smartMinimum(life, 95)).toBe(90);
  });

  it("flags a magic item with a tier 1 stat as a possible crafting base", () => {
    const base = {
      rarity: ItemRarity.Magic,
      newMods: [{ info: { generation: "prefix", tier: 1 } }],
    } as unknown as ParsedItem;
    expect(likelyCraftingBase(base)).toBe(true);
    const low = {
      ...base,
      newMods: [{ info: { generation: "prefix", tier: 4 } }],
    } as unknown as ParsedItem;
    expect(likelyCraftingBase(low)).toBe(false);
    const full = {
      rarity: ItemRarity.Rare,
      newMods: [1, 2, 3, 4, 5, 6].map((i) => ({
        info: {
          generation: i <= 3 ? "prefix" : "suffix",
          tier: i === 1 ? 1 : 3,
        },
      })),
    } as unknown as ParsedItem;
    expect(likelyCraftingBase(full)).toBe(false);
  });
});
