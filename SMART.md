# Smart select (private build)

This is a private copy of [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2)
with one addition: **Smart select**. When you price check a rare or magic item,
it checks only the stats buyers pay for on that item type (for example movement
speed, life and resistances on boots; +levels, spell damage and cast speed on
wands and staves; DPS and +levels on martial weapons) and unchecks the rest.

- Turn it on or off: Settings > Price check > "Smart select".
- Tune what counts as valuable: `renderer/src/web/price-check/filters/smart-select.ts`
  (weights and minimum values per item type).
- Levelling gear (required level 70 or lower) is compared with items whose REQUIRED level is within 5 below or above yours (required level 20 searches 15-25). Item level is not used for this. Stat minimums also scale by required level (item level only if the item has no level requirement).
- Minimum "valuable" values scale down for levelling gear (full at level 65, never below 30%).
- On weapons, Physical/Total DPS already includes % physical damage, flat damage and attack speed, so those are not checked separately.
- A "Suggested price" line under the results: about 10% under the typical cheapest similar listing, skipping bait prices (`renderer/src/web/price-check/trade/suggest-price.ts`).
- Items whose suggested price is under 1 exalted show "Worthless" in red.
- Rare and magic gear is searched right away (no Search click), so the verdict shows at once.
- Rounding down never cuts a stat by more than 15% (fire res 35 -> 30 ok; life 38 -> 33, not 30).
- At most 4 stats are checked. If nothing on the item is valuable, the normal
  Exiled Exchange 2 defaults are kept.
- Download: the latest release of this repo (`Exiled-Exchange-2-Smart.exe`).
  GitHub rebuilds it daily when the official app updates.

## From osama's pricing guide (Dec 27)
- Deflection ("Gain Deflection Rating equal to #% of Evasion Rating") is a valued stat on evasion helmets, body armour, gloves, boots and bucklers.
- The suggested price also shows a ready-to-type whole-number price ("list at 182 exalted"): whole divines when that loses at most 10%, otherwise whole exalted.
- A magic item, or a rare with an open prefix/suffix, that has a tier 1 stat gets a short note: "tier 1 stat, crafters may pay a bit more".
