import { describe, expect, it } from "vitest";
import {
  DEFAULT_OFFICE_ID,
  FINANZAEMTER,
  FINANZAMT_NAME_PREFIX,
  findOfficeByIban,
  officeBeneficiaryName,
} from "../src/lib/finanzaemter";

describe("Finanzamt office list", () => {
  it("every IBAN is a well-formed 20-char Austrian IBAN", () => {
    for (const o of FINANZAEMTER) {
      expect(o.iban, o.id).toMatch(/^AT\d{18}$/);
    }
  });

  it("every beneficiary name fits within the 70-char EPC limit", () => {
    for (const o of FINANZAEMTER) {
      const name = officeBeneficiaryName(o);
      expect(name.length, `${o.id}: "${name}"`).toBeLessThanOrEqual(70);
      expect(name.startsWith(FINANZAMT_NAME_PREFIX)).toBe(true);
    }
  });

  it("office ids are unique", () => {
    const ids = FINANZAEMTER.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("IBANs are unique", () => {
    const ibans = FINANZAEMTER.map((o) => o.iban);
    expect(new Set(ibans).size).toBe(ibans.length);
  });

  it("contains the default office (Wien 2/20/21/22)", () => {
    const dflt = FINANZAEMTER.find((o) => o.id === DEFAULT_OFFICE_ID);
    expect(dflt).toBeDefined();
    expect(dflt!.iban).toBe("AT930100000005504123");
  });

  it("findOfficeByIban normalizes spaces and case", () => {
    const hit = findOfficeByIban("at93 0100 0000 0550 4123");
    expect(hit?.id).toBe("12");
  });

  it("findOfficeByIban returns null for unknown IBAN", () => {
    expect(findOfficeByIban("AT000000000000000000")).toBeNull();
  });
});
