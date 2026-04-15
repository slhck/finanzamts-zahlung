import { normalizeIban } from "./epc-qr";

/**
 * Austrian Finanzamt "Dienststellen" (local offices) and their payment IBANs,
 * per the 2025 directory published by the BMF. The `id` is a stable short
 * slug used in the UI dropdown; the `label` is a short human-readable name
 * that fits into the 70-char EPC beneficiary field together with the
 * `FA Österreich - ` prefix.
 *
 * Sourced from: https://www.bmf.gv.at/themen/steuern/fristen-verfahren/steuerzahlungen.html
 */
export interface FinanzamtOffice {
  id: string;
  label: string;
  iban: string;
}

export const FINANZAEMTER: readonly FinanzamtOffice[] = [
  { id: "03", label: "Wien 3/6/7/11/15 Schwechat Gerasdorf", iban: "AT870100000005504037" },
  { id: "06", label: "Wien 8/16/17", iban: "AT260100000005504068" },
  { id: "07", label: "Wien 4/5/9/10/18/19 Klosterneuburg", iban: "AT310100000005504075" },
  { id: "08", label: "Wien 12/13/14 Purkersdorf", iban: "AT360100000005504082" },
  { id: "09", label: "Wien 1/23", iban: "AT620100000005504099" },
  { id: "10a", label: "Sonderzust. RechtsgesGeb/Verwaltungsgerichte", iban: "AT830100000005504109" },
  { id: "10b", label: "Sonderzust. feste Gebühren (nur Behörden)", iban: "AT560100000005804713" },
  { id: "12", label: "Wien 2/20/21/22", iban: "AT930100000005504123" },
  { id: "15", label: "Amstetten Melk Scheibbs", iban: "AT320100000005504154" },
  { id: "16", label: "Baden Mödling", iban: "AT370100000005504161" },
  { id: "22", label: "Weinviertel", iban: "AT280100000005504226" },
  { id: "23", label: "Waldviertel", iban: "AT330100000005504233" },
  { id: "29", label: "Niederösterreich Mitte", iban: "AT080100000005504295" },
  { id: "38", label: "Bruck Eisenstadt Oberwart", iban: "AT140100000005504381" },
  { id: "41", label: "Braunau Ried Schärding", iban: "AT540100000005524419" },
  { id: "46", label: "Linz", iban: "AT030100000005524464" },
  { id: "51", label: "Kirchdorf Perg Steyr", iban: "AT650100000005524512" },
  { id: "52", label: "Freistadt Rohrbach Urfahr", iban: "AT910100000005524529" },
  { id: "53", label: "Gmunden Vöcklabruck", iban: "AT960100000005524536" },
  { id: "54", label: "Grieskirchen Wels", iban: "AT040100000005524543" },
  { id: "57", label: "Klagenfurt St. Veit Wolfsberg", iban: "AT920100000005564572" },
  { id: "61", label: "Spittal Villach", iban: "AT520100000005564613" },
  { id: "67", label: "Oststeiermark", iban: "AT070100000005534674" },
  { id: "68", label: "Graz-Stadt", iban: "AT120100000005534681" },
  { id: "69", label: "Steiermark Mitte", iban: "AT380100000005534698" },
  { id: "71", label: "Judenburg Liezen", iban: "AT640100000005534715" },
  { id: "72", label: "Deutschlandsberg Leibnitz Voitsberg", iban: "AT690100000005534722" },
  { id: "81", label: "Innsbruck", iban: "AT310100000005544815" },
  { id: "83", label: "Tirol Ost", iban: "AT620100000005544839" },
  { id: "84", label: "Landeck Reutte", iban: "AT670100000005544846" },
  { id: "90", label: "St. Johann Tamsweg Zell am See", iban: "AT900100000005554908" },
  { id: "91", label: "Salzburg-Stadt", iban: "AT950100000005554915" },
  { id: "93", label: "Salzburg-Land", iban: "AT290100000005554939" },
  { id: "98", label: "Vorarlberg", iban: "AT630100000005574988" },
];

export const FINANZAMT_NAME_PREFIX = "FA Österreich - ";

/** Beneficiary name for an office as it should appear on the EPC QR. */
export function officeBeneficiaryName(office: FinanzamtOffice): string {
  return FINANZAMT_NAME_PREFIX + office.label;
}

/** Look up an office by IBAN (ignoring spaces/case). Returns null if unknown. */
export function findOfficeByIban(iban: string): FinanzamtOffice | null {
  const needle = normalizeIban(iban);
  return FINANZAEMTER.find((o) => o.iban === needle) ?? null;
}

/** Default office used when no hash state is present: FA Wien 2/20/21/22. */
export const DEFAULT_OFFICE_ID = "12";
