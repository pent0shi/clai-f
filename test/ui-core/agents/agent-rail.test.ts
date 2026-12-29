import { describe, expect, it } from "vitest";
import { AGENT_RAIL_WIDTH, agentRailAction, agentRailRows, agentRailWidth } from "../../../src/ui-core/agents/agent-rail.js";
import type { AgentTab } from "../../../src/ui-core/agents/agent-views.js";
import { closeRow, labelRow, rotatedLabel } from "./rail-rows.js";

const RULE = "─────";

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

  it("boxes rotated labels with a close control on every agent but main", () => {
    expect(labels([main, sub(1)], 16)).toEqual([RULE, ...rotatedLabel("main"), RULE, ...rotatedLabel("sub-1"), "✕", RULE, ""]);
    for (const row of agentRailRows([main, sub(12)], 20, true)) expect(row.left + row.text + row.right).toHaveLength(AGENT_RAIL_WIDTH);
  });

  it("stacks letters where the terminal has no rotated glyphs", () => {
    expect(labels([main, sub(1)], 13, false)).toEqual(["-----", ..."main", "-----", ..."sub-1", "x", "-----"]);
  });

  it("shortens subagent labels to their number before giving up the boxes", () => {
    const tabs = [main, sub(1), sub(2), sub(3)];
    expect(labels(tabs, 16)).toEqual([RULE, ...rotatedLabel("main"), RULE, ...["1", "2", "3"].flatMap((label) => [...rotatedLabel(label), "✕", RULE])]);
  });

  it("activates from the label, closes from the control and ignores the gaps", () => {
    const rows = agentRailRows([main, sub(1)], 16, true);
    const text = rows.map((row) => row.text);
    expect(agentRailAction(rows, labelRow(text, "main"), 2)).toEqual({ kind: "activate", id: "main" });
    expect(agentRailAction(rows, labelRow(text, "sub-1"), 2)).toEqual({ kind: "activate", id: "child-1" });
    expect(agentRailAction(rows, closeRow(text, "sub-1"), 2)).toEqual({ kind: "close", id: "child-1" });
    expect(agentRailAction(rows, 0, 2)).toBeUndefined();
    expect(agentRailAction(rows, 15, 2)).toBeUndefined();
    expect(agentRailAction(rows, labelRow(text, "sub-1"), AGENT_RAIL_WIDTH)).toBeUndefined();
    expect(agentRailAction(rows, -1, 2)).toBeUndefined();
  });

  it("falls back to one row per agent and keeps the active one in view", () => {
    const tabs = [main, ...Array.from({ length: 9 }, (_, index) => sub(index + 1, index === 8))];
    const rows = agentRailRows(tabs, 5, true);
    expect(rows).toHaveLength(5);
    expect(rows.map((row) => row.tab?.id)).toEqual(["main", "child-6", "child-7", "child-8", "child-9"]);
    expect(rows[4]!.text).toBe("9   ✕");
    expect(agentRailAction(rows, 4, 1)).toEqual({ kind: "activate", id: "child-9" });
    expect(agentRailAction(rows, 4, AGENT_RAIL_WIDTH - 1)).toEqual({ kind: "close", id: "child-9" });
    expect(agentRailRows(tabs, 0, true)).toEqual([]);
  });
});
