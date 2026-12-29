import type { AgentTab } from "./agent-views.js";

const MIN_COLUMNS = 40;
const LABEL_CHARS = 2;
const CELLS = LABEL_CHARS + 2;

export const AGENT_RAIL_WIDTH = CELLS + 1;

export interface AgentRailRow {
  readonly tab: AgentTab | undefined;
  readonly text: string;
  readonly divider: boolean;
  readonly closeFrom?: number | undefined;
}

export interface AgentRailAction {
  readonly kind: "activate" | "close";
  readonly id: string;
}

export function agentRailWidth(tabs: readonly AgentTab[], columns: number): number {
  return tabs.length > 1 && columns >= MIN_COLUMNS ? AGENT_RAIL_WIDTH : 0;
}

const cell = (text: string): string => ` ${text.padEnd(LABEL_CHARS)} `;

function labelParts(label: string): readonly string[] {
  const parts: string[] = [];
  for (let start = 0; start < label.length; start += LABEL_CHARS) parts.push(label.slice(start, start + LABEL_CHARS));
  return parts;
}

function fullRows(tabs: readonly AgentTab[], close: string, rule: string): AgentRailRow[] {
  return tabs.flatMap((tab) => [
    ...labelParts(tab.label).map((part) => ({ tab, text: cell(part), divider: false })),
    ...(tab.closable ? [{ tab, text: cell(close), divider: false, closeFrom: 0 }] : []),
    { tab: undefined, text: rule.repeat(CELLS), divider: true },
  ]);
}

function compactRows(tabs: readonly AgentTab[], height: number, close: string): AgentRailRow[] {
  const [main, ...rest] = tabs;
  if (!main || height < 1) return [];
  const room = height - 1;
  const active = Math.max(0, rest.findIndex((tab) => tab.active));
  const start = Math.max(0, Math.min(active - Math.floor(room / 2), rest.length - room));
  return [
    { tab: main, text: main.label.padEnd(CELLS).slice(0, CELLS), divider: false },
    ...rest.slice(start, start + room).map((tab) => ({
      tab, text: `${tab.shortLabel.padEnd(CELLS - 1).slice(0, CELLS - 1)}${close}`, divider: false, closeFrom: CELLS - 1,
    })),
  ];
}

export function agentRailRows(tabs: readonly AgentTab[], height: number, unicode: boolean): readonly AgentRailRow[] {
  const close = unicode ? "✕" : "x";
  const full = fullRows(tabs, close, unicode ? "─" : "-");
  const rows = full.length <= height + 1 ? full.slice(0, height) : compactRows(tabs, height, close);
  const blank: AgentRailRow = { tab: undefined, text: " ".repeat(CELLS), divider: false };
  return [...rows, ...Array.from({ length: Math.max(0, height - rows.length) }, () => blank)];
}

export function agentRailAction(rows: readonly AgentRailRow[], row: number, column: number): AgentRailAction | undefined {
  const target = rows[row];
  if (!target?.tab || column < 0 || column >= AGENT_RAIL_WIDTH) return undefined;
  const closes = target.closeFrom !== undefined && column > target.closeFrom;
  return { kind: closes ? "close" : "activate", id: target.tab.id };
}

export function agentRailEdge(row: AgentRailRow, unicode: boolean): string {
  if (!unicode) return row.divider ? "+" : "|";
  return row.divider ? "├" : "│";
}
