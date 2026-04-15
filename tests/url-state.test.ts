import { describe, expect, it } from "vitest";
import {
  decodeBlocksFromHash,
  decodeStateFromHash,
  encodeBlocksToHash,
  encodeStateToHash,
} from "../src/lib/url-state";
import type { TaxBlock } from "../src/lib/types";

describe("url-state round-trip", () => {
  const blocks: TaxBlock[] = [
    {
      period: { kind: "month", year: 2026, month: 3 },
      positions: [
        { code: "L", amountEuros: 2345.6 },
        { code: "DB", amountEuros: 1234.56 },
      ],
    },
    {
      period: { kind: "fullYear", year: 2025 },
      positions: [{ code: "DZ", amountEuros: 75.43 }],
    },
  ];

  it("encodes to a single key=value hash fragment", () => {
    const h = encodeBlocksToHash(blocks);
    expect(h.startsWith("d=")).toBe(true);
    // Should be URL-safe (no raw JSON punctuation leaking through).
    expect(h).not.toMatch(/[\{\}\[\]\"]/);
  });

  it("decodes back to the same domain structure", () => {
    const encoded = encodeBlocksToHash(blocks);
    const decoded = decodeBlocksFromHash("#" + encoded);
    expect(decoded).toEqual(blocks);
  });

  it("accepts a hash string with or without leading '#'", () => {
    const encoded = encodeBlocksToHash(blocks);
    expect(decodeBlocksFromHash(encoded)).toEqual(blocks);
    expect(decodeBlocksFromHash("#" + encoded)).toEqual(blocks);
  });

  it("returns null for empty or malformed hashes", () => {
    expect(decodeBlocksFromHash("")).toBeNull();
    expect(decodeBlocksFromHash("#")).toBeNull();
    expect(decodeBlocksFromHash("#other=value")).toBeNull();
    expect(decodeBlocksFromHash("#d=%7Bnot-json%7D")).toBeNull();
  });

  it("round-trips payment settings alongside blocks", () => {
    const payment = {
      name: "FA Österreich - Wien 2/20/21/22",
      iban: "AT930100000005504123",
      amountEuros: 123.45,
    };
    const encoded = encodeStateToHash(blocks, payment);
    expect(encoded).toContain("d=");
    expect(encoded).toContain("p=");
    const decoded = decodeStateFromHash("#" + encoded);
    expect(decoded?.blocks).toEqual(blocks);
    expect(decoded?.payment).toEqual(payment);
  });

  it("ignores corrupt payment segment but still returns blocks", () => {
    const encoded = encodeBlocksToHash(blocks) + "&p=not-json";
    const decoded = decodeStateFromHash("#" + encoded);
    expect(decoded?.blocks).toEqual(blocks);
    expect(decoded?.payment).toBeUndefined();
  });
});
