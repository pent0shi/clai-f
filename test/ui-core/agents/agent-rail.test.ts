import { describe, expect, it } from "vitest";
import { AGENT_RAIL_WIDTH, agentRailAction, agentRailRows, agentRailWidth } from "../../../src/ui-core/agents/agent-rail.js";
import type { AgentTab } from "../../../src/ui-core/agents/agent-views.js";

const main: AgentTab = { id: "main", label: "main", shortLabel: "main", tone: "idle", active: false, closable: false };
const sub = (index: number, active = false): AgentTab =>
  ({ id: `child-${index}`, label: `sub-${index}`, shortLabel: String(index), tone: "active", active, closable: true });
const labels = (tabs: readonly AgentTab[], height: number, unicode = true): readonly string[] =>
  agentRailRows(tabs, height, unicode).map((row) => row.text.trim());

describe("agent rail", () => {
  it("appears only when there is another agent to show and room for it", () => {
    expect(agentRailWidth([main], 120)).toBe(0);
    expect(agentRailWidth([main, sub(1)], 120)).toBe(AGENT_RAIL_WIDTH);
    expect(agentRailWidth([main, sub(1)], 30)).toBe(0);
  });

  it("writes labels top to bottom with a close control on every agent but main", () => {
    expect(labels([main, sub(1)], 10)).toEqual(["ma", "in", "────", "su", "b-", "1", "✕", "────", "", ""]);
    expect(labels([main, sub(1)], 8, false)).toEqual(["ma", "in", "----", "su", "b-", "1", "x", "----"]);
    for (const row of agentRailRows([main, sub(12)], 12, true)) expect(row.text).toHaveLength(AGENT_RAIL_WIDTH - 1);
  });

  it("activates from the label, closes from the control and ignores the gaps", () => {
    const rows = agentRailRows([main, sub(1)], 10, true);
    expect(agentRailAction(rows, 0, 2)).toEqual({ kind: "activate", id: "main" });
    expect(agentRailAction(rows, 4, 2)).toEqual({ kind: "activate", id: "child-1" });
    expect(agentRailAction(rows, 6, 2)).toEqual({ kind: "close", id: "child-1" });
    expect(agentRailAction(rows, 2, 2)).toBeUndefined();
    expect(agentRailAction(rows, 9, 2)).toBeUndefined();
    expect(agentRailAction(rows, 4, AGENT_RAIL_WIDTH)).toBeUndefined();
    expect(agentRailAction(rows, -1, 2)).toBeUndefined();
  });

  it("falls back to one row per agent and keeps the active one in view", () => {
    const tabs = [main, ...Array.from({ length: 9 }, (_, index) => sub(index + 1, index === 8))];
    const rows = agentRailRows(tabs, 5, true);
    expect(rows).toHaveLength(5);
    expect(rows.map((row) => row.tab?.id)).toEqual(["main", "child-6", "child-7", "child-8", "child-9"]);
    expect(rows[4]!.text).toBe("9  ✕");
    expect(agentRailAction(rows, 4, 1)).toEqual({ kind: "activate", id: "child-9" });
    expect(agentRailAction(rows, 4, AGENT_RAIL_WIDTH - 1)).toEqual({ kind: "close", id: "child-9" });
    expect(agentRailRows(tabs, 0, true)).toEqual([]);
  });
});
