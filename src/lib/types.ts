export type PeriodKind =
  | "year"
  | "month"
  | "quarter"
  | "day"
  | "monthRange"
  | "fullYear";

export interface YearPeriod {
  kind: "year";
  year: number;
}
export interface MonthPeriod {
  kind: "month";
  year: number;
  month: number;
}
export interface QuarterPeriod {
  kind: "quarter";
  year: number;
  quarter: 1 | 2 | 3 | 4;
}
export interface DayPeriod {
  kind: "day";
  year: number;
  month: number;
  day: number;
}
export interface MonthRangePeriod {
  kind: "monthRange";
  year: number;
  monthStart: number;
  monthEnd: number;
}
export interface FullYearPeriod {
  kind: "fullYear";
  year: number;
}

export type Period =
  | YearPeriod
  | MonthPeriod
  | QuarterPeriod
  | DayPeriod
  | MonthRangePeriod
  | FullYearPeriod;

export interface TaxPosition {
  code: string;
  amountEuros: number;
}

export interface TaxBlock {
  period: Period;
  positions: TaxPosition[];
}

export interface TaxCodeEntry {
  code: string;
  periodMask: number;
  amountRule: number;
  label: string;
}

export interface ValidationIssue {
  blockIndex?: number;
  positionIndex?: number;
  message: string;
}
