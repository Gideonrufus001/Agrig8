import type { MessageKey } from "./index";

/**
 * Map a trade status from the API or fixtures to its catalog key. Returns
 * `undefined` for statuses the catalog does not know so callers can decide
 * whether to show the raw value.
 */
const STATUS_KEYS: Record<string, MessageKey> = {
  "IN TRANSIT": "trade.status.inTransit",
  "IN-TRANSIT": "trade.status.inTransit",
  PENDING: "trade.status.pending",
  FUNDED: "trade.status.funded",
  SETTLED: "trade.status.settled",
  DISPUTED: "trade.status.disputed",
  DRAFT: "trade.status.draft",
  DELIVERED: "trade.status.delivered",
  LOCKED: "trade.status.locked",
  ACTIVE: "trade.status.active",
  COMPLETED: "trade.status.completed",
  CANCELLED: "trade.status.cancelled",
};

export function tradeStatusKey(status: string): MessageKey | undefined {
  return STATUS_KEYS[status.toUpperCase()];
}
