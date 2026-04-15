/**
 * EPC QR code payload builder (EPC069-12 / GiroCode).
 *
 * The payload is a newline-separated text block that banking apps parse
 * into a pre-filled SEPA credit transfer. See README and
 * https://www.europeanpaymentscouncil.eu/document-library/guidance-documents/quick-response-code-guidelines-enable-data-capture-initiation
 */

export const EPC_DEFAULT_NAME = "FA Österreich - Wien 2/20/21/22";
export const EPC_DEFAULT_IBAN = "AT930100000005504123";

export interface EpcPaymentInput {
  /** Beneficiary name, max 70 chars. */
  name: string;
  /** Beneficiary IBAN, spaces allowed (will be stripped). */
  iban: string;
  /** Optional beneficiary BIC (max 11 chars). Empty is allowed in v002. */
  bic?: string;
  /** Amount in euros. Must be between 0.01 and 999 999 999.99. */
  amountEuros: number;
  /** Verwendungszweck / unstructured remittance text, max 140 chars. */
  remittance: string;
}

export interface EpcValidation {
  ok: boolean;
  errors: string[];
}

const IBAN_RE = /^[A-Z]{2}\d{2}[A-Z0-9]+$/;

export function normalizeIban(iban: string): string {
  return iban.replace(/\s+/g, "").toUpperCase();
}

export function validateEpcInput(input: EpcPaymentInput): EpcValidation {
  const errors: string[] = [];
  if (!input.name || input.name.trim().length === 0) {
    errors.push("Empfängername fehlt.");
  } else if (input.name.length > 70) {
    errors.push("Empfängername überschreitet 70 Zeichen.");
  }
  const iban = normalizeIban(input.iban);
  if (!IBAN_RE.test(iban)) {
    errors.push("IBAN ungültig.");
  } else if (iban.length < 15 || iban.length > 34) {
    errors.push("IBAN-Länge außerhalb 15–34 Zeichen.");
  }
  if (input.bic && input.bic.length > 11) {
    errors.push("BIC überschreitet 11 Zeichen.");
  }
  if (
    !Number.isFinite(input.amountEuros) ||
    input.amountEuros < 0.01 ||
    input.amountEuros > 999_999_999.99
  ) {
    errors.push("Betrag außerhalb 0,01 – 999.999.999,99 EUR.");
  }
  if (input.remittance.length > 140) {
    errors.push("Verwendungszweck überschreitet 140 Zeichen.");
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Build the EPC QR text payload. The caller should validate first with
 * `validateEpcInput` — this function formats whatever it's given and will
 * happily produce an invalid payload if called on bad input.
 */
export function buildEpcPayload(input: EpcPaymentInput): string {
  const amount = input.amountEuros.toFixed(2);
  const lines: string[] = [
    "BCD",
    "002",
    "1",
    "SCT",
    input.bic ?? "",
    input.name,
    normalizeIban(input.iban),
    `EUR${amount}`,
    "", // purpose code (optional, unused)
    "", // structured reference (line 10) — we use Verwendungszweck instead
    input.remittance,
  ];
  // Drop only trailing empty lines per spec (line 12 is optional).
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines.join("\n");
}
