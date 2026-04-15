# Finanzamt-Zahlung

A modern rewrite of the Austrian Finanzamt "Verwendungszweck" generator —
the structured payment reference used when paying taxes to the Austrian
tax authority. Implements the STUZZA spec ([reference](https://zv.psa.at/de/zahlungsverkehr/zahlungsreferenzen/finanzamt-zahlung.html))
in TypeScript with both a browser UI and a CLI.

## What it does

Austrian tax payments require a single-line payment reference no longer than
140 characters that encodes periods (month, quarter, year, …), tax codes
(Abgabenart, e.g. `L` Lohnsteuer, `U` Umsatzsteuer), signs (Abgabe/Gutschrift)
and amounts in cents. Example:

```
2603+234560L+123456DB+76500DZ2501/12+67890L+43200DB+7543DZ
```

This project

- builds that string from a structured list of tax positions,
- validates it against the official period/amount rules (257 tax codes, each
  with allowed period kinds and zero/negative-amount rules),
- decodes existing strings back into human-readable form,
- exposes the logic as a framework-agnostic library, a CLI, and a React UI.

Note: the Steuernummer is **not** part of the Verwendungszweck. Per the STUZZA
spec, the Verwendungszweck goes into the SEPA `<Ustr>` element (max 140
chars), while the Steuernummer is carried separately in `<EndToEndId>`. Most
banking apps ask for the Steuernummer in its own field for exactly this
reason.

## Stack

- Vite 8 · React 19 · TypeScript 6
- Tailwind CSS 4 (`@tailwindcss/vite`)
- shadcn/ui primitives (Radix under the hood)
- pnpm
- `tsx` for the CLI

## Getting started

```sh
pnpm install
pnpm dev          # React UI on http://localhost:5173
pnpm build        # production build → dist/
pnpm typecheck    # tsc -b --noEmit
pnpm test         # vitest run (parity tests against reference/)
```

## Library

`src/lib/verwendungszweck.ts` is the core. It has no React or DOM
dependencies and can be used from any TS/JS environment.

```ts
import {
  buildVerwendungszweck,
  parseVerwendungszweck,
  validateBlocks,
  taxCodesForPeriod,
} from "./src/lib/verwendungszweck";

const ref = buildVerwendungszweck([
  {
    period: { kind: "month", year: 2026, month: 3 },
    positions: [
      { code: "L",  amountEuros: 2345.60 },
      { code: "DB", amountEuros: 1234.56 },
      { code: "DZ", amountEuros:  765.00 },
    ],
  },
]);
// → "2603+234560L+123456DB+76500DZ"

const parsed = parseVerwendungszweck(ref);
// parsed.blocks[0].periodLabel === "März 2026"
```

Exported API:

- `buildVerwendungszweck(blocks)` — returns the 140-char string or throws on overflow/invalid input
- `parseVerwendungszweck(str)` — `{ ok, blocks, error? }` decoder
- `validateBlocks(blocks)` — non-throwing validator with structured `issues`
- `taxCodes` — deduplicated list of all known Abgabenart codes
- `taxCodesForPeriod(kind)` — codes valid for a specific period kind
- `formatPeriod`, `formatPosition`, `describePeriod` — serialization helpers
- `MAX_LENGTH` — 140

Types live in `src/lib/types.ts`. The 257-row tax-code table is auto-generated
in `src/lib/tax-code-entries.ts` from the STUZZA reference.

## CLI

Runs directly with `tsx` (no build step).

```sh
pnpm cli <period> <item>... [<period> <item>...] ...
pnpm cli --parse "<verwendungszweck>"
pnpm cli --codes [search]
pnpm cli --help
```

### Period tokens

| Syntax           | Meaning                     |
|------------------|-----------------------------|
| `2026`           | whole year                  |
| `2026-03`        | single month                |
| `2026-Q1`..`Q4`  | calendar quarter            |
| `2026-01-15`     | specific day                |
| `2026-03_05`     | month range (`_` to avoid shell clashes) |
| `2026-01/12`     | full calendar year 01–12    |

### Item tokens

- `CODE+AMOUNT` — e.g. `L+2345.60`, `DB-100.00`, `U+0`
- `CODE=+AMOUNT` — e.g. `L=+2345.60`

Codes are uppercase A–Z (1–3 chars). Amounts use `.` or `,` as decimal
separator. Sign determines Abgabe (`+`) vs Gutschrift (`-`).

### Example

```sh
pnpm cli \
  2026-03   L+2345.60 DB+1234.56 DZ+765 \
  2025-01/12 L+678.90  DB+432     DZ+75.43
# → 2603+234560L+123456DB+76500DZ2501/12+67890L+43200DB+7543DZ
# stderr: 58/140 Zeichen · 2 Zeitraum/Zeiträume · 6 Abgabe(n)

pnpm cli --parse "2603+234560L+123456DB+76500DZ"
# pretty-prints the decoded payment with German labels

pnpm cli --codes lohn
# L     Lohnsteuer
# LB    Fahrtenbeihilfe für Lehrlinge
# LBH   Fahrtenbeih. Lehrl. Heimf.
# …
```

Exit codes: `0` ok, `1` bad arguments, `2` validation failed (with an
explanation of which tax code / amount / period is incompatible).

## UI

`pnpm dev` then open <http://localhost:5173/>. The UI is a plain shadcn/ui
layout with subtle indigo accents for navigation:

- Left column: one card per Zeitraum with period kind + conditional fields
  (month/quarter/day/range) and a list of positions. The Abgabenart dropdown
  filters to codes valid for the chosen period kind.
- Right column (sticky on desktop): live Verwendungszweck string, a length
  meter against the 140-character limit, validation state, and a decoded
  table of all positions with a running Saldo.
- An import card at the bottom decodes an existing Verwendungszweck string
  into the editor.

The editor state is serialized into the URL hash (`#d=<url-encoded JSON>`)
on every change, so the page URL is a shareable permalink. Browser
back/forward works too.

## Tests

`pnpm test` runs the vitest suite in `tests/`. It loads the original STUZZA
JavaScript from `reference/` in a sandboxed Node `vm` context and asserts
byte-for-byte parity:

- every row of the 257-entry `taxs` table matches `TAX_CODE_ENTRIES`,
- the `stv` period-mask array matches `PERIOD_MASK`,
- `taxCodesForPeriod(kind)` returns the same codes in the same order as
  the reference's `(taxs[i+1] & stv[dsel])` filter,
- `parseVerwendungszweck` produces the same structural output as the
  reference `testline()` for a range of valid strings,
- amount-rule validation agrees with the reference `(abaw & rule) == abaw`
  check,
- `buildVerwendungszweck` reproduces the canonical STUZZA example.

## Project layout

```
.
├── cli.ts                          # tsx entry point
├── index.html
├── src/
│   ├── App.tsx                     # React UI
│   ├── main.tsx
│   ├── index.css                   # Tailwind v4 theme + tokens
│   ├── lib/
│   │   ├── verwendungszweck.ts     # core library
│   │   ├── tax-code-entries.ts     # auto-generated from reference/
│   │   ├── types.ts
│   │   └── utils.ts                # cn() helper
│   └── components/ui/              # shadcn primitives (Button, Input, Select, Label, Card)
└── reference/                      # original STUZZA JS/HTML (read-only)
```

## Reference

Based on the specification published by STUZZA / PSA Payment Services Austria:
<https://zv.psa.at/de/zahlungsverkehr/zahlungsreferenzen/finanzamt-zahlung.html>

The `reference/` directory contains the original JavaScript implementation
used to derive the 257 tax-code rules and period-matching bitmasks.

## License

Copyright (c) 2026 Werner Robitza

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the “Software”), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
