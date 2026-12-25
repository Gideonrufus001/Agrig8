"use client";
import { useState } from "react";
import { useTrade } from "../TradeContext";
import { validateStep2 } from "../validation";
import { useLocale } from "@/hooks/useLocale";
import { formatNumber } from "@/lib/i18n";

export default function Step2Negotiation() {
  const { t } = useLocale();
  const { data, update, setStep } = useTrade();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const handleBuyerRatio = (val: number) => {
    const clamped = Math.min(100, Math.max(0, val));
    update({ buyerRatio: clamped, sellerRatio: 100 - clamped });
    setErrors((prev) => ({ ...prev, sum: "", buyerRatio: "", sellerRatio: "" }));
  };

  const totalValue =
    data.quantity && data.pricePerUnit
      ? parseFloat(data.quantity) * parseFloat(data.pricePerUnit)
      : 0;

  const buyerLoss = totalValue
    ? formatNumber((data.buyerRatio / 100) * totalValue, {
        maximumFractionDigits: 2,
      })
    : "—";
  const sellerLoss = totalValue
    ? formatNumber((data.sellerRatio / 100) * totalValue, {
        maximumFractionDigits: 2,
      })
    : "—";

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const errs = validateStep2({
      buyerRatio: data.buyerRatio,
      sellerRatio: data.sellerRatio,
      deliveryDays: data.deliveryDays,
    });
    setErrors((prev) => ({
      ...prev,
      [field]: errs[field] || "",
    }));
  };

  const handleReview = () => {
    const allTouched: Record<string, boolean> = {};
    for (const key of ["buyerRatio", "sellerRatio", "deliveryDays"]) {
      allTouched[key] = true;
    }
    setTouched(allTouched);
    const errs = validateStep2({
      buyerRatio: data.buyerRatio,
      sellerRatio: data.sellerRatio,
      deliveryDays: data.deliveryDays,
    });
    setErrors(errs);
    if (Object.keys(errs).length === 0) {
      setStep(3);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Loss ratio */}
      <fieldset className="flex flex-col gap-3 border-0 p-0">
        <legend className="text-sm font-semibold text-text-secondary mb-1">
          {t("trade.create.step2.lossRatio")}
        </legend>
        
        <div className="flex items-center justify-between mb-2">
          <span className="text-gold font-semibold text-sm">
            {data.buyerRatio}% / {data.sellerRatio}%
          </span>
        </div>

        <label htmlFor="buyerRatio" className="sr-only">
          {t("trade.create.step2.lossRatioAria", {
            buyer: data.buyerRatio,
            seller: data.sellerRatio,
          })}
        </label>
        <input
          id="buyerRatio"
          type="range"
          min={0}
          max={100}
          step={5}
          value={data.buyerRatio}
          aria-invalid={Boolean(errors.sum && touched.buyerRatio)}
          aria-describedby={errors.sum && touched.buyerRatio ? "loss-ratio-error" : undefined}
          aria-label={t("trade.create.step2.buyerLossRatioAria")}
          aria-valuenow={data.buyerRatio}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={t("trade.create.step2.lossRatioValueAria", {
            buyer: data.buyerRatio,
            seller: data.sellerRatio,
          })}
          onChange={(e) => handleBuyerRatio(parseInt(e.target.value))}
          className="w-full accent-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
        />

        <div className="grid grid-cols-2 gap-3">
          <div 
            className="rounded-lg bg-bg-elevated border border-border-default px-4 py-3"
            role="status"
            aria-label={t("trade.create.step2.buyerLossAria")}
            aria-live="polite"
          >
            <p className="text-xs text-text-muted mb-1">
              {t("trade.create.step2.buyerAbsorbs")}
            </p>
            <p className="text-text-primary font-semibold">{data.buyerRatio}%</p>
            {totalValue > 0 && (
              <p className="text-xs text-text-secondary mt-1">{data.currency} {buyerLoss}</p>
            )}
          </div>
          <div 
            className="rounded-lg bg-bg-elevated border border-border-default px-4 py-3"
            role="status"
            aria-label={t("trade.create.step2.sellerLossAria")}
            aria-live="polite"
          >
            <p className="text-xs text-text-muted mb-1">
              {t("trade.create.step2.sellerAbsorbs")}
            </p>
            <p className="text-text-primary font-semibold">{data.sellerRatio}%</p>
            {totalValue > 0 && (
              <p className="text-xs text-text-secondary mt-1">{data.currency} {sellerLoss}</p>
            )}
          </div>
        </div>
        {errors.sum && touched.buyerRatio && (
          <p role="alert" aria-live="polite" className="text-status-danger text-xs text-center">
            <span className="mr-1" aria-hidden="true">⚠</span>{errors.sum}
          </p>
        )}
      </fieldset>

      {/* Delivery window */}
      <div className="flex flex-col gap-1">
        <label htmlFor="deliveryDays" className="text-sm text-text-secondary">
          {t("trade.create.step2.deliveryWindow")}
        </label>
        <input
          id="deliveryDays"
          type="number"
          min="1"
          max="90"
          value={data.deliveryDays}
          aria-invalid={Boolean(errors.deliveryDays && touched.deliveryDays)}
          aria-describedby={errors.deliveryDays && touched.deliveryDays ? "delivery-days-error" : undefined}
          onChange={(e) => {
            const raw = parseInt(e.target.value);
            const clamped = isNaN(raw) ? 1 : Math.min(90, Math.max(1, raw));
            update({ deliveryDays: String(clamped) });
            setErrors((prev) => ({ ...prev, deliveryDays: "" }));
          }}
          onBlur={() => handleBlur("deliveryDays")}
          className="bg-bg-input border border-border-default rounded-md px-4 py-3 text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
        />
        {errors.deliveryDays && touched.deliveryDays && (
          <p id="delivery-days-error" role="alert" aria-live="polite" className="text-status-danger text-xs mt-1">
            <span className="mr-1" aria-hidden="true">⚠</span>{errors.deliveryDays}
          </p>
        )}
      </div>

      {/* Notes */}
      <div className="flex flex-col gap-1">
        <label htmlFor="tradeNotes" className="text-sm text-text-secondary">
          {t("trade.create.step2.notes")}
        </label>
        <textarea
          id="tradeNotes"
          rows={3}
          placeholder={t("trade.create.step2.notesPlaceholder")}
          value={data.notes}
          onChange={(e) => update({ notes: e.target.value })}
          className="bg-bg-input border border-border-default rounded-md px-4 py-3 text-text-primary text-sm resize-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
        />
      </div>

      {/* Info callout */}
      <div className="rounded-lg bg-emerald-muted border border-emerald/20 px-4 py-3 text-sm text-emerald" role="complementary">
        {t("trade.create.step2.info")}
      </div>

      <div className="flex gap-3">
        <button
          onClick={() => setStep(1)}
          className="flex-1 h-12 rounded-full border border-border-default text-text-secondary hover:border-border-hover transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
          aria-label={t("trade.create.step2.backAria")}
        >
          {t("common.back")}
        </button>
        <button
          onClick={handleReview}
          className="flex-1 h-12 rounded-full bg-gradient-gold-cta text-text-inverse font-semibold disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
          aria-label={t("trade.create.step2.reviewAria")}
        >
          {t("trade.action.reviewTrade")}
        </button>
      </div>
    </div>
  );
}
