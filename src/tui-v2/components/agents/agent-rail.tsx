/** @jsxImportSource @opentui/react */

import { memo, useMemo, useRef, useState, type ReactNode } from "react";
import { TextAttributes, type BoxRenderable, type MouseEvent } from "@opentui/core";
import { AGENT_RAIL_WIDTH, agentRailAction, agentRailRows } from "../../../ui-core/agents/agent-rail.js";
import { AGENT_TONE_TOKEN } from "../../../ui-core/agents/agent-tone.js";
import type { AgentTab, AgentViews } from "../../../ui-core/agents/agent-views.js";
import { colorHex, type Theme } from "../../../ui-core/rendering/theme.js";
import { countRender } from "../../perf/render-counters.js";
import { bgColor } from "../../rendering/terminal-color.js";

export interface AgentRailProps {
  readonly agents: AgentViews;
  readonly tabs: readonly AgentTab[];
  readonly theme: Theme;
  readonly unicode: boolean;
}

export const AgentRail = memo(function AgentRail(props: AgentRailProps): ReactNode {
  countRender("AgentRail");
  const { agents, tabs, theme, unicode } = props;
  const box = useRef<BoxRenderable>(null);
  const [height, setHeight] = useState(0);
  const rows = useMemo(() => agentRailRows(tabs, height, unicode), [tabs, height, unicode]);

  function press(event: MouseEvent): void {
    const rail = box.current;
    if (event.button !== 0 || !rail) return;
    const action = agentRailAction(rows, event.y - rail.y, event.x - rail.x);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    if (action.kind === "close") agents.close(action.id);
    else agents.activate(action.id);
  }

  return (
    <box
      id="agent-rail"
      ref={box}
      onSizeChange={() => setHeight(box.current?.height ?? 0)}
      onMouseDown={press}
      style={{ width: AGENT_RAIL_WIDTH, height: "100%", flexShrink: 0, position: "relative", overflow: "hidden", backgroundColor: bgColor(theme.background) }}
    >
      <text selectable={false} wrapMode="none" style={{ position: "absolute", top: 0, left: 0, width: AGENT_RAIL_WIDTH, height }}>
        {rows.map((row, index) => {
          const { tab } = row;
          const attributes = tab?.active ? TextAttributes.BOLD : TextAttributes.NONE;
          return (
            <span key={index}>
              <span style={{ fg: theme.hint }}>{row.left}</span>
              <span style={{ fg: tab ? colorHex(theme[AGENT_TONE_TOKEN[tab.tone]]) : theme.hint, attributes, ...(tab?.active ? { bg: theme.chip } : {}) }}>
                {row.text}
              </span>
              <span style={{ fg: theme.hint }}>{row.right}</span>
              {index < rows.length - 1 ? "\n" : ""}
            </span>
          );
        })}
      </text>
    </box>
  );
});
