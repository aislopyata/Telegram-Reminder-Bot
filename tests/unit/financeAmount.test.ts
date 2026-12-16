import { describe, expect, it } from "vitest";
import { parseAmountCents } from "@/lib/api/financeApi";

describe("parseAmountCents", () => {
  it("accepts numeric and string amounts with up to two decimals", () => {
    expect(parseAmountCents(123.45)).toBe(12345);
    expect(parseAmountCents(10)).toBe(1000);
    expect(parseAmountCents("123,4")).toBe(12340);
    expect(parseAmountCents(" 0.01 ")).toBe(1);
  });

  it("rejects invalid amounts", () => {
    expect(parseAmountCents(0)).toBeNull();
    expect(parseAmountCents(-1)).toBeNull();
    expect(parseAmountCents(1.234)).toBeNull();
    expect(parseAmountCents("1.234")).toBeNull();
    expect(parseAmountCents("abc")).toBeNull();
    expect(parseAmountCents(null)).toBeNull();
  });
});
