"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { signTransaction } from "@stellar/freighter-api";
import { useAuth } from "@/hooks/useAuth";
import { useTradeDetail } from "@/hooks/useTradeDetail";
import { useWallet } from "@/hooks/useWallet";
import { api, ApiError } from "@/lib/api";
import { apiConfig } from "@/lib/api";
import { TxSummaryModal, type TxSummaryItem } from "@/components/ui/TxSummaryModal";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { useLocale } from "@/hooks/useLocale";
import { formatDateTime, type MessageKey } from "@/lib/i18n";
import { tradeStatusKey } from "@/lib/i18n/trade";

function formatAddress(address: string) {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function InfoCard({
  title,
  value,
  helper,
}: {
  title: string;
  value: string;
  helper: string;
}) {
  return (
    <div className="rounded-lg border border-border-default bg-bg-card p-4">
      <p className="text-xs uppercase tracking-wide text-text-muted">{title}</p>
      <p className="mt-3 text-lg font-semibold text-text-primary font-mono">{value}</p>
      <p className="mt-2 text-xs text-text-secondary">{helper}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const { t } = useLocale();
  const colors: Record<string, string> = {
    FUNDED: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    PENDING: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    SETTLED: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    DISPUTED: "bg-red-500/15 text-red-400 border-red-500/30",
    CANCELLED: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
  };
  const cls = colors[status.toUpperCase()] ?? "bg-zinc-500/15 text-zinc-400 border-zinc-500/30";
  const key = tradeStatusKey(status);
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {key ? t(key) : status}
    </span>
  );
}

type UserRole = "buyer" | "seller" | "mediator" | "observer";

function deriveRole(
  walletAddress: string | null,
  buyerAddress: string,
  sellerAddress: string,
): UserRole {
  if (!walletAddress) return "observer";
  const addr = walletAddress.toLowerCase();
  if (addr === buyerAddress.toLowerCase()) return "buyer";
  if (addr === sellerAddress.toLowerCase()) return "seller";
  return "observer";
}

/**
 * Build the human-readable summary items shown in TxSummaryModal (#71).
 * These are derived from the trade object and the action being performed,
 * not from raw XDR decoding, so they are always readable.
 */
function buildSummaryItems(
  translate: (key: MessageKey, params?: Record<string, string | number>) => string,
  actionLabel: string,
  trade: {
    tradeId: string;
    amountCngn: string;
    buyerAddress: string;
    sellerAddress: string;
    status: string;
  },
  role: UserRole,
): TxSummaryItem[] {
  const items: TxSummaryItem[] = [
    { label: translate("trade.detail.summaryAction"), value: actionLabel },
    { label: translate("trade.detail.summaryTradeId"), value: trade.tradeId },
    {
      label: translate("trade.detail.summaryAmount"),
      value: `${trade.amountCngn} cNGN`,
    },
  ];

  if (role === "buyer") {
    items.push({ label: translate("trade.detail.summarySeller"), value: trade.sellerAddress });
  } else if (role === "seller") {
    items.push({ label: translate("trade.detail.summaryBuyer"), value: trade.buyerAddress });
  }

  const statusKey = tradeStatusKey(trade.status);
  items.push({
    label: translate("trade.detail.summaryStatus"),
    value: statusKey ? translate(statusKey) : trade.status,
  });

  return items;
}

// ─── Pending action state ─────────────────────────────────────────────────────

interface PendingAction {
  label: string;
  unsignedXdr: string;
  summaryItems: TxSummaryItem[];
}

export default function TradeDetailPage() {
  const { t } = useLocale();
  const params = useParams<{ id: string }>();
  const tradeId = params?.id ?? "UNKNOWN";

  const { token, address, isAuthenticated } = useAuth();
  const { trade, loading, error, refetch } = useTradeDetail(tradeId);
  const { balance, asset } = useWallet();

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // #71 — pending action waits in state until user confirms in TxSummaryModal.
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  // #38 — confirmation gate for destructive actions before the API call.
  type DestructiveIntent = "confirm-delivery" | "release-funds" | "initiate-dispute";
  const [destructiveIntent, setDestructiveIntent] = useState<DestructiveIntent | null>(null);
  const [disputeReason, setDisputeReason] = useState("");

  const role: UserRole = trade
    ? deriveRole(address, trade.buyerAddress, trade.sellerAddress)
    : "observer";

  const status = (trade?.status ?? "").toUpperCase();
  const statusKey = tradeStatusKey(status);
  const statusLabel = statusKey ? t(statusKey) : status;
  const roleLabel = t(`trade.role.${role}` as MessageKey);

  /**
   * Phase 1: call the API to get the unsigned XDR, then show the summary modal.
   * Phase 2 (onConfirmSign): user approves → sign with Freighter.
   */
  async function runAction(
    label: string,
    apiCall: () => Promise<{ unsignedXdr: string }>,
  ) {
    if (!token || !trade) return;

    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const { unsignedXdr } = await apiCall();
      const summaryItems = buildSummaryItems(t, label, trade, role);
      // Stash the XDR; the modal will be opened via pendingAction state.
      setPendingAction({ label, unsignedXdr, summaryItems });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : t("trade.detail.actionFailed", { label });
      setActionError(message);
    } finally {
      setActionLoading(false);
    }
  }

  /** Called when user clicks "Sign with Freighter" in TxSummaryModal. */
  async function onConfirmSign() {
    if (!pendingAction) return;

    const { label, unsignedXdr } = pendingAction;
    setActionLoading(true);
    setActionError(null);

    try {
      const networkPassphrase = apiConfig.getStellarNetworkPassphrase();

      const result = await signTransaction(unsignedXdr, {
        networkPassphrase,
        address: address ?? undefined,
      });

      if ("error" in result && result.error) {
        throw new Error(
          (result.error as { message?: string }).message ??
            t("trade.detail.signingFailed"),
        );
      }

      setActionSuccess(t("trade.detail.actionSuccess", { label }));
      void refetch();
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : t("trade.detail.actionFailed", { label });
      setActionError(message);
    } finally {
      setActionLoading(false);
      setPendingAction(null);
    }
  }

  function handleDeposit() {
    void runAction(t("trade.action.depositFunds"), () =>
      api.trades.deposit(token!, tradeId),
    );
  }

  function handleConfirmDelivery() {
    setDestructiveIntent("confirm-delivery");
  }

  function handleReleaseFunds() {
    setDestructiveIntent("release-funds");
  }

  function handleInitiateDispute() {
    setDisputeReason("");
    setDestructiveIntent("initiate-dispute");
  }

  function executeDestructiveAction() {
    setDestructiveIntent(null);
    if (destructiveIntent === "confirm-delivery") {
      void runAction(t("trade.action.confirmDelivery"), () =>
        api.trades.confirmDelivery(token!, tradeId),
      );
    } else if (destructiveIntent === "release-funds") {
      void runAction(t("trade.action.releaseFunds"), () =>
        api.trades.releaseFunds(token!, tradeId),
      );
    } else if (destructiveIntent === "initiate-dispute") {
      if (!disputeReason || disputeReason.length < 10) {
        setActionError(t("trade.detail.disputeReasonTooShort"));
        return;
      }
      void runAction(t("trade.action.initiateDispute"), () =>
        api.trades.initiateDispute(token!, tradeId, disputeReason, "other"),
      );
    }
  }

  return (
    <div className="px-6 py-8 max-w-6xl mx-auto">
      {/* #38 — Confirm Delivery confirmation modal */}
      <ConfirmActionModal
        open={destructiveIntent === "confirm-delivery"}
        onOpenChange={(open) => { if (!open) setDestructiveIntent(null); }}
        title={t("trade.detail.confirmDeliveryTitle")}
        message={t("trade.detail.confirmDeliveryMessage")}
        confirmLabel={t("trade.detail.confirmDeliveryConfirm")}
        variant="warning"
        onConfirm={executeDestructiveAction}
        loading={actionLoading}
      />

      {/* #38 — Release Funds confirmation modal */}
      <ConfirmActionModal
        open={destructiveIntent === "release-funds"}
        onOpenChange={(open) => { if (!open) setDestructiveIntent(null); }}
        title={t("trade.detail.releaseTitle")}
        message={t("trade.detail.releaseMessage")}
        confirmLabel={t("trade.action.releaseFunds")}
        variant="danger"
        onConfirm={executeDestructiveAction}
        loading={actionLoading}
      />

      {/* #38 — Initiate Dispute confirmation modal */}
      <ConfirmActionModal
        open={destructiveIntent === "initiate-dispute"}
        onOpenChange={(open) => { if (!open) setDestructiveIntent(null); }}
        title={t("trade.detail.initiateDisputeTitle")}
        message={
          <div className="flex flex-col gap-3">
            <p>{t("trade.detail.initiateDisputeMessage")}</p>
            <textarea
              className="w-full rounded-md border border-border-default bg-bg-card px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-gold"
              rows={3}
              placeholder={t("trade.detail.disputeReasonPlaceholder")}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              aria-label={t("trade.detail.disputeReasonAria")}
            />
          </div>
        }
        confirmLabel={t("trade.action.initiateDispute")}
        variant="danger"
        onConfirm={executeDestructiveAction}
        loading={actionLoading}
      />

      {/* #71 — Transaction summary modal shown before Freighter signing */}
      <TxSummaryModal
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
        actionLabel={pendingAction?.label ?? ""}
        items={pendingAction?.summaryItems ?? []}
        onConfirm={() => void onConfirmSign()}
        loading={actionLoading}
      />

      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-text-primary">
          {t("trade.detail.title")}
        </h1>
        <Link
          href="/trades"
          className="px-3 py-1.5 rounded-md border border-border-default hover:border-border-hover text-text-secondary hover:text-text-primary transition-colors"
        >
          {t("trade.detail.backToTrades")}
        </Link>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center py-12">
          <svg className="animate-spin w-8 h-8 text-gold" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
            <path d="M12 2a10 10 0 0 1 10 10" />
          </svg>
        </div>
      )}

      {error && !loading && (
        <div className="rounded-lg border border-status-danger/20 bg-red-500/10 px-4 py-3 text-center">
          <p className="text-status-danger text-sm">{error}</p>
          <button
            onClick={() => void refetch()}
            className="mt-2 text-xs underline text-text-secondary hover:text-text-primary"
          >
            {t("common.retry")}
          </button>
        </div>
      )}

      {/* Trade data */}
      {!loading && !error && trade && (
        <div className="space-y-6">
          {/* Identity row */}
          <div className="rounded-lg border border-border-default bg-bg-card p-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-text-muted">
                  {t("trade.detail.tradeId")}
                </p>
                <p className="mt-2 text-xl font-semibold text-text-primary font-mono">{trade.tradeId}</p>
                <p className="mt-2 text-xs text-text-muted">
                  {t("trade.detail.created", {
                    date: formatDateTime(trade.createdAt),
                  })}
                </p>
                <p className="mt-1 text-xs text-text-muted">
                  {t("trade.detail.updated", {
                    date: formatDateTime(trade.updatedAt),
                  })}
                </p>
              </div>
              <div className="flex flex-col items-start sm:items-end gap-2">
                <StatusBadge status={trade.status} />
                {role !== "observer" && (
                  <span className="text-xs text-text-muted capitalize">
                    {t("trade.role.yourRole", { role: roleLabel })}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Wallet balance */}
          {isAuthenticated && balance !== null && (
            <div className="rounded-lg border border-border-default bg-bg-card p-4 flex items-center justify-between">
              <p className="text-xs uppercase tracking-wide text-text-muted">
                {t("trade.detail.walletBalance")}
              </p>
              <p className="text-sm font-semibold text-text-primary">
                {balance} {asset}
              </p>
            </div>
          )}

          {/* On-chain + off-chain status panel */}
          <div className="rounded-lg border border-border-default bg-bg-card p-5 space-y-3">
            <p className="text-xs uppercase tracking-wide text-text-muted mb-3">
              {t("trade.detail.contractState")}
            </p>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-text-muted">
                  {t("trade.detail.offChain")}
                </span>{" "}
                <span className="font-medium text-text-primary capitalize">{statusLabel}</span>
              </div>
              <div>
                <span className="text-text-muted">
                  {t("trade.detail.onChain")}
                </span>{" "}
                <span className="font-medium text-text-primary capitalize">{statusLabel}</span>
              </div>
            </div>
          </div>

          {/* Financial summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <InfoCard
              title={t("trade.detail.amount")}
              value={`${trade.amountCngn} cNGN`}
              helper={t("trade.detail.totalTradeValue")}
            />
            <InfoCard
              title={t("trade.detail.buyer")}
              value={formatAddress(trade.buyerAddress)}
              helper={t("trade.detail.buyerWalletHelper")}
            />
            <InfoCard
              title={t("trade.detail.seller")}
              value={formatAddress(trade.sellerAddress)}
              helper={t("trade.detail.sellerWalletHelper")}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InfoCard
              title={t("trade.detail.buyerLossRatio")}
              value={`${(trade.buyerLossBps / 100).toFixed(2)}%`}
              helper={t("trade.detail.buyerLossHelper")}
            />
            <InfoCard
              title={t("trade.detail.sellerLossRatio")}
              value={`${(trade.sellerLossBps / 100).toFixed(2)}%`}
              helper={t("trade.detail.sellerLossHelper")}
            />
          </div>

          {/* Action feedback */}
          {actionError && (
            <div className="rounded-lg border border-status-danger/20 bg-red-500/10 px-4 py-3 text-sm text-status-danger">
              {actionError}
            </div>
          )}
          {actionSuccess && (
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
              {actionSuccess}
            </div>
          )}

          {/* Role-based action buttons */}
          {isAuthenticated && (
            <div className="rounded-lg border border-border-default bg-bg-card p-5">
              <p className="text-xs uppercase tracking-wide text-text-muted mb-4">
                {t("trade.detail.actions")}
              </p>
              <div className="flex flex-wrap gap-3">
                {role === "buyer" && status === "PENDING" && (
                  <button
                    onClick={handleDeposit}
                    disabled={actionLoading}
                    data-testid="action-deposit"
                    className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-text-inverse transition-colors hover:bg-gold-hover disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {actionLoading
                      ? t("trade.action.processing")
                      : t("trade.action.depositFunds")}
                  </button>
                )}

                {role === "buyer" && status === "FUNDED" && (
                  <button
                    onClick={handleConfirmDelivery}
                    disabled={actionLoading}
                    data-testid="action-confirm-delivery"
                    className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-text-inverse transition-colors hover:bg-gold-hover disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {actionLoading
                      ? t("trade.action.processing")
                      : t("trade.action.confirmDelivery")}
                  </button>
                )}

                {role === "seller" && (status === "FUNDED" || status === "CONFIRMED") && (
                  <button
                    onClick={handleReleaseFunds}
                    disabled={actionLoading}
                    data-testid="action-release-funds"
                    className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-text-inverse transition-colors hover:bg-gold-hover disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {actionLoading
                      ? t("trade.action.processing")
                      : t("trade.action.releaseFunds")}
                  </button>
                )}

                {(role === "buyer" || role === "seller") && status === "FUNDED" && (
                  <button
                    onClick={handleInitiateDispute}
                    disabled={actionLoading}
                    data-testid="action-dispute"
                    className="rounded-lg border border-red-500/50 px-4 py-2 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/10 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {t("trade.action.initiateDispute")}
                  </button>
                )}

                {role === "mediator" && status === "DISPUTED" && (
                  <p className="text-sm text-text-secondary">
                    {t("trade.detail.mediatorHint")}{" "}
                    <Link href="/mediator/disputes" className="underline text-gold hover:text-gold-hover">
                      {t("trade.detail.mediatorPanel")}
                    </Link>
                    .
                  </p>
                )}

                {role === "observer" && (
                  <p className="text-sm text-text-muted">
                    {t("trade.detail.observerHint")}
                  </p>
                )}

                {(status === "SETTLED" || status === "CANCELLED") && (
                  <p className="text-sm text-text-muted">
                    {t("trade.detail.settledHint", { status: statusLabel })}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Not found */}
      {!loading && !error && !trade && (
        <div className="rounded-lg border border-border-default bg-bg-card dark:bg-surface-1 p-8 text-center">
          <p className="text-text-muted">{t("trade.detail.notFound")}</p>
        </div>
      )}
    </div>
  );
}
