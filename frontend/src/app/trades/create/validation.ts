import { z } from "zod";
import { StrKey } from "@stellar/stellar-sdk";
import { t, type MessageKey } from "@/lib/i18n";

export const step1Schema = z.object({
  commodity: z.string().min(1, "trade.create.validation.commodity"),
  quantity: z.string().refine(
    (val) => {
      const n = parseFloat(val);
      return !isNaN(n) && n > 0;
    },
    { message: "trade.create.validation.quantity" }
  ),
  unit: z.string().min(1, "trade.create.validation.unit"),
  pricePerUnit: z.string().refine(
    (val) => {
      const n = parseFloat(val);
      return !isNaN(n) && n > 0;
    },
    { message: "trade.create.validation.price" }
  ),
  currency: z.string().min(1),
  sellerAddress: z.string().refine(
    (val) => val !== "" && StrKey.isValidEd25519PublicKey(val.trim()),
    { message: "trade.create.validation.sellerAddress" }
  ),
  buyerAddress: z.string().refine(
    (val) => val !== "" && StrKey.isValidEd25519PublicKey(val.trim()),
    { message: "trade.create.validation.buyerAddress" }
  ),
}).refine(
  (data) => data.sellerAddress.trim() !== data.buyerAddress.trim(),
  {
    message: "trade.create.validation.addressesDifferent",
    path: ["buyerAddress"],
  }
);

export const step2Schema = z.object({
  buyerRatio: z.number().min(0).max(100),
  sellerRatio: z.number().min(0).max(100),
  deliveryDays: z.string().refine(
    (val) => {
      const n = parseInt(val);
      return !isNaN(n) && n >= 1 && n <= 90;
    },
    { message: "trade.create.validation.deliveryDays" }
  ),
});

export const step3Schema = z.object({
  commodity: z.string().min(1),
  quantity: z.string().min(1),
  unit: z.string().min(1),
  pricePerUnit: z.string().min(1),
  currency: z.string().min(1),
  sellerAddress: z.string().min(1),
  buyerAddress: z.string().min(1),
  buyerRatio: z.number(),
  sellerRatio: z.number(),
  deliveryDays: z.string().min(1),
});

export type Step1Data = z.infer<typeof step1Schema>;
export type Step2Data = z.infer<typeof step2Schema>;
export type Step3Data = z.infer<typeof step3Schema>;

/** Schema messages hold catalog keys; resolve them for display. */
function messageFor(message: string | undefined): string {
  return message ? t(message as MessageKey) : "";
}

export function validateStep1(data: Record<string, unknown>): Record<string, string> {
  const result = step1Schema.safeParse(data);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const path = issue.path.join(".");
    if (!errors[path]) errors[path] = messageFor(issue.message);
  }
  return errors;
}

export function validateStep2(data: { buyerRatio: number; sellerRatio: number; deliveryDays: string }): Record<string, string> {
  const errors: Record<string, string> = {};
  if (data.buyerRatio + data.sellerRatio !== 100) {
    errors.sum = t("trade.create.validation.lossSum");
  }
  const result = step2Schema.safeParse(data);
  if (!result.success) {
    for (const issue of result.error.issues) {
      const path = issue.path.join(".");
      if (!errors[path]) errors[path] = messageFor(issue.message);
    }
  }
  return errors;
}
