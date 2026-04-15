import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import vm from "node:vm";

/**
 * Load the original STUZZA reference implementation in a sandboxed VM context
 * and expose its data tables + pure helpers to the test suite.
 *
 * The reference code targets the browser (touches `document`, `window`), so
 * we only evaluate the portions that are pure JS: the `stv` period-mask array
 * and the `taxs` tax-code table from `steuern.js`, and the `testline` parser
 * from `steuernDOM.js`. `A(...)` is a tiny helper from `steuernDOM.js` that
 * returns its arguments as an arguments-like object — we stub it here.
 */

const here = dirname(fileURLToPath(import.meta.url));
const refDir = resolve(here, "../reference");

function readRef(file: string): string {
  return readFileSync(resolve(refDir, file), "utf8");
}

function extract(source: string, marker: RegExp): string {
  const match = source.match(marker);
  if (!match) throw new Error(`Reference block not found for ${marker}`);
  return match[0];
}

function buildContext() {
  const context: Record<string, unknown> = {
    // eslint-disable-next-line prefer-rest-params
    A: function A(this: unknown) {
      return Array.from(arguments);
    },
    texts: new Array(60).fill(""),
    months: [
      "Jänner",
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
    ],
  };
  vm.createContext(context);

  const steuern = readRef("steuern.js");
  const stvBlock = extract(steuern, /var\s+stv\s*=\s*A\([^)]*\);/);
  const taxsBlock = extract(steuern, /var\s+taxs\s*=\s*A\([\s\S]*?\);/);

  const dom = readRef("steuernDOM.js");
  const testlineBlock = extract(
    dom,
    /function\s+testline\(line\)\s*\{[\s\S]*?(?=\nfunction\s+fillline)/
  );

  vm.runInContext(stvBlock, context);
  vm.runInContext(taxsBlock, context);
  vm.runInContext(testlineBlock, context);

  return context;
}

export interface ReferenceTaxRow {
  code: string;
  periodMask: number;
  amountRule: number;
  label: string;
}

export interface ReferenceFixture {
  /** stv[i] for i in 1..6 — the STUZZA period-kind bitmask. */
  stv: number[];
  /** Flat (code, periodMask, amountRule, label) rows. */
  taxs: ReferenceTaxRow[];
  /** Parse a Verwendungszweck using the reference `testline` regex. */
  parse(line: string): unknown;
}

let cached: ReferenceFixture | null = null;

export function loadReference(): ReferenceFixture {
  if (cached) return cached;
  const ctx = buildContext() as unknown as {
    stv: number[];
    taxs: string[];
    testline: (line: string) => unknown;
  };
  const stv = Array.from(ctx.stv);
  const flat = Array.from(ctx.taxs);
  if (flat.length % 4 !== 0) {
    throw new Error(`taxs length ${flat.length} not divisible by 4`);
  }
  const rows: ReferenceTaxRow[] = [];
  for (let i = 0; i < flat.length; i += 4) {
    rows.push({
      code: String(flat[i]),
      periodMask: Number(flat[i + 1]),
      amountRule: Number(flat[i + 2]),
      label: String(flat[i + 3]),
    });
  }
  cached = {
    stv,
    taxs: rows,
    parse: (line: string) =>
      (ctx.testline as (l: string, nocom?: string) => unknown).call(
        ctx,
        line,
        "nocom"
      ),
  };
  return cached;
}
