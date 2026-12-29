import type { OutputSpool } from "../../app/events/event-buffer.js";
import { asSessionId } from "../../app/events/app-event.js";
import type { SessionController, SessionState } from "../../app/controllers/session-controller.js";
import { IDLE_RESPONDER_STATE } from "../../app/controllers/session-responder.js";
import { isLiveSubagentRun } from "../../agent/subagents/attention.js";
import { subagentContextLimit } from "../../agent/subagents/context-limit.js";
import { subagentReasoning } from "../../agent/subagents/reasoning.js";
import { subagentSessionId, type SubagentMessage, type SubagentRun } from "../../agent/subagents/types.js";
import { formatContextChip } from "../../llm/token-usage.js";

export function subagentRoute(run: SubagentRun): Pick<SubagentRun, "provider" | "model"> {
  return { provider: run.activeProvider ?? run.provider, model: run.activeModel ?? run.model };
}

function subagentState(base: SessionState, run: SubagentRun, queued: readonly string[]): SessionState {
  const { provider, model } = subagentRoute(run);
  const contextUsage = {
    contextTokens: run.contextTokens ?? 0,
    contextLimit: subagentContextLimit(provider, model, run.contextLimitTokens),
    lastCompletionTokens: 0, sessionPromptTokens: 0, sessionCompletionTokens: 0, exact: false,
  };
  return {
    ...base, provider, model, contextUsage, queued,
    sessionId: asSessionId(subagentSessionId(run)),
    title: run.title,
    running: isLiveSubagentRun(run),
    compacting: false,
    followUpMode: undefined,
    thinking: subagentReasoning(run.mode ?? "research")(provider, model),
    responder: IDLE_RESPONDER_STATE,
    subagents: { ...base.subagents, running: 0, settled: 0, total: 0, pendingDelivery: 0, implementing: 0, awaitingIntegration: 0 },
    contextSnapshot: undefined,
    contextLimit: undefined,
    contextChip: formatContextChip(contextUsage),
    generation: undefined,
    goal: undefined,
  };
}

export function createSubagentSession(base: SessionController, id: string, spool: OutputSpool): SessionController {
  const run = (): SubagentRun | undefined => base.subagents.get(id);
  const queue = new WeakMap<readonly SubagentMessage[], readonly string[]>();
  const queued = (inbox: readonly SubagentMessage[] = []): readonly string[] => {
    const texts = queue.get(inbox) ?? inbox.map((message) => message.text);
    queue.set(inbox, texts);
    return texts;
  };
  const attempt = (action: () => void): void => {
    try {
      action();
    } catch (error) {
      base.notice("warn", error instanceof Error ? error.message : String(error));
    }
  };
  const send = (text: string): void => attempt(() => base.messageSubagent(id, text));
  const withdraw = (index: number): string | undefined => {
    const message = run()?.inbox?.[index];
    return message && base.subagents.withdraw(id, message.id)?.text;
  };
  const overrides: Partial<Record<keyof SessionController, unknown>> = {
    spool,
    getState: () => {
      const current = run();
      return current ? subagentState(base.getState(), current, queued(current.inbox)) : base.getState();
    },
    submit: async (text: string) => send(text),
    enqueue: send,
    abort: () => attempt(() => base.stopSubagent(id)),
    takeQueued: withdraw,
    removeQueued: withdraw,
    sendQueuedNow: () => base.notice("info", "The agent reads waiting messages at its next step"),
    toggleFollowUpMode: () => false,
    setContextLimitTokens: (limit: number | undefined) => attempt(() => { base.subagents.setContextLimit(id, limit); }),
  };
  const sessionId = asSessionId(subagentSessionId({ parentSessionId: base.subagents.parentSessionId, id }));
  const methods = new Map<PropertyKey, unknown>();
  return new Proxy(base, {
    get(target, key) {
      if (key === "sessionId") return sessionId;
      if (Object.hasOwn(overrides, key)) return overrides[key as keyof SessionController];
      const value: unknown = Reflect.get(target, key, target);
      if (typeof value !== "function") return value;
      if (!methods.has(key)) methods.set(key, value.bind(target));
      return methods.get(key);
    },
  });
}
