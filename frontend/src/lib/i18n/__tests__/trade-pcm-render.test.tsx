import React, { type ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { TradeDetailPanel } from "@/components/trade/TradeDetailPanel";
import type { TradeDetail } from "@/types/trade";

jest.mock("next/link", () => {
  function MockNextLink({
    children,
    href,
  }: {
    children: ReactNode;
    href: string;
  }) {
    return <a href={href}>{children}</a>;
  }

  MockNextLink.displayName = "MockNextLink";
  return MockNextLink;
});

jest.mock("@/lib/api", () => ({
  api: {
    trades: {
      getNotes: jest.fn().mockResolvedValue({ notes: [] }),
      addNote: jest.fn(),
    },
  },
  ApiError: class ApiError extends Error {},
}));

const fixtureTrade: TradeDetail = {
  id: "TRD-916",
  commodity: "Soybeans",
  quantity: "20 Tons",
  category: "Grains",
  status: "IN TRANSIT",
  initiatedAt: "Apr 20, 2026",
  buyer: {
    name: "Acme Buyer",
    walletAddress: "GBCBUYER000000000000000000000000000000000000000000000001",
    trustScore: 88,
  },
  seller: {
    name: "Delta Seller",
    walletAddress: "GBCSELLER00000000000000000000000000000000000000000000001",
    trustScore: 94,
  },
  vaultAmountLocked: 25000,
  assetValue: 24000,
  platformFeePercent: 2,
  platformFee: 480,
  networkGasEst: "0.013",
  contractId: "AMN-CTR-11",
  incoterms: "FOB",
  originPort: "Lagos",
  destinationPort: "Tema",
  eta: "May 1, 2026",
  etaLabel: "7 days",
  carrier: "Swift Logistics",
  timeline: [
    {
      id: "1",
      type: "escrow_funded",
      title: "Escrow funded",
      status: "completed",
      timestamp: "09:00",
    },
  ],
  transactionTimeline: [
    { id: "tx1", title: "Escrow Created", actor: "system", timestamp: "08:00" },
  ],
  currentTransactionIndex: 0,
  lossRatios: [{ label: "Delay risk", value: 30 }],
};

describe("trade detail in Pidgin", () => {
  beforeEach(() => {
    localStorage.setItem("innov8:locale", "pcm");
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("renders lifecycle chrome from the pcm catalog", async () => {
    render(<TradeDetailPanel trade={fixtureTrade} token={null} />);

    await waitFor(() => {
      expect(screen.getByText("Money Summary")).toBeInTheDocument();
    });

    expect(screen.getByText("E dey road")).toBeInTheDocument();
    expect(screen.getAllByText("Money wey lock for Vault").length).toBeGreaterThan(0);
    expect(screen.getByText("Trade Lifecycle")).toBeInTheDocument();
  });
});
