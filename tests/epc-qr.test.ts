import { describe, expect, it } from "vitest";
import {
  EPC_DEFAULT_IBAN,
  EPC_DEFAULT_NAME,
  buildEpcPayload,
  normalizeIban,
  validateEpcInput,
} from "../src/lib/epc-qr";

describe("EPC QR payload", () => {
  const base = {
    name: EPC_DEFAULT_NAME,
    iban: EPC_DEFAULT_IBAN,
    amountEuros: 4345.16,
    remittance: "2603+234560L+123456DB+76500DZ",
  };

  it("produces the expected newline-separated structure", () => {
    const payload = buildEpcPayload(base);
    expect(payload.split("\n")).toEqual([
      "BCD",
      "002",
      "1",
      "SCT",
      "",
      EPC_DEFAULT_NAME,
      EPC_DEFAULT_IBAN,
      "EUR4345.16",
      "",
      "",
      "2603+234560L+123456DB+76500DZ",
    ]);
  });

  it("formats amount with two decimals", () => {
    expect(buildEpcPayload({ ...base, amountEuros: 10 })).toMatch(/EUR10\.00\n/);
    expect(buildEpcPayload({ ...base, amountEuros: 0.1 })).toMatch(
      /EUR0\.10\n/
    );
  });

  it("strips spaces from the IBAN", () => {
    const payload = buildEpcPayload({
      ...base,
      iban: "AT93 0100 0000 0550 4123",
    });
    expect(payload).toContain("\nAT930100000005504123\n");
  });

  it("stays well under the 331-byte limit for our canonical example", () => {
    const payload = buildEpcPayload(base);
    expect(Buffer.byteLength(payload, "utf8")).toBeLessThan(331);
  });

  it("writes BIC on line 5 when provided", () => {
    const payload = buildEpcPayload({ ...base, bic: "BKAUATWW" });
    expect(payload.split("\n")[4]).toBe("BKAUATWW");
  });
});

describe("EPC validation", () => {
  const base = {
    name: EPC_DEFAULT_NAME,
    iban: EPC_DEFAULT_IBAN,
    amountEuros: 100,
    remittance: "2603+100L",
  };

  it("accepts sensible defaults", () => {
    expect(validateEpcInput(base)).toEqual({ ok: true, errors: [] });
  });

  it("rejects empty recipient name", () => {
    const v = validateEpcInput({ ...base, name: "" });
    expect(v.ok).toBe(false);
    expect(v.errors.join()).toMatch(/Empfänger/);
  });

  it("rejects malformed IBAN", () => {
    const v = validateEpcInput({ ...base, iban: "not-an-iban" });
    expect(v.ok).toBe(false);
    expect(v.errors.join()).toMatch(/IBAN/);
  });

  it("rejects amount below 0.01 and above the cap", () => {
    expect(validateEpcInput({ ...base, amountEuros: 0 }).ok).toBe(false);
    expect(validateEpcInput({ ...base, amountEuros: -1 }).ok).toBe(false);
    expect(
      validateEpcInput({ ...base, amountEuros: 1_000_000_000 }).ok
    ).toBe(false);
  });

  it("rejects a remittance longer than 140 chars", () => {
    const v = validateEpcInput({ ...base, remittance: "x".repeat(141) });
    expect(v.ok).toBe(false);
  });
});

describe("normalizeIban", () => {
  it("uppercases and strips spaces", () => {
    expect(normalizeIban("at93 0100 0000 0550 4123")).toBe(
      "AT930100000005504123"
    );
  });
});
