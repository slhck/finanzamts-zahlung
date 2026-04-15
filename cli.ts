#!/usr/bin/env -S npx tsx
/**
 * finanzamt-zahlung CLI — build an Austrian Finanzamt Verwendungszweck
 * from tax positions.
 *
 * Usage (positional):
 *   tsx cli.ts <period> <item>... [<period> <item>...] ...
 *
 * Period tokens:
 *   2026-03          month (YYYY-MM)
 *   2026             year
 *   2026-Q1          quarter (Q1..Q4)
 *   2026-01-15       specific day (YYYY-MM-DD)
 *   2026-03_05       month range start_end (underscore to avoid shell issues)
 *   2026-01/12       full year (01/12)
 *
 * Item tokens:
 *   <CODE><+|->AMOUNT   e.g. L+2345.60   DB-100   U+0
 *   or                    CODE=+AMOUNT   e.g. L=+2345.60
 *
 * Flags:
 *   --parse "<str>"      Decode an existing Verwendungszweck
 *   --codes [search]     List tax codes (optional substring filter)
 *   --help               Show usage
 *
 * Exit codes: 0 ok, 1 user error, 2 validation error.
 */

import {
  buildVerwendungszweck,
  describePeriod,
  parseVerwendungszweck,
  taxCodes,
  taxCodesForPeriod,
  validateBlocks,
  MAX_LENGTH,
} from "./src/lib/verwendungszweck.ts";
import type { Period, TaxBlock, TaxPosition } from "./src/lib/types.ts";

const args = process.argv.slice(2);

function die(msg: string, code = 1): never {
  process.stderr.write(`\x1b[31mError:\x1b[0m ${msg}\n`);
  process.exit(code);
}

function usage(): void {
  process.stdout.write(
    `finanzamt-zahlung · Verwendungszweck-Generator

Usage:
  tsx cli.ts <period> <item>... [<period> <item>...] ...
  tsx cli.ts --parse "<verwendungszweck>"
  tsx cli.ts --codes [search]
  tsx cli.ts --help

Period tokens:
  2026-03        Month          2026           Year
  2026-Q1..Q4    Quarter        2026-01-15     Specific day
  2026-03_05     Month range    2026-01/12     Full calendar year

Item tokens (code must be uppercase A-Z{1,3}):
  L+2345.60     DB-100.00    U+0     KA=+1250

Example:
  tsx cli.ts 2026-03 L+2345.60 DB+1234.56 DZ+765 2025-01/12 L+678.90 DB+432 DZ+75.43

`
  );
}

interface CliOptions {
  parse?: string;
  listCodes?: string | true;
  help?: boolean;
  positional: string[];
}

function parseArgs(argv: string[]): CliOptions {
  const out: CliOptions = { positional: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") out.help = true;
    else if (a === "--parse") out.parse = argv[++i] ?? die("--parse needs a value");
    else if (a === "--codes") {
      const next = argv[i + 1];
      if (next && !next.startsWith("-")) {
        out.listCodes = next;
        i++;
      } else {
        out.listCodes = true;
      }
    } else if (a.startsWith("--")) {
      die(`Unknown flag: ${a}`);
    } else {
      out.positional.push(a);
    }
  }
  return out;
}

// ─── Period parsing ─────────────────────────────────────────────────────────

const YEAR_RE = /^(\d{4})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;
const QUARTER_RE = /^(\d{4})-Q([1-4])$/i;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const RANGE_RE = /^(\d{4})-(\d{2})_(\d{2})$/;
const FULLYEAR_RE = /^(\d{4})-01\/12$/;

function tryParsePeriod(tok: string): Period | null {
  let m: RegExpMatchArray | null;
  if ((m = tok.match(FULLYEAR_RE))) return { kind: "fullYear", year: +m[1] };
  if ((m = tok.match(YEAR_RE))) return { kind: "year", year: +m[1] };
  if ((m = tok.match(QUARTER_RE)))
    return { kind: "quarter", year: +m[1], quarter: +m[2] as 1 | 2 | 3 | 4 };
  if ((m = tok.match(DAY_RE)))
    return { kind: "day", year: +m[1], month: +m[2], day: +m[3] };
  if ((m = tok.match(RANGE_RE)))
    return {
      kind: "monthRange",
      year: +m[1],
      monthStart: +m[2],
      monthEnd: +m[3],
    };
  if ((m = tok.match(MONTH_RE)))
    return { kind: "month", year: +m[1], month: +m[2] };
  return null;
}

// ─── Item parsing ───────────────────────────────────────────────────────────

const ITEM_EQUALS_RE = /^([A-Z]{1,3})=([+-]?\d+(?:[.,]\d+)?)$/;
const ITEM_SIGN_RE = /^([A-Z]{1,3})([+-])(\d+(?:[.,]\d+)?)$/;

function tryParseItem(tok: string): TaxPosition | null {
  let m: RegExpMatchArray | null;
  if ((m = tok.match(ITEM_EQUALS_RE))) {
    const n = Number(m[2].replace(",", "."));
    if (Number.isNaN(n)) return null;
    return { code: m[1], amountEuros: n };
  }
  if ((m = tok.match(ITEM_SIGN_RE))) {
    const n = Number(m[3].replace(",", "."));
    if (Number.isNaN(n)) return null;
    return { code: m[1], amountEuros: m[2] === "-" ? -n : n };
  }
  return null;
}

// ─── Main ───────────────────────────────────────────────────────────────────

function main(): void {
  const opts = parseArgs(args);

  if (opts.help || (opts.positional.length === 0 && !opts.parse && !opts.listCodes)) {
    usage();
    process.exit(opts.help ? 0 : 1);
  }

  if (opts.parse) {
    const res = parseVerwendungszweck(opts.parse);
    if (!res.ok) die(res.error ?? "parse failed", 2);
    for (const b of res.blocks) {
      process.stdout.write(`\x1b[2m${"─".repeat(40)}\x1b[0m\n`);
      process.stdout.write(`\x1b[1m${b.periodLabel}\x1b[0m\n`);
      for (const p of b.positions) {
        const entry = taxCodes.find((c) => c.code === p.code);
        const label = entry ? entry.label : "(unbekannt)";
        const sign = p.amountEuros < 0 ? "−" : "+";
        process.stdout.write(
          `  ${sign}${Math.abs(p.amountEuros).toFixed(2).padStart(12)} EUR  ` +
            `\x1b[33m${p.code.padEnd(3)}\x1b[0m  ${label}\n`
        );
      }
    }
    return;
  }

  if (opts.listCodes) {
    const filter =
      typeof opts.listCodes === "string" ? opts.listCodes.toLowerCase() : null;
    for (const c of taxCodes) {
      if (
        filter &&
        !c.code.toLowerCase().includes(filter) &&
        !c.label.toLowerCase().includes(filter)
      )
        continue;
      process.stdout.write(
        `\x1b[33m${c.code.padEnd(4)}\x1b[0m  ${c.label}\n`
      );
    }
    return;
  }

  // Positional: walk tokens. Each token that looks like a period opens a new block.
  const blocks: TaxBlock[] = [];
  let currentPeriod: Period | null = null;
  let currentPositions: TaxPosition[] = [];

  const flushBlock = () => {
    if (currentPeriod !== null) {
      if (currentPositions.length === 0) {
        die(
          `Zeitraum "${describePeriod(currentPeriod)}" hat keine Abgaben.`
        );
      }
      blocks.push({ period: currentPeriod, positions: currentPositions });
    }
  };

  for (const tok of opts.positional) {
    const period = tryParsePeriod(tok);
    if (period) {
      flushBlock();
      currentPeriod = period;
      currentPositions = [];
      continue;
    }
    const item = tryParseItem(tok);
    if (!item) die(`Kann "${tok}" nicht als Zeitraum oder Abgabe lesen.`);
    if (currentPeriod === null) {
      die(`Abgabe "${tok}" vor dem ersten Zeitraum.`);
    }
    currentPositions.push(item);
  }
  flushBlock();

  const validation = validateBlocks(blocks);
  if (!validation.ok) {
    process.stderr.write("\x1b[31mValidierung fehlgeschlagen:\x1b[0m\n");
    for (const issue of validation.issues) {
      const loc =
        issue.blockIndex !== undefined
          ? `  [Block ${issue.blockIndex + 1}${
              issue.positionIndex !== undefined
                ? `, Pos ${issue.positionIndex + 1}`
                : ""
            }]`
          : "  [–]";
      process.stderr.write(`${loc} ${issue.message}\n`);
    }
    // For period-compat errors, show what would've been allowed
    for (const issue of validation.issues) {
      if (
        issue.blockIndex !== undefined &&
        issue.positionIndex !== undefined &&
        /nicht zulässig/.test(issue.message)
      ) {
        const b = blocks[issue.blockIndex];
        const bad = b.positions[issue.positionIndex].code;
        const allowed = taxCodesForPeriod(b.period.kind)
          .filter((c) => c.code.startsWith(bad[0]))
          .slice(0, 6)
          .map((c) => c.code)
          .join(", ");
        if (allowed)
          process.stderr.write(`    → verfügbar ähnlich: ${allowed}\n`);
      }
    }
    process.exit(2);
  }

  const result = buildVerwendungszweck(blocks);
  process.stdout.write(result + "\n");
  process.stderr.write(
    `\x1b[2m${result.length}/${MAX_LENGTH} Zeichen · ${blocks.length} Zeitraum/Zeiträume · ` +
      `${blocks.reduce((n, b) => n + b.positions.length, 0)} Abgabe(n)\x1b[0m\n`
  );
}

main();
