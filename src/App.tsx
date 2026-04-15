import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2, Copy, Check, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  buildVerwendungszweck,
  formatPeriod,
  parseVerwendungszweck,
  taxCodes,
  taxCodesForPeriod,
  validateBlocks,
  MAX_LENGTH,
  MONTHS_DE,
} from "@/lib/verwendungszweck";
import type {
  Period,
  PeriodKind,
  TaxBlock,
  TaxPosition,
} from "@/lib/types";
import {
  decodeStateFromHash,
  encodeStateToHash,
} from "@/lib/url-state";
import {
  buildEpcPayload,
  normalizeIban,
  validateEpcInput,
} from "@/lib/epc-qr";
import {
  DEFAULT_OFFICE_ID,
  FINANZAEMTER,
  findOfficeByIban,
  officeBeneficiaryName,
} from "@/lib/finanzaemter";
import { QrCode } from "@/components/QrCode";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/lib/utils";

// ─── UI state ───────────────────────────────────────────────────────────────

type Sign = "+" | "-";
interface UiPosition {
  id: string;
  code: string;
  sign: Sign;
  amount: string;
}
interface UiPeriod {
  kind: PeriodKind;
  year: string;
  month: string;
  day: string;
  quarter: "1" | "2" | "3" | "4";
  monthStart: string;
  monthEnd: string;
}
interface UiBlock {
  id: string;
  period: UiPeriod;
  positions: UiPosition[];
}

const uid = () => Math.random().toString(36).slice(2, 10);

const thisYear = new Date().getFullYear();
const thisMonth = new Date().getMonth() + 1;

const defaultPeriod = (): UiPeriod => ({
  kind: "month",
  year: String(thisYear),
  month: String(thisMonth).padStart(2, "0"),
  day: "01",
  quarter: "1",
  monthStart: "01",
  monthEnd: "12",
});

const defaultBlock = (): UiBlock => ({
  id: uid(),
  period: defaultPeriod(),
  positions: [{ id: uid(), code: "L", sign: "+", amount: "0.00" }],
});

function toDomainPeriod(p: UiPeriod): Period {
  const year = Number(p.year);
  switch (p.kind) {
    case "year":
      return { kind: "year", year };
    case "month":
      return { kind: "month", year, month: Number(p.month) };
    case "quarter":
      return {
        kind: "quarter",
        year,
        quarter: Number(p.quarter) as 1 | 2 | 3 | 4,
      };
    case "day":
      return {
        kind: "day",
        year,
        month: Number(p.month),
        day: Number(p.day),
      };
    case "monthRange":
      return {
        kind: "monthRange",
        year,
        monthStart: Number(p.monthStart),
        monthEnd: Number(p.monthEnd),
      };
    case "fullYear":
      return { kind: "fullYear", year };
  }
}

function toDomainPosition(p: UiPosition): TaxPosition {
  const abs = Number(p.amount.replace(",", ".")) || 0;
  return { code: p.code, amountEuros: p.sign === "-" ? -abs : abs };
}

function fromDomainPosition(p: TaxPosition): UiPosition {
  return {
    id: uid(),
    code: p.code,
    sign: p.amountEuros < 0 ? "-" : "+",
    amount: Math.abs(p.amountEuros).toFixed(2),
  };
}

function fromDomainPeriod(p: Period): UiPeriod {
  const base = defaultPeriod();
  base.kind = p.kind;
  base.year = String(p.year);
  if (p.kind === "month" || p.kind === "day")
    base.month = String(p.month).padStart(2, "0");
  if (p.kind === "day") base.day = String(p.day).padStart(2, "0");
  if (p.kind === "quarter")
    base.quarter = String(p.quarter) as "1" | "2" | "3" | "4";
  if (p.kind === "monthRange") {
    base.monthStart = String(p.monthStart).padStart(2, "0");
    base.monthEnd = String(p.monthEnd).padStart(2, "0");
  }
  return base;
}

// ─── Component ──────────────────────────────────────────────────────────────

const sampleBlocks = (): UiBlock[] => [
  {
    id: uid(),
    period: { ...defaultPeriod(), kind: "month" },
    positions: [
      { id: uid(), code: "L", sign: "+", amount: "2345.60" },
      { id: uid(), code: "DB", sign: "+", amount: "1234.56" },
      { id: uid(), code: "DZ", sign: "+", amount: "765.00" },
    ],
  },
];

interface UiPayment {
  name: string;
  iban: string;
  /** Empty string = auto-compute from positions; otherwise a decimal string. */
  amountOverride: string;
  /** If true, name/iban are editable and the office dropdown shows "Custom…". */
  custom: boolean;
}

const defaultPayment = (): UiPayment => {
  const office =
    FINANZAEMTER.find((o) => o.id === DEFAULT_OFFICE_ID) ?? FINANZAEMTER[0];
  return {
    name: officeBeneficiaryName(office),
    iban: office.iban,
    amountOverride: "",
    custom: false,
  };
};

interface HydratedState {
  blocks: UiBlock[];
  payment?: UiPayment;
}

function hydrateFromHash(): HydratedState | null {
  if (typeof window === "undefined") return null;
  const state = decodeStateFromHash(window.location.hash);
  if (!state || state.blocks.length === 0) return null;
  try {
    const blocks: UiBlock[] = state.blocks.map((b) => ({
      id: uid(),
      period: fromDomainPeriod(b.period),
      positions:
        b.positions.length > 0
          ? b.positions.map(fromDomainPosition)
          : [
              {
                id: uid(),
                code: "L",
                sign: "+" as Sign,
                amount: "0.00",
              },
            ],
    }));
    let payment: UiPayment | undefined;
    if (state.payment) {
      const fallback = defaultPayment();
      const name = state.payment.name ?? fallback.name;
      const iban = state.payment.iban ?? fallback.iban;
      // Treat as custom if the hash explicitly says so, or if the IBAN
      // doesn't match any known office.
      const custom =
        state.payment.custom === true ||
        findOfficeByIban(iban) == null;
      payment = {
        name,
        iban,
        amountOverride:
          state.payment.amountEuros == null
            ? ""
            : Number(state.payment.amountEuros).toFixed(2),
        custom,
      };
    }
    return { blocks, payment };
  } catch {
    return null;
  }
}

export default function App() {
  const initial = hydrateFromHash();
  const [blocks, setBlocks] = useState<UiBlock[]>(
    () => initial?.blocks ?? sampleBlocks()
  );
  const [payment, setPayment] = useState<UiPayment>(
    () => initial?.payment ?? defaultPayment()
  );

  const [importText, setImportText] = useState("");
  const [copied, setCopied] = useState(false);
  const skipNextHashSync = useRef(false);

  useEffect(() => {
    if (skipNextHashSync.current) {
      skipNextHashSync.current = false;
      return;
    }
    const override = payment.amountOverride.trim();
    const amountEuros =
      override === "" ? null : Number(override.replace(",", "."));
    const encoded = encodeStateToHash(
      blocks.map((b) => ({
        period: toDomainPeriod(b.period),
        positions: b.positions.map(toDomainPosition),
      })),
      {
        name: payment.name,
        iban: payment.iban,
        amountEuros: Number.isFinite(amountEuros as number)
          ? (amountEuros as number)
          : null,
        custom: payment.custom || undefined,
      }
    );
    const target = `#${encoded}`;
    if (window.location.hash !== target) {
      history.replaceState(null, "", target);
    }
  }, [blocks, payment]);

  useEffect(() => {
    const onHashChange = () => {
      const hydrated = hydrateFromHash();
      if (hydrated) {
        skipNextHashSync.current = true;
        setBlocks(hydrated.blocks);
        if (hydrated.payment) setPayment(hydrated.payment);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const domainBlocks: TaxBlock[] = useMemo(
    () =>
      blocks.map((b) => ({
        period: toDomainPeriod(b.period),
        positions: b.positions.map(toDomainPosition),
      })),
    [blocks]
  );

  const validation = useMemo(() => validateBlocks(domainBlocks), [domainBlocks]);

  const output = useMemo(() => {
    try {
      return buildVerwendungszweck(domainBlocks);
    } catch {
      return "";
    }
  }, [domainBlocks]);

  const updateBlock = (id: string, patch: Partial<UiBlock>) =>
    setBlocks((bs) => bs.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const updatePeriod = (id: string, patch: Partial<UiPeriod>) =>
    setBlocks((bs) =>
      bs.map((b) =>
        b.id === id ? { ...b, period: { ...b.period, ...patch } } : b
      )
    );
  const updatePosition = (
    bid: string,
    pid: string,
    patch: Partial<UiPosition>
  ) =>
    setBlocks((bs) =>
      bs.map((b) =>
        b.id === bid
          ? {
              ...b,
              positions: b.positions.map((p) =>
                p.id === pid ? { ...p, ...patch } : p
              ),
            }
          : b
      )
    );
  const addPosition = (bid: string) =>
    setBlocks((bs) =>
      bs.map((b) => {
        if (b.id !== bid) return b;
        const kind = b.period.kind;
        const codes = taxCodesForPeriod(kind);
        const existing = new Set(b.positions.map((p) => p.code));
        const next =
          codes.find((c) => !existing.has(c.code))?.code ?? codes[0]?.code ?? "L";
        return {
          ...b,
          positions: [
            ...b.positions,
            { id: uid(), code: next, sign: "+", amount: "0.00" },
          ],
        };
      })
    );
  const removePosition = (bid: string, pid: string) =>
    setBlocks((bs) =>
      bs.map((b) =>
        b.id === bid
          ? { ...b, positions: b.positions.filter((p) => p.id !== pid) }
          : b
      )
    );
  const addBlock = () => setBlocks((bs) => [...bs, defaultBlock()]);
  const removeBlock = (id: string) =>
    setBlocks((bs) => bs.filter((b) => b.id !== id));

  const doImport = () => {
    const res = parseVerwendungszweck(importText.trim());
    if (!res.ok) {
      alert(`Import fehlgeschlagen: ${res.error}`);
      return;
    }
    setBlocks(
      res.blocks.map((b) => ({
        id: uid(),
        period: fromDomainPeriod(b.period),
        positions: b.positions.map(fromDomainPosition),
      }))
    );
    setImportText("");
  };

  const doCopy = async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const length = output.length;
  const over = length > MAX_LENGTH;

  const autoAmount = useMemo(
    () =>
      domainBlocks.reduce(
        (sum, b) => sum + b.positions.reduce((s, p) => s + p.amountEuros, 0),
        0
      ),
    [domainBlocks]
  );
  const overrideAmount = (() => {
    const raw = payment.amountOverride.trim();
    if (raw === "") return null;
    const n = Number(raw.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  })();
  const effectiveAmount =
    overrideAmount != null ? overrideAmount : autoAmount;

  const epcInput = {
    name: payment.name,
    iban: payment.iban,
    amountEuros: effectiveAmount,
    remittance: output,
  };
  const epcValidation = validateEpcInput(epcInput);
  const canShowQr =
    validation.ok && output.length > 0 && epcValidation.ok;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Finanzamt-Zahlung
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Generator für den strukturierten Verwendungszweck
              österreichischer Steuerzahlungen (STUZZA, max. {MAX_LENGTH}{" "}
              Zeichen).
            </p>
          </div>
          <ThemeToggle />
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
          <div className="space-y-6">
            {blocks.map((block, i) => (
              <BlockEditor
                key={block.id}
                index={i}
                block={block}
                onUpdateBlock={(patch) => updateBlock(block.id, patch)}
                onUpdatePeriod={(patch) => updatePeriod(block.id, patch)}
                onUpdatePosition={(pid, patch) =>
                  updatePosition(block.id, pid, patch)
                }
                onAddPosition={() => addPosition(block.id)}
                onRemovePosition={(pid) => removePosition(block.id, pid)}
                onRemoveBlock={
                  blocks.length > 1 ? () => removeBlock(block.id) : undefined
                }
              />
            ))}

            <Button variant="outline" onClick={addBlock}>
              <Plus /> Zeitraum hinzufügen
            </Button>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Bestehenden Verwendungszweck einlesen</CardTitle>
                <CardDescription>
                  Fügt den decodierten Inhalt in die obigen Zeiträume ein.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex gap-2">
                  <Input
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    placeholder="z.B. 2603+234560L+123456DB+76500DZ"
                    className="font-mono text-xs"
                  />
                  <Button
                    variant="secondary"
                    onClick={doImport}
                    disabled={!importText.trim()}
                  >
                    Einlesen
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4 lg:sticky lg:top-8 lg:self-start">
            <Card className="border-brand/30">
              <CardHeader className="pb-3 bg-brand-soft/60 rounded-t-lg border-b border-brand/20">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm text-brand">
                    Verwendungszweck
                  </CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={doCopy}
                    disabled={!output || !validation.ok}
                    className={cn(
                      copied && "text-success"
                    )}
                  >
                    {copied ? (
                      <>
                        <Check /> Kopiert
                      </>
                    ) : (
                      <>
                        <Copy /> Kopieren
                      </>
                    )}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 pt-4">
                <div className="min-h-[64px] rounded-md border bg-muted/40 p-3">
                  {output ? (
                    <code className="font-mono text-sm break-all leading-relaxed">
                      {output}
                    </code>
                  ) : (
                    <div className="text-sm text-muted-foreground">
                      Noch kein gültiger Verwendungszweck.
                    </div>
                  )}
                </div>
                <LengthBar length={length} over={over} />
              </CardContent>
            </Card>

            <ValidationPanel validation={validation} />

            <PaymentPanel
              payment={payment}
              autoAmount={autoAmount}
              effectiveAmount={effectiveAmount}
              remittance={output}
              epcValidation={epcValidation}
              canShowQr={canShowQr}
              onChange={(patch) => setPayment((p) => ({ ...p, ...patch }))}
              onResetAmount={() =>
                setPayment((p) => ({ ...p, amountOverride: "" }))
              }
            />
          </div>
        </div>

        <footer className="mt-12 border-t pt-4 text-xs text-muted-foreground">
          <a
            href="https://zv.psa.at/de/zahlungsverkehr/zahlungsreferenzen/finanzamt-zahlung.html"
            target="_blank"
            rel="noreferrer"
            className="text-brand hover:underline"
          >
            Referenz: zv.psa.at / STUZZA Finanzamt-Zahlung
          </a>
        </footer>
      </div>
    </div>
  );
}

// ─── Block editor ───────────────────────────────────────────────────────────

function BlockEditor({
  index,
  block,
  onUpdatePeriod,
  onUpdatePosition,
  onAddPosition,
  onRemovePosition,
  onRemoveBlock,
}: {
  index: number;
  block: UiBlock;
  onUpdateBlock: (patch: Partial<UiBlock>) => void;
  onUpdatePeriod: (patch: Partial<UiPeriod>) => void;
  onUpdatePosition: (pid: string, patch: Partial<UiPosition>) => void;
  onAddPosition: () => void;
  onRemovePosition: (pid: string) => void;
  onRemoveBlock?: () => void;
}) {
  const periodCodes = taxCodesForPeriod(block.period.kind);
  const periodCodeSet = new Set(periodCodes.map((c) => c.code));

  let previewPeriod = "";
  try {
    previewPeriod = formatPeriod(toDomainPeriod(block.period));
  } catch {
    previewPeriod = "—";
  }

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-brand-soft px-2 font-mono text-xs font-medium text-brand">
              {index + 1}
            </span>
            <div>
              <CardTitle className="text-sm">Zeitraum</CardTitle>
              <CardDescription className="font-mono mt-0.5">
                {previewPeriod}
              </CardDescription>
            </div>
          </div>
          {onRemoveBlock && (
            <Button variant="ghost" size="sm" onClick={onRemoveBlock}>
              <Trash2 /> Entfernen
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Field label="Art">
            <Select
              value={block.period.kind}
              onValueChange={(v) => onUpdatePeriod({ kind: v as PeriodKind })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="month">Monat</SelectItem>
                <SelectItem value="quarter">Kalendervierteljahr</SelectItem>
                <SelectItem value="day">Tag</SelectItem>
                <SelectItem value="monthRange">Monatsbereich</SelectItem>
                <SelectItem value="fullYear">Jahr 01-12</SelectItem>
                <SelectItem value="year">Jahr</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <Field label="Jahr">
            <Input
              type="number"
              min={2000}
              max={2099}
              value={block.period.year}
              onChange={(e) => onUpdatePeriod({ year: e.target.value })}
            />
          </Field>

          {block.period.kind === "month" && (
            <Field label="Monat">
              <MonthSelect
                value={block.period.month}
                onChange={(v) => onUpdatePeriod({ month: v })}
              />
            </Field>
          )}
          {block.period.kind === "quarter" && (
            <Field label="Quartal">
              <Select
                value={block.period.quarter}
                onValueChange={(v) =>
                  onUpdatePeriod({ quarter: v as "1" | "2" | "3" | "4" })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Q1 · 01-03</SelectItem>
                  <SelectItem value="2">Q2 · 04-06</SelectItem>
                  <SelectItem value="3">Q3 · 07-09</SelectItem>
                  <SelectItem value="4">Q4 · 10-12</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          )}
          {block.period.kind === "day" && (
            <>
              <Field label="Monat">
                <MonthSelect
                  value={block.period.month}
                  onChange={(v) => onUpdatePeriod({ month: v })}
                />
              </Field>
              <Field label="Tag">
                <Input
                  type="number"
                  min={1}
                  max={31}
                  value={String(Number(block.period.day))}
                  onChange={(e) =>
                    onUpdatePeriod({
                      day: String(Number(e.target.value || 1)).padStart(2, "0"),
                    })
                  }
                />
              </Field>
            </>
          )}
          {block.period.kind === "monthRange" && (
            <>
              <Field label="Von">
                <MonthSelect
                  value={block.period.monthStart}
                  onChange={(v) => {
                    const patch: Partial<UiPeriod> = { monthStart: v };
                    if (Number(v) >= Number(block.period.monthEnd))
                      patch.monthEnd = String(
                        Math.min(12, Number(v) + 1)
                      ).padStart(2, "0");
                    onUpdatePeriod(patch);
                  }}
                  maxMonth={11}
                />
              </Field>
              <Field label="Bis">
                <MonthSelect
                  value={block.period.monthEnd}
                  onChange={(v) => onUpdatePeriod({ monthEnd: v })}
                  minMonth={Math.max(2, Number(block.period.monthStart) + 1)}
                />
              </Field>
            </>
          )}
        </div>

        <div className="space-y-2">
          <Label>Abgaben</Label>
          <div className="space-y-2">
            {block.positions.map((pos) => {
              const codeAllowed = periodCodeSet.has(pos.code);
              const currentTaxLabel = taxCodes.find((c) => c.code === pos.code)
                ?.label;
              return (
                <div
                  key={pos.id}
                  className="flex flex-wrap items-center gap-2 sm:flex-nowrap"
                >
                  <div className="w-28 shrink-0">
                    <Select
                      value={pos.sign}
                      onValueChange={(v) =>
                        onUpdatePosition(pos.id, { sign: v as Sign })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="+">Abgabe</SelectItem>
                        <SelectItem value="-">Gutschrift</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="relative w-32 shrink-0">
                    <Input
                      type="text"
                      inputMode="decimal"
                      value={pos.amount}
                      onChange={(e) =>
                        onUpdatePosition(pos.id, { amount: e.target.value })
                      }
                      onBlur={(e) => {
                        const n = Number(e.target.value.replace(",", "."));
                        if (!Number.isNaN(n)) {
                          onUpdatePosition(pos.id, {
                            amount: n.toFixed(2),
                          });
                        }
                      }}
                      className="pr-10 text-right font-mono"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                      €
                    </span>
                  </div>
                  <div className="flex-1 min-w-[180px]">
                    <Select
                      value={pos.code}
                      onValueChange={(v) =>
                        onUpdatePosition(pos.id, { code: v })
                      }
                    >
                      <SelectTrigger
                        className={cn(
                          !codeAllowed &&
                            "border-destructive text-destructive"
                        )}
                      >
                        <SelectValue>
                          <span className="font-mono">{pos.code}</span>
                          {currentTaxLabel && (
                            <span className="ml-2 text-muted-foreground">
                              {currentTaxLabel}
                            </span>
                          )}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent className="max-h-[360px]">
                        {periodCodes.map((c) => (
                          <SelectItem key={c.code} value={c.code}>
                            <span className="font-mono mr-2">{c.code}</span>
                            <span className="text-muted-foreground">
                              {c.label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onRemovePosition(pos.id)}
                    disabled={block.positions.length <= 1}
                    aria-label="Abgabe entfernen"
                  >
                    <Trash2 />
                  </Button>
                </div>
              );
            })}
          </div>
          <Button variant="outline" size="sm" onClick={onAddPosition}>
            <Plus /> Abgabe hinzufügen
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function MonthSelect({
  value,
  onChange,
  minMonth = 1,
  maxMonth = 12,
}: {
  value: string;
  onChange: (v: string) => void;
  minMonth?: number;
  maxMonth?: number;
}) {
  const months = Array.from({ length: 12 }, (_, i) => i + 1).filter(
    (m) => m >= minMonth && m <= maxMonth
  );
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {months.map((m) => (
          <SelectItem key={m} value={String(m).padStart(2, "0")}>
            {MONTHS_DE[m - 1]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ─── Output panels ──────────────────────────────────────────────────────────

function LengthBar({ length, over }: { length: number; over: boolean }) {
  const pct = Math.min(100, (length / MAX_LENGTH) * 100);
  const nearLimit = !over && length / MAX_LENGTH > 0.85;
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "absolute left-0 top-0 h-full transition-all",
            over
              ? "bg-destructive"
              : nearLimit
                ? "bg-warn"
                : "bg-brand"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="tabular-nums font-mono">
        <span
          className={cn(
            "font-medium",
            over
              ? "text-destructive"
              : nearLimit
                ? "text-warn"
                : "text-foreground"
          )}
        >
          {length}
        </span>
        <span> / {MAX_LENGTH}</span>
      </span>
    </div>
  );
}

function ValidationPanel({
  validation,
}: {
  validation: ReturnType<typeof validateBlocks>;
}) {
  if (validation.ok) return null;
  return (
    <Card className="border-destructive/60">
      <CardContent className="pt-6 space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium text-destructive">
          <AlertCircle className="size-4" />
          Validierungsfehler
        </div>
        <ul className="space-y-1 text-sm">
          {validation.issues.map((iss, i) => (
            <li key={i} className="flex gap-2">
              <span className="font-mono text-xs text-destructive mt-[3px] shrink-0">
                {iss.blockIndex !== undefined
                  ? `B${iss.blockIndex + 1}${
                      iss.positionIndex !== undefined
                        ? `·${iss.positionIndex + 1}`
                        : ""
                    }`
                  : "—"}
              </span>
              <span>{iss.message}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// ─── Payment / QR panel ─────────────────────────────────────────────────────

function PaymentPanel({
  payment,
  autoAmount,
  effectiveAmount,
  remittance,
  epcValidation,
  canShowQr,
  onChange,
  onResetAmount,
}: {
  payment: UiPayment;
  autoAmount: number;
  effectiveAmount: number;
  remittance: string;
  epcValidation: ReturnType<typeof validateEpcInput>;
  canShowQr: boolean;
  onChange: (patch: Partial<UiPayment>) => void;
  onResetAmount: () => void;
}) {
  const ibanNormalized = normalizeIban(payment.iban);
  const matchedOffice = findOfficeByIban(ibanNormalized);
  const officeValue = payment.custom
    ? "custom"
    : (matchedOffice?.id ?? "custom");
  const usingAuto = payment.amountOverride.trim() === "";
  const payload = canShowQr
    ? buildEpcPayload({
        name: payment.name,
        iban: ibanNormalized,
        amountEuros: effectiveAmount,
        remittance,
      })
    : null;

  const selectOffice = (id: string) => {
    if (id === "custom") {
      onChange({ custom: true });
      return;
    }
    const office = FINANZAEMTER.find((o) => o.id === id);
    if (!office) return;
    onChange({
      custom: false,
      name: officeBeneficiaryName(office),
      iban: office.iban,
    });
  };

  return (
    <Card className="border-brand/30">
      <CardHeader className="pb-3 bg-brand-soft/60 rounded-t-lg border-b border-brand/20">
        <CardTitle className="text-sm text-brand">Zahlung · EPC QR</CardTitle>
        <CardDescription>
          Scan mit George, ELBA &amp; Co. öffnet einen vorausgefüllten
          SEPA-Überweisungsauftrag.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <div className="space-y-2">
          <Label htmlFor="epc-office">Finanzamt-Dienststelle</Label>
          <Select value={officeValue} onValueChange={selectOffice}>
            <SelectTrigger id="epc-office">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-[360px]">
              {FINANZAEMTER.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  <span className="font-mono text-xs text-muted-foreground mr-2">
                    {o.id}
                  </span>
                  {o.label}
                </SelectItem>
              ))}
              <SelectItem value="custom">
                <span className="font-medium">Custom…</span>
                <span className="ml-2 text-muted-foreground">
                  eigener Empfänger &amp; IBAN
                </span>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="epc-name">Empfänger</Label>
          <Input
            id="epc-name"
            value={payment.name}
            onChange={(e) => onChange({ name: e.target.value })}
            maxLength={70}
            disabled={!payment.custom}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="epc-iban">IBAN</Label>
          <Input
            id="epc-iban"
            value={payment.iban}
            onChange={(e) => onChange({ iban: e.target.value })}
            className="font-mono"
            disabled={!payment.custom}
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="epc-amount">Betrag (EUR)</Label>
            {!usingAuto && (
              <button
                type="button"
                onClick={onResetAmount}
                className="text-xs text-brand hover:underline"
              >
                auf Summe zurücksetzen
              </button>
            )}
          </div>
          <div className="relative">
            <Input
              id="epc-amount"
              type="text"
              inputMode="decimal"
              value={
                usingAuto
                  ? autoAmount.toFixed(2)
                  : payment.amountOverride
              }
              onChange={(e) =>
                onChange({ amountOverride: e.target.value })
              }
              onBlur={(e) => {
                const raw = e.target.value.trim();
                if (raw === "") return;
                const n = Number(raw.replace(",", "."));
                if (Number.isFinite(n)) {
                  onChange({ amountOverride: n.toFixed(2) });
                }
              }}
              className="pr-10 text-right font-mono"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
              €
            </span>
          </div>
          {usingAuto && (
            <p className="text-xs text-muted-foreground">
              <b>Hinweis:</b> Automatisch berechnet aus der Summe aller Positionen.
            </p>
          )}
        </div>

        <div className="flex flex-col items-center gap-3 pt-2">
          {payload ? (
            <div className="rounded-md border bg-white p-3">
              <QrCode payload={payload} size={220} />
            </div>
          ) : (
            <div className="w-full rounded-md border border-dashed bg-muted/40 p-6 text-center text-xs text-muted-foreground">
              {remittance.length === 0
                ? "QR-Code wird angezeigt, sobald ein gültiger Verwendungszweck vorliegt."
                : epcValidation.errors[0] ?? "QR-Code nicht verfügbar."}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
