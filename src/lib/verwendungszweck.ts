import { TAX_CODE_ENTRIES } from "./tax-code-entries";
import type {
  Period,
  PeriodKind,
  TaxBlock,
  TaxCodeEntry,
  TaxPosition,
  ValidationIssue,
} from "./types";

export const MAX_LENGTH = 140;

/**
 * Period-kind → bitmask used by the STUZZA spec to gate tax codes.
 * Mirrors `stv` in the original steuern.js.
 */
const PERIOD_MASK: Record<PeriodKind, number> = {
  year: 1,
  month: 2,
  quarter: 16,
  day: 32,
  monthRange: 4,
  fullYear: 8,
};

const PERIOD_NAMES: Record<PeriodKind, string> = {
  year: "Jahr",
  month: "Monat",
  quarter: "Kalendervierteljahr",
  day: "Tag",
  monthRange: "Monatsbereich",
  fullYear: "Jahr (01-12)",
};

const MONTHS_DE = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];

export { PERIOD_MASK, PERIOD_NAMES, MONTHS_DE };

// ─── Tax code lookup ────────────────────────────────────────────────────────

/** All (code, periodMask, amountRule, label) rows from the official table. */
export const taxCodeEntries = TAX_CODE_ENTRIES;

/** Deduplicated list of unique codes with merged period masks + labels. */
export interface TaxCode {
  code: string;
  label: string;
  /** Union of period masks across all rows for this code. */
  periodMask: number;
  /** Rows keyed by period mask (single-bit) → rule. */
  rulesByPeriod: Partial<Record<PeriodKind, number>>;
}

export const taxCodes: readonly TaxCode[] = (() => {
  const byCode = new Map<string, TaxCode>();
  for (const entry of TAX_CODE_ENTRIES) {
    let tc = byCode.get(entry.code);
    if (!tc) {
      tc = {
        code: entry.code,
        label: entry.label,
        periodMask: 0,
        rulesByPeriod: {},
      };
      byCode.set(entry.code, tc);
    }
    tc.periodMask |= entry.periodMask;
    const kind = maskToKind(entry.periodMask);
    if (kind) tc.rulesByPeriod[kind] = entry.amountRule;
  }
  return Array.from(byCode.values()).sort((a, b) =>
    a.code.localeCompare(b.code)
  );
})();

function maskToKind(mask: number): PeriodKind | null {
  for (const [k, v] of Object.entries(PERIOD_MASK)) {
    if (v === mask) return k as PeriodKind;
  }
  return null;
}

/** Tax codes available for a given period kind, with their amount rule. */
export function taxCodesForPeriod(
  kind: PeriodKind
): { code: string; label: string; amountRule: number }[] {
  const bit = PERIOD_MASK[kind];
  const out: { code: string; label: string; amountRule: number }[] = [];
  for (const e of TAX_CODE_ENTRIES) {
    if (e.periodMask & bit) {
      out.push({ code: e.code, label: e.label, amountRule: e.amountRule });
    }
  }
  return out;
}

/** Find the row matching both code and period kind, if any. */
export function findTaxCodeRule(
  code: string,
  kind: PeriodKind
): TaxCodeEntry | null {
  const bit = PERIOD_MASK[kind];
  for (const e of TAX_CODE_ENTRIES) {
    if (e.code === code && e.periodMask & bit) return e;
  }
  return null;
}

// ─── Formatting helpers ─────────────────────────────────────────────────────

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * Reduce a 4-digit year to 2 digits, or pass through if already 2 digits.
 * Negative years and values > 9999 are not valid.
 */
export function normalizeYear2(year: number): string {
  if (!Number.isInteger(year) || year < 0) {
    throw new RangeError(`Invalid year: ${year}`);
  }
  return pad2(year % 100);
}

/** Serialize a Period to its STUZZA Verwendungszweck fragment. */
export function formatPeriod(p: Period): string {
  const yy = normalizeYear2(p.year);
  switch (p.kind) {
    case "year":
      return yy;
    case "month":
      assertRange("month", p.month, 1, 12);
      return yy + pad2(p.month);
    case "quarter":
      return yy + quarterToString(p.quarter);
    case "day":
      assertRange("month", p.month, 1, 12);
      assertRange("day", p.day, 1, 31);
      return yy + pad2(p.month) + pad2(p.day);
    case "monthRange":
      assertRange("monthStart", p.monthStart, 1, 11);
      assertRange("monthEnd", p.monthEnd, 2, 12);
      if (p.monthEnd <= p.monthStart) {
        throw new RangeError(
          `monthEnd (${p.monthEnd}) must be > monthStart (${p.monthStart})`
        );
      }
      return yy + pad2(p.monthStart) + "/" + pad2(p.monthEnd);
    case "fullYear":
      return yy + "01/12";
  }
}

function quarterToString(q: 1 | 2 | 3 | 4): string {
  switch (q) {
    case 1:
      return "01/03";
    case 2:
      return "04/06";
    case 3:
      return "07/09";
    case 4:
      return "10/12";
  }
}

function assertRange(name: string, v: number, lo: number, hi: number): void {
  if (!Number.isInteger(v) || v < lo || v > hi) {
    throw new RangeError(`${name} out of range (${lo}..${hi}): ${v}`);
  }
}

/** Format a tax position as its Verwendungszweck fragment (e.g. "+234560L"). */
export function formatPosition(pos: TaxPosition): string {
  const cents = eurosToCents(pos.amountEuros);
  const sign = cents < 0 ? "-" : "+";
  const abs = Math.abs(cents);
  if (!/^[A-Z]{1,3}$/.test(pos.code)) {
    throw new Error(`Invalid tax code: ${pos.code}`);
  }
  if (abs > 999999999999) {
    throw new RangeError(`Amount too large for Verwendungszweck: ${abs}`);
  }
  return sign + String(abs) + pos.code;
}

/** Convert euros to cents using banker-safe rounding (half-up). */
export function eurosToCents(euros: number): number {
  if (!Number.isFinite(euros)) throw new RangeError(`Amount not finite: ${euros}`);
  return Math.sign(euros) * Math.round(Math.abs(euros) * 100);
}

/** Convert cents to a euro number. */
export function centsToEuros(cents: number): number {
  return cents / 100;
}

// ─── Build + validate ───────────────────────────────────────────────────────

/**
 * Build the full Verwendungszweck from an array of tax blocks.
 * Throws if the total length exceeds 140 characters (bank limit).
 */
export function buildVerwendungszweck(blocks: TaxBlock[]): string {
  if (blocks.length === 0) return "";
  let out = "";
  for (const b of blocks) {
    if (b.positions.length === 0) {
      throw new Error("Every block must have at least one tax position.");
    }
    out += formatPeriod(b.period);
    for (const p of b.positions) out += formatPosition(p);
  }
  if (out.length > MAX_LENGTH) {
    throw new RangeError(
      `Verwendungszweck exceeds ${MAX_LENGTH} chars (${out.length}).`
    );
  }
  return out;
}

export interface ValidationResult {
  ok: boolean;
  length: number;
  remaining: number;
  issues: ValidationIssue[];
}

/**
 * Validate blocks without throwing. Checks tax-code compatibility with period,
 * amount-rule compliance, and overall length.
 */
export function validateBlocks(blocks: TaxBlock[]): ValidationResult {
  const issues: ValidationIssue[] = [];
  let length = 0;
  blocks.forEach((block, bi) => {
    try {
      length += formatPeriod(block.period).length;
    } catch (err) {
      issues.push({
        blockIndex: bi,
        message: err instanceof Error ? err.message : String(err),
      });
      return;
    }
    if (block.positions.length === 0) {
      issues.push({
        blockIndex: bi,
        message: "Keine Abgabe in diesem Zeitraum.",
      });
    }
    block.positions.forEach((pos, pi) => {
      const row = findTaxCodeRule(pos.code, block.period.kind);
      if (!row) {
        issues.push({
          blockIndex: bi,
          positionIndex: pi,
          message: `Abgabenart "${pos.code}" ist im Zeitraum "${PERIOD_NAMES[block.period.kind]}" nicht zulässig.`,
        });
        return;
      }
      const cents = eurosToCents(pos.amountEuros);
      const amountBits =
        (cents < 0 ? 2 : 0) + (cents === 0 ? 1 : 0);
      if ((amountBits & row.amountRule) !== amountBits) {
        issues.push({
          blockIndex: bi,
          positionIndex: pi,
          message: describeAmountViolation(row.amountRule, cents, pos.code),
        });
      }
      try {
        length += formatPosition(pos).length;
      } catch (err) {
        issues.push({
          blockIndex: bi,
          positionIndex: pi,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    });
  });
  if (length > MAX_LENGTH) {
    issues.push({
      message: `Länge überschreitet ${MAX_LENGTH} Zeichen (${length}).`,
    });
  }
  return {
    ok: issues.length === 0,
    length,
    remaining: MAX_LENGTH - length,
    issues,
  };
}

function describeAmountViolation(rule: number, cents: number, code: string): string {
  const allowsZero = (rule & 1) !== 0;
  const allowsNegative = (rule & 2) !== 0;
  if (cents === 0 && !allowsZero) {
    return `Abgabenart "${code}" erlaubt keinen Nullbetrag.`;
  }
  if (cents < 0 && !allowsNegative) {
    return `Abgabenart "${code}" erlaubt keinen negativen Betrag (Gutschrift).`;
  }
  return `Abgabenart "${code}" verletzt Betragsregel.`;
}

// ─── Parsing (decoding) ─────────────────────────────────────────────────────

const LINE_REGEX =
  /^(\d{2}(\d{2}(\/?\d{2})?)?([-+](?:0|[1-9][0-9]{0,11})[A-Z]{1,3})+)+$/;

export interface ParsedBlock {
  period: Period;
  positions: TaxPosition[];
  /** Human description of the period in German (e.g. "März 2026"). */
  periodLabel: string;
}

export interface ParseResult {
  ok: boolean;
  blocks: ParsedBlock[];
  error?: string;
}

/**
 * Parse a Verwendungszweck string back into blocks. Returns `{ ok:false, error }`
 * if the input does not match the spec.
 */
export function parseVerwendungszweck(input: string): ParseResult {
  const line = input.trim();
  if (line.length === 0) return { ok: true, blocks: [] };
  if (line.length > MAX_LENGTH) {
    return { ok: false, blocks: [], error: `Zu lang (${line.length} > ${MAX_LENGTH}).` };
  }
  if (!LINE_REGEX.test(line)) {
    return { ok: false, blocks: [], error: "Struktur ungültig." };
  }
  const blockRegex = /([\d\/]+)((?:[-+]\d+[A-Z]+)+)/g;
  const blocks: ParsedBlock[] = [];
  let cursor = 0;
  let m: RegExpExecArray | null;
  while ((m = blockRegex.exec(line))) {
    if (m.index !== cursor) break;
    cursor += m[0].length;
    const period = parsePeriodToken(m[1]);
    if (!period) {
      return {
        ok: false,
        blocks: [],
        error: `Zeitraum "${m[1]}" nicht erkennbar.`,
      };
    }
    const positions: TaxPosition[] = [];
    for (const pm of m[2].matchAll(/([-+])(\d+)([A-Z]+)/g)) {
      const cents = Number(pm[2]);
      const signed = pm[1] === "-" ? -cents : cents;
      positions.push({ code: pm[3], amountEuros: signed / 100 });
    }
    blocks.push({ period, positions, periodLabel: describePeriod(period) });
  }
  if (cursor !== line.length) {
    return { ok: false, blocks: [], error: "Struktur ungültig." };
  }
  return { ok: true, blocks };
}

function parsePeriodToken(token: string): Period | null {
  const yy = Number(token.slice(0, 2));
  if (Number.isNaN(yy)) return null;
  const year = 2000 + yy;
  const rest = token.slice(2);
  if (rest.length === 0) return { kind: "year", year };
  if (rest.length === 2) {
    const month = Number(rest);
    if (!validMonth(month)) return null;
    return { kind: "month", year, month };
  }
  if (rest.length === 4) {
    const month = Number(rest.slice(0, 2));
    const day = Number(rest.slice(2, 4));
    if (!validMonth(month) || day < 1 || day > 31) return null;
    return { kind: "day", year, month, day };
  }
  if (rest.length === 5 && rest[2] === "/") {
    const a = Number(rest.slice(0, 2));
    const b = Number(rest.slice(3, 5));
    if (!validMonth(a) || !validMonth(b)) return null;
    if (a === 1 && b === 12) return { kind: "fullYear", year };
    if (a === 1 && b === 3) return { kind: "quarter", year, quarter: 1 };
    if (a === 4 && b === 6) return { kind: "quarter", year, quarter: 2 };
    if (a === 7 && b === 9) return { kind: "quarter", year, quarter: 3 };
    if (a === 10 && b === 12) return { kind: "quarter", year, quarter: 4 };
    if (b > a) return { kind: "monthRange", year, monthStart: a, monthEnd: b };
    return null;
  }
  return null;
}

function validMonth(m: number): boolean {
  return Number.isInteger(m) && m >= 1 && m <= 12;
}

/** Human German description, e.g. "März 2026" or "das 2. Quartal 2025". */
export function describePeriod(p: Period): string {
  const yyyy = String(p.year);
  switch (p.kind) {
    case "year":
      return `Jahr ${yyyy}`;
    case "month":
      return `${MONTHS_DE[p.month - 1]} ${yyyy}`;
    case "quarter":
      return `${p.quarter}. Quartal ${yyyy}`;
    case "day":
      return `${p.day}. ${MONTHS_DE[p.month - 1]} ${yyyy}`;
    case "monthRange":
      return `${MONTHS_DE[p.monthStart - 1]} bis ${MONTHS_DE[p.monthEnd - 1]} ${yyyy}`;
    case "fullYear":
      return `Jahr ${yyyy} (01-12)`;
  }
}
