import { ROTATED_TEXT_WIDTH, rotateText } from "../rendering/rotated-text.js";
import type { AgentTab } from "./agent-views.js";

const MIN_COLUMNS = 40;
const CELLS = ROTATED_TEXT_WIDTH + 2;

export const AGENT_RAIL_WIDTH = CELLS + 2;

export interface AgentRailRow {
  readonly tab: AgentTab | undefined;
  readonly left: string;
  readonly text: string;
  readonly right: string;
  readonly closeFrom?: number | undefined;
}

export interface AgentRailAction {
  readonly kind: "activate" | "close";
  readonly id: string;
}

interface RailFrame {
  readonly side: string;
  readonly rule: string;
  readonly top: readonly [string, string];
  readonly middle: readonly [string, string];
  readonly bottom: readonly [string, string];
  readonly close: string;
}

const UNICODE_FRAME: RailFrame = { side: "│", rule: "─", top: ["┌", "┐"], middle: ["├", "┤"], bottom: ["├", "┘"], close: "✕" };
const ASCII_FRAME: RailFrame = { side: "|", rule: "-", top: ["+", "+"], middle: ["+", "+"], bottom: ["+", "+"], close: "x" };

export function agentRailWidth(tabs: readonly AgentTab[], columns: number): number {
  return tabs.length > 1 && columns >= MIN_COLUMNS ? AGENT_RAIL_WIDTH : 0;
}

function centered(text: string): string {
  return text.padStart(Math.floor((CELLS + text.length) / 2)).padEnd(CELLS);
}

function boxedRows(tabs: readonly AgentTab[], labelKey: "label" | "shortLabel", unicode: boolean, frame: RailFrame): AgentRailRow[] {
  const rule = ([left, right]: readonly [string, string]): AgentRailRow =>
    ({ tab: undefined, left, text: frame.rule.repeat(CELLS), right });
  const cell = (tab: AgentTab, text: string): AgentRailRow =>
    ({ tab, left: frame.side, text: centered(text), right: frame.side });
  return [
    rule(frame.top),
    ...tabs.flatMap((tab, index) => [
      ...((unicode ? rotateText(tab[labelKey]) : undefined) ?? [...tab[labelKey]]).map((text) => cell(tab, text)),
      ...(tab.closable ? [{ ...cell(tab, frame.close), closeFrom: 0 }] : []),
      rule(index === tabs.length - 1 ? frame.bottom : frame.middle),
    ]),
  ];
}

function compactRows(tabs: readonly AgentTab[], height: number, frame: RailFrame): AgentRailRow[] {
  const [main, ...rest] = tabs;
  if (!main || height < 1) return [];
  const room = height - 1;
  const active = Math.max(0, rest.findIndex((tab) => tab.active));
  const start = Math.max(0, Math.min(active - Math.floor(room / 2), rest.length - room));
  const edges = { left: frame.side, right: frame.side };
  return [
    { ...edges, tab: main, text: main.label.padEnd(CELLS).slice(0, CELLS) },
    ...rest.slice(start, start + room).map((tab) => ({
      ...edges, tab, text: `${tab.shortLabel.padEnd(CELLS - 1).slice(0, CELLS - 1)}${frame.close}`, closeFrom: CELLS - 1,
    })),
  ];
}

export function agentRailRows(tabs: readonly AgentTab[], height: number, unicode: boolean): readonly AgentRailRow[] {
  const frame = unicode ? UNICODE_FRAME : ASCII_FRAME;
  const boxed = (["label", "shortLabel"] as const)
    .map((labelKey) => boxedRows(tabs, labelKey, unicode, frame))
    .find((candidate) => candidate.length <= height + 1);
  const rows = boxed?.slice(0, height) ?? compactRows(tabs, height, frame);
  const blank: AgentRailRow = { tab: undefined, left: frame.side, text: " ".repeat(CELLS), right: " " };
  return [...rows, ...Array.from({ length: Math.max(0, height - rows.length) }, () => blank)];
}

export function agentRailAction(rows: readonly AgentRailRow[], row: number, column: number): AgentRailAction | undefined {
  const target = rows[row];
  if (!target?.tab || column < 0 || column >= AGENT_RAIL_WIDTH) return undefined;
  const closes = target.closeFrom !== undefined && column > target.closeFrom;
  return { kind: closes ? "close" : "activate", id: target.tab.id };
}
