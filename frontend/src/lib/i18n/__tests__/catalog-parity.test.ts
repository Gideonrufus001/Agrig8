import fs from "fs";
import path from "path";
import en from "../messages/en";
import pcm from "../messages/pcm";

function flattenKeys(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    flattenKeys(child, prefix ? `${prefix}.${key}` : key),
  );
}

const EN_KEYS = flattenKeys(en).sort();
const PCM_KEYS = flattenKeys(pcm).sort();

describe("message catalog parity", () => {
  it("en and pcm expose identical key sets", () => {
    expect(PCM_KEYS).toEqual(EN_KEYS);
  });

  it("has every trade lifecycle status and action key in both catalogs", () => {
    const required = [
      "trade.status.inTransit",
      "trade.status.pending",
      "trade.status.settled",
      "trade.status.disputed",
      "trade.status.draft",
      "trade.action.raiseDispute",
      "trade.action.releaseFunds",
      "trade.action.confirmDelivery",
    ];
    for (const key of required) {
      expect(EN_KEYS).toContain(key);
      expect(PCM_KEYS).toContain(key);
    }
  });
});

// ── Hardcoded English literal scan ───────────────────────────────────────────

const TRADE_DIRS = [
  path.join(process.cwd(), "src/components/trade"),
  path.join(process.cwd(), "src/app/trades"),
];

// Technical tokens and pure symbols that are not English copy.
const ALLOWLIST = new Set([
  "cNGN",
  "NGN",
  "USDC",
  "XLM",
  "ETH",
  "IPFS",
  "G...",
  "—",
  "…",
  "...",
  "%",
  "/",
]);

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__" || entry.name === "node_modules") continue;
      out.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

/** Remove JSX expression containers `{ ... }`, including nested braces. */
function stripExpressions(source: string): string {
  let out = "";
  let depth = 0;
  for (const char of source) {
    if (char === "{") {
      depth += 1;
      continue;
    }
    if (char === "}") {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0) out += char;
  }
  return out;
}

interface Finding {
  file: string;
  literal: string;
}

function scanFile(file: string): Finding[] {
  const source = stripExpressions(stripComments(fs.readFileSync(file, "utf8")));
  const findings: Finding[] = [];
  const rel = path.relative(process.cwd(), file);

  // Static JSX text nodes.
  for (const match of source.matchAll(/>([^<>]+)</g)) {
    const literal = match[1].replace(/\s+/g, " ").trim();
    if (!/[A-Za-z]/.test(literal)) continue;
    // Code fragments that survived brace stripping are not user copy.
    if (/[=;()\[\]"`]/.test(literal)) continue;
    if (ALLOWLIST.has(literal)) continue;
    findings.push({ file: rel, literal });
  }

  // Static user-facing attributes.
  for (const match of source.matchAll(
    /(?:placeholder|title|aria-label|alt)\s*=\s*"([^"]*)"/g,
  )) {
    const literal = match[1].trim();
    if (!/[A-Za-z]/.test(literal)) continue;
    if (/[=;()\[\]"`]/.test(literal)) continue;
    if (ALLOWLIST.has(literal)) continue;
    findings.push({ file: rel, literal });
  }

  return findings;
}

describe("no hardcoded user-facing English in trade screens", () => {
  it("finds only catalog-driven copy", () => {
    const findings = TRADE_DIRS.flatMap((dir) => collectSourceFiles(dir)).flatMap(
      scanFile,
    );

    expect(findings).toEqual([]);
  });
});
