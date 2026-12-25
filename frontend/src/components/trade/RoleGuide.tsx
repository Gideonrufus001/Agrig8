"use client";

import React from "react";
import { useLocale } from "@/hooks/useLocale";

export function RoleGuide() {
  const { t } = useLocale();

  const roles = [
    {
      key: "buyer",
      name: t("trade.role.buyer"),
      summary: t("trade.roles.buyerSummary"),
    },
    {
      key: "seller",
      name: t("trade.role.seller"),
      summary: t("trade.roles.sellerSummary"),
    },
    {
      key: "driver",
      name: t("trade.role.driver"),
      summary: t("trade.roles.driverSummary"),
    },
    {
      key: "mediator",
      name: t("trade.role.mediator"),
      summary: t("trade.roles.mediatorSummary"),
    },
  ];

  return (
    <section aria-labelledby="role-guide-heading" className="mb-6 rounded-lg border border-border-default p-4">
      <h2 id="role-guide-heading" className="text-base font-semibold mb-3">
        {t("trade.roles.heading")}
      </h2>
      <dl className="grid gap-3 sm:grid-cols-2">
        {roles.map((role) => (
          <div key={role.key}>
            <dt className="text-sm font-medium">{role.name}</dt>
            <dd className="text-sm text-text-secondary">{role.summary}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
