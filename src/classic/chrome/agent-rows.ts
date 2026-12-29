import { AGENT_INFO_LABEL_WIDTH, agentInfoRows, agentInfoTitle } from "../../ui-core/agents/agent-info.js";
import { agentRailEdge, type AgentRailRow } from "../../ui-core/agents/agent-rail.js";
import { AGENT_TONE_TOKEN } from "../../ui-core/agents/agent-tone.js";
import { subagentTone } from "../../ui-core/agents/agent-views.js";
import type { SubagentRun } from "../../agent/subagents/types.js";
import { clipToWidth } from "../render/ansi-text.js";
import type { InkTheme } from "../render/ink-theme.js";

export function agentRailLines(ink: InkTheme, rows: readonly AgentRailRow[]): readonly string[] {
  return rows.map((row) => {
    const edge = ink.fg("hint", agentRailEdge(row, ink.unicode));
    if (!row.tab) return edge + ink.fg("hint", row.text);
    const fg = AGENT_TONE_TOKEN[row.tab.tone];
    return edge + (row.tab.active ? ink.style(row.text, { fg, bg: "chip", bold: true }) : ink.fg(fg, row.text));
  });
}

export interface AgentInfoInput {
  readonly ink: InkTheme;
  readonly run: SubagentRun;
  readonly expanded: boolean;
  readonly columns: number;
  readonly now: number;
}

export function agentInfoLines({ ink, run, expanded, columns, now }: AgentInfoInput): readonly string[] {
  const width = Math.max(1, Math.floor(columns));
  const clip = (line: string): string => clipToWidth(line, width, ink.glyphs.ellipsis);
  const [collapsedMark, expandedMark] = ink.unicode ? ["▸", "▾"] : [">", "v"];
  const title = clip(ink.style(`${expanded ? expandedMark : collapsedMark} ${agentInfoTitle(run)}`, { fg: AGENT_TONE_TOKEN[subagentTone(run)], bold: true }));
  if (!expanded) return [title];
  return [title, ...agentInfoRows(run, now).map(({ label, value }) =>
    clip(`  ${ink.fg("cyan", label.padEnd(AGENT_INFO_LABEL_WIDTH))}${ink.fg("muted", value)}`))];
}
