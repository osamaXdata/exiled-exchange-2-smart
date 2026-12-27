import { describe, expect, it } from "vitest";
import {
  isWorthless,
  listPrice,
  suggestPrice,
} from "@/web/price-check/trade/suggest-price";

const l = (...p: number[]) => p.map((priceInDiv) => ({ priceInDiv }));

describe("suggestPrice", () => {
  it("needs at least 3 listings", () => {
    expect(suggestPrice(l(1, 2))).toBeUndefined();
  });

  it("skips bait prices and undercuts the typical cheap price", () => {
    // 0.01 is bait; typical = median(1, 1.1, 1.2, 1.3, 1.5) = 1.2
    const r = suggestPrice(l(0.01, 1, 1.1, 1.2, 1.3, 1.5, 2, 3, 4, 5))!;
    expect(r.skippedAsBait).toBe(1);
    expect(r.typicalDiv).toBeCloseTo(1.2);
    expect(r.div).toBeCloseTo(1.08);
  });

  it("ignores own listings and unpriced ones", () => {
    const r = suggestPrice([
      { priceInDiv: 0.5, isMine: true },
      { priceInDiv: undefined },
      ...l(2, 2, 2),
    ])!;
    expect(r.used).toBe(3);
    expect(r.typicalDiv).toBe(2);
  });

  it("flags items under 1 exalted as worthless", () => {
    const exInDiv = 1 / 350;
    expect(isWorthless(0.5 / 350, exInDiv)).toBe(true);
    expect(isWorthless(3 / 350, exInDiv)).toBe(false);
  });
});

describe("listPrice", () => {
  const ex = 1 / 365; // 1 exalted in divines
  it("whole divines when little is lost", () => {
    expect(listPrice(3.2, ex)).toEqual({ amount: 3, currency: "div" });
  });
  it("whole exalted otherwise", () => {
    expect(listPrice(0.5, ex)).toEqual({ amount: 182, currency: "ex" });
    expect(listPrice(1.5, ex)).toEqual({ amount: 547, currency: "ex" });
  });
});
