"use client";
import { useState } from "react";
import { StrKey } from "@stellar/stellar-sdk";
import { formatNaira, formatNumber } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/hooks/useLocale";
import { useTrade } from "../TradeContext";
import { validateStep1 } from "../validation";
import { loadTemplates, type TradeTemplate } from "@/lib/tradeTemplates";

const COMMODITIES: { value: string; labelKey: MessageKey }[] = [
  { value: "Maize", labelKey: "trade.create.commodities.maize" },
  { value: "Rice", labelKey: "trade.create.commodities.rice" },
  { value: "Sorghum", labelKey: "trade.create.commodities.sorghum" },
  { value: "Millet", labelKey: "trade.create.commodities.millet" },
  { value: "Cassava", labelKey: "trade.create.commodities.cassava" },
  { value: "Yam", labelKey: "trade.create.commodities.yam" },
  { value: "Groundnut", labelKey: "trade.create.commodities.groundnut" },
  { value: "Soybean", labelKey: "trade.create.commodities.soybean" },
];

const UNITS: { value: string; labelKey: MessageKey }[] = [
  { value: "kg", labelKey: "trade.create.units.kg" },
  { value: "tonnes", labelKey: "trade.create.units.tonnes" },
  { value: "bags (50kg)", labelKey: "trade.create.units.bags50" },
  { value: "bags (100kg)", labelKey: "trade.create.units.bags100" },
];

function TemplatePicker() {
  const { t } = useLocale();
  const { loadTemplate } = useTrade();
  const [templates] = useState<TradeTemplate[]>(() => loadTemplates());
  const [selected, setSelected] = useState("");

  if (templates.length === 0) return null;

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    if (!id) return;
    const template = templates.find((t) => t.id === id);
    if (template) {
      loadTemplate(template.data);
    }
    setSelected("");
  };

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="template-picker" className="text-sm text-text-secondary">
        {t("trade.create.template.start")}
      </label>
      <select
        id="template-picker"
        data-testid="template-picker"
        value={selected}
        onChange={handleChange}
        className="bg-bg-input border border-border-default rounded-md px-4 py-3 text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
      >
        <option value="">{t("trade.create.template.placeholder")}</option>
        {templates.map((template) => (
          <option key={template.id} value={template.id}>
            {template.name}
          </option>
        ))}
      </select>
      <p className="text-xs text-text-muted mt-0.5">
        {t("trade.create.template.helper")}
      </p>
    </div>
  );
}

export default function Step1Details() {
  const { t } = useLocale();
  const { data, update, setStep } = useTrade();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const qty = parseFloat(data.quantity);
  const price = parseFloat(data.pricePerUnit);
  const totalValue = !isNaN(qty) && !isNaN(price) ? qty * price : NaN;

  const totalDisplay = isNaN(totalValue)
    ? "—"
    : data.currency === "NGN"
      ? formatNaira(totalValue)
      : `${formatNumber(totalValue, { maximumFractionDigits: 2 })} USDC`;

  const isQtyValid = data.quantity !== "" && !isNaN(qty) && qty > 0;
  const isPriceValid = data.pricePerUnit !== "" && !isNaN(price) && price > 0;
  const isAddressValid =
    data.sellerAddress !== "" &&
    StrKey.isValidEd25519PublicKey(data.sellerAddress.trim());

  const valid =
    data.commodity !== "" && isQtyValid && isPriceValid && isAddressValid;

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const errs = validateStep1(data as unknown as Record<string, unknown>);
    setErrors((prev) => ({
      ...prev,
      [field]: errs[field] || "",
    }));
  };

  const handleContinue = () => {
    const allTouched: Record<string, boolean> = {};
    for (const key of ["commodity", "quantity", "unit", "pricePerUnit", "currency", "sellerAddress"]) {
      allTouched[key] = true;
    }
    setTouched(allTouched);
    const errs = validateStep1(data as unknown as Record<string, unknown>);
    setErrors(errs);
    if (Object.keys(errs).length === 0) {
      setStep(2);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <TemplatePicker />

      <div className="flex flex-col gap-1">
        <label htmlFor="commodity" className="text-sm text-text-secondary">
          {t("trade.create.step1.commodity")}
        </label>
        <select
          id="commodity"
          value={data.commodity}
          aria-invalid={Boolean(errors.commodity && touched.commodity)}
          aria-describedby={errors.commodity && touched.commodity ? "commodity-error" : undefined}
          onChange={(e) => { update({ commodity: e.target.value }); setErrors((prev) => ({ ...prev, commodity: "" })); }}
          onBlur={() => handleBlur("commodity")}
          className="bg-bg-input border border-border-default rounded-md px-4 py-3 text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
        >
          <option value="">{t("trade.create.step1.selectCommodity")}</option>
          {COMMODITIES.map((commodity) => (
            <option key={commodity.value} value={commodity.value}>
              {t(commodity.labelKey)}
            </option>
          ))}
        </select>
        {errors.commodity && touched.commodity && (
          <p id="commodity-error" role="alert" aria-live="polite" className="text-status-danger text-xs mt-1">
            <span className="mr-1" aria-hidden="true">⚠</span>{errors.commodity}
          </p>
        )}
      </div>

      <div className="flex gap-4">
        <div className="flex flex-col gap-1 flex-1">
          <label htmlFor="quantity" className="text-sm text-text-secondary">
            {t("trade.create.step1.quantity")}
          </label>
          <input
            id="quantity"
            type="number"
            min="0"
            placeholder={t("trade.create.step1.quantityPlaceholder")}
            value={data.quantity}
            aria-invalid={Boolean(errors.quantity && touched.quantity)}
            aria-describedby={errors.quantity && touched.quantity ? "quantity-error" : undefined}
            onChange={(e) => { update({ quantity: e.target.value }); setErrors((prev) => ({ ...prev, quantity: "" })); }}
            onBlur={() => handleBlur("quantity")}
            className="bg-bg-input border border-border-default rounded-md px-4 py-3 text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
          />
          {errors.quantity && touched.quantity && (
            <p id="quantity-error" role="alert" aria-live="polite" className="text-status-danger text-xs mt-1">
              <span className="mr-1" aria-hidden="true">⚠</span>{errors.quantity}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1 w-36">
          <label htmlFor="unit" className="text-sm text-text-secondary">
            {t("trade.create.step1.unit")}
          </label>
          <select
            id="unit"
            value={data.unit}
            onChange={(e) => update({ unit: e.target.value })}
            className="bg-bg-input border border-border-default rounded-md px-4 py-3 text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
          >
            {UNITS.map((unit) => (
              <option key={unit.value} value={unit.value}>
                {t(unit.labelKey)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex gap-4">
        <div className="flex flex-col gap-1 flex-1">
          <label htmlFor="price-per-unit" className="text-sm text-text-secondary">
            {t("trade.create.step1.pricePerUnit", {
              currency: data.currency || "NGN",
            })}
          </label>
          <input
            id="price-per-unit"
            type="number"
            min="0"
            placeholder={t("trade.create.step1.pricePlaceholder")}
            value={data.pricePerUnit}
            aria-invalid={Boolean(errors.pricePerUnit && touched.pricePerUnit)}
            aria-describedby={errors.pricePerUnit && touched.pricePerUnit ? "price-per-unit-error" : undefined}
            onChange={(e) => { update({ pricePerUnit: e.target.value }); setErrors((prev) => ({ ...prev, pricePerUnit: "" })); }}
            onBlur={() => handleBlur("pricePerUnit")}
            className="bg-bg-input border border-border-default rounded-md px-4 py-3 text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
          />
          {errors.pricePerUnit && touched.pricePerUnit && (
            <p id="price-per-unit-error" role="alert" aria-live="polite" className="text-status-danger text-xs mt-1">
              <span className="mr-1" aria-hidden="true">⚠</span>{errors.pricePerUnit}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1 w-28">
          <label htmlFor="currency" className="text-sm text-text-secondary">
            {t("trade.create.step1.currency")}
          </label>
          <select
            id="currency"
            value={data.currency}
            onChange={(e) => update({ currency: e.target.value })}
            className="bg-bg-input border border-border-default rounded-md px-4 py-3 text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
          >
            <option value="NGN">NGN</option>
            <option value="cNGN">USDC</option>
          </select>
        </div>
      </div>

      {/* Total preview */}
      <div
        className="flex items-center justify-between rounded-lg bg-bg-elevated px-4 py-3 border border-border-default"
        role="status"
        aria-live="polite"
        aria-label={t("trade.create.step1.estimatedTotalAria")}
      >
        <span className="text-sm text-text-secondary">
          {t("trade.create.step1.estimatedTotal")}
        </span>
        <span className="text-gold font-semibold">{totalDisplay}</span>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="seller-address" className="text-sm text-text-secondary">
          {t("trade.create.step1.sellerAddress")}
        </label>
        <input
          id="seller-address"
          type="text"
          placeholder={t("trade.create.step1.addressPlaceholder")}
          value={data.sellerAddress}
          aria-invalid={Boolean(errors.sellerAddress && touched.sellerAddress)}
          aria-describedby={errors.sellerAddress && touched.sellerAddress ? "seller-address-error" : undefined}
          onChange={(e) => { update({ sellerAddress: e.target.value.trim() }); setErrors((prev) => ({ ...prev, sellerAddress: "" })); }}
          onBlur={() => handleBlur("sellerAddress")}
          className="bg-bg-input border border-border-default rounded-md px-4 py-3 text-text-primary font-mono text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
        />
        {errors.sellerAddress && touched.sellerAddress && (
          <p id="seller-address-error" role="alert" aria-live="polite" className="text-status-danger text-xs mt-1">
            <span className="mr-1" aria-hidden="true">⚠</span>{errors.sellerAddress}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="buyer-address" className="text-sm text-text-secondary">
          {t("trade.create.step1.buyerAddress")}
        </label>
        <input
          id="buyer-address"
          type="text"
          placeholder={t("trade.create.step1.addressPlaceholder")}
          value={data.buyerAddress}
          aria-invalid={Boolean(errors.buyerAddress && touched.buyerAddress)}
          aria-describedby={errors.buyerAddress && touched.buyerAddress ? "buyer-address-error" : undefined}
          onChange={(e) => { update({ buyerAddress: e.target.value.trim() }); setErrors((prev) => ({ ...prev, buyerAddress: "" })); }}
          onBlur={() => handleBlur("buyerAddress")}
          className="bg-bg-input border border-border-default rounded-md px-4 py-3 text-text-primary font-mono text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
        />
        {errors.buyerAddress && touched.buyerAddress && (
          <p id="buyer-address-error" role="alert" aria-live="polite" className="text-status-danger text-xs mt-1">
            <span className="mr-1" aria-hidden="true">⚠</span>{errors.buyerAddress}
          </p>
        )}
      </div>

      <button
        disabled={!valid}
        onClick={handleContinue}
        className="mt-2 h-12 rounded-full bg-gradient-gold-cta text-text-inverse font-semibold transition-opacity disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
      >
        {t("trade.action.continueToNegotiation")}
      </button>
    </div>
  );
}
