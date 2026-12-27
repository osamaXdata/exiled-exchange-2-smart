// Smart select: one suggested listing price from the cheapest matches.
//
// 1. Take the cheapest SAMPLE matching listings (not your own) that have a
//    price we can convert.
// 2. Drop bait / mistake prices: anything under BAIT_RATIO of the median.
// 3. "Typical cheap price" = median of the cheapest TYPICAL of what is left.
// 4. Suggest UNDERCUT below that, so yours is among the first to sell.

export const SAMPLE = 10;
export const BAIT_RATIO = 0.5;
export const TYPICAL = 5;
export const UNDERCUT = 0.9;
export const MIN_LISTINGS = 3;

export interface SuggestedPrice {
  /** suggested price in divines */
  div: number;
  /** typical cheap price in divines */
  typicalDiv: number;
  used: number;
  skippedAsBait: number;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function suggestPrice(
  listings: Array<{ priceInDiv?: number; isMine?: boolean }>,
): SuggestedPrice | undefined {
  const prices = listings
    .filter((l) => !l.isMine && l.priceInDiv != null && l.priceInDiv > 0)
    .map((l) => l.priceInDiv!)
    .sort((a, b) => a - b)
    .slice(0, SAMPLE);
  if (prices.length < MIN_LISTINGS) return undefined;

  const mid = median(prices);
  const kept = prices.filter((p) => p >= mid * BAIT_RATIO);
  if (kept.length < MIN_LISTINGS) return undefined;

  const typicalDiv = median(kept.slice(0, TYPICAL));
  return {
    div: typicalDiv * UNDERCUT,
    typicalDiv,
    used: kept.length,
    skippedAsBait: prices.length - kept.length,
  };
}

// Items whose suggested price is under this many Exalted Orbs are shown as
// "Worthless": people only trade in exalted, chaos and divine orbs.
export const WORTHLESS_BELOW_EX = 1;

export function isWorthless(suggestedDiv: number, exaltInDiv: number): boolean {
  return suggestedDiv < WORTHLESS_BELOW_EX * exaltInDiv;
}

// A whole-number price in one currency, ready to type into a Merchant's Tab.
// Whole divines when that loses at most 10% of the value, else whole exalted.
export function listPrice(
  div: number,
  exaltInDiv: number,
): { amount: number; currency: "div" | "ex" } {
  const wholeDiv = Math.floor(div);
  if (wholeDiv >= 1 && wholeDiv / div >= 0.9) {
    return { amount: wholeDiv, currency: "div" };
  }
  return { amount: Math.max(1, Math.floor(div / exaltInDiv)), currency: "ex" };
}
