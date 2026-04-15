import type { Period, TaxBlock } from "./types";

/**
 * URL persistence for the UI state. We encode the *domain* representation
 * (periods + positions + payment settings) as JSON in the URL hash so that
 * URLs are shareable and survive page reloads without any server. Keeping
 * it in the hash (rather than the query string) keeps the payload out of
 * server logs and referrers.
 *
 * Layout: `#d=<url-encoded JSON blocks>&p=<url-encoded JSON payment>`.
 * Each key is independent, so older `#d=…` URLs remain compatible.
 */

const HASH_KEY_BLOCKS = "d";
const HASH_KEY_PAYMENT = "p";

export interface SerializedPosition {
  code: string;
  amountEuros: number;
}

export interface SerializedBlock {
  period: Period;
  positions: SerializedPosition[];
}

export interface SerializedPayment {
  name?: string;
  iban?: string;
  /** null means "auto-compute from positions". */
  amountEuros?: number | null;
  /** Explicit "custom mode" flag (user manually entered name/IBAN). */
  custom?: boolean;
}

export interface SerializedState {
  blocks: SerializedBlock[];
  payment?: SerializedPayment;
}

export function encodeStateToHash(
  blocks: TaxBlock[],
  payment?: SerializedPayment
): string {
  const blocksPayload: SerializedBlock[] = blocks.map((b) => ({
    period: b.period,
    positions: b.positions.map((p) => ({
      code: p.code,
      amountEuros: p.amountEuros,
    })),
  }));
  const parts = [
    `${HASH_KEY_BLOCKS}=${encodeURIComponent(JSON.stringify(blocksPayload))}`,
  ];
  if (payment) {
    parts.push(
      `${HASH_KEY_PAYMENT}=${encodeURIComponent(JSON.stringify(payment))}`
    );
  }
  return parts.join("&");
}

export function decodeStateFromHash(hash: string): SerializedState | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const blocksRaw = params.get(HASH_KEY_BLOCKS);
  if (!blocksRaw) return null;
  let blocks: SerializedBlock[];
  try {
    const parsed = JSON.parse(decodeURIComponent(blocksRaw));
    if (!Array.isArray(parsed)) return null;
    blocks = parsed as SerializedBlock[];
  } catch {
    return null;
  }
  const paymentRaw = params.get(HASH_KEY_PAYMENT);
  let payment: SerializedPayment | undefined;
  if (paymentRaw) {
    try {
      const parsed = JSON.parse(decodeURIComponent(paymentRaw));
      if (parsed && typeof parsed === "object") {
        payment = parsed as SerializedPayment;
      }
    } catch {
      // leave payment undefined — still return blocks
    }
  }
  return { blocks, payment };
}

// ─── Backwards-compatible aliases (blocks-only) ────────────────────────────
// Kept so existing call sites and tests continue to work.

export function encodeBlocksToHash(blocks: TaxBlock[]): string {
  return encodeStateToHash(blocks);
}

export function decodeBlocksFromHash(
  hash: string
): SerializedBlock[] | null {
  return decodeStateFromHash(hash)?.blocks ?? null;
}
