import type { Theme } from "../rendering/theme.js";
import type { AgentTone } from "./agent-views.js";

export const AGENT_TONE_TOKEN = {
  idle: "strongForeground",
  active: "activity",
  done: "success",
  failed: "diffDel",
} as const satisfies Readonly<Record<AgentTone, keyof Theme>>;
