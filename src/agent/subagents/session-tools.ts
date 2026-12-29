import { createSessionPolicy, type SessionPolicy } from "../session-policy.js";
import { LoopGuard } from "../loop-guard.js";
import { handlePlanTool } from "../plan/handle-plan-tool.js";
import { TOOL_DEFINITIONS } from "../../tools/definitions.js";
import { def } from "../../tools/definitions/define.js";
import type { SessionPlan } from "../../store/plan.js";
import type { Identity } from "../../identity.js";
import type { ToolCall, ToolDefinition, ToolResult } from "../../types.js";
import { MAILBOX_LIMITS } from "./mailbox.js";

const PLAN_TOOL_NAMES = ["plan.create", "task.add", "task.update"] as const;
const PLAN_TOOLS: ReadonlySet<string> = new Set(PLAN_TOOL_NAMES);
export const MAIN_SEND_TOOL = "main.send";

const sendTool = def(MAIN_SEND_TOOL, "Send the main agent a short finding, blocker or question while you keep working. Replies arrive as new messages. Your final report is delivered automatically; never repeat it here.", {
  type: "object",
  properties: { message: { type: "string", minLength: 1, maxLength: MAILBOX_LIMITS.toMain } },
  required: ["message"],
  additionalProperties: false,
}, { readOnly: true });

export const SESSION_TOOLS: readonly ToolDefinition[] = [
  ...PLAN_TOOL_NAMES.map((name) => TOOL_DEFINITIONS.find((tool) => tool.name === name)!),
  sendTool,
];

export const SESSION_RULES = `Your assignment comes from the main agent. Later messages name their sender: the main agent, or the user writing to you directly, whose instructions take precedence if they conflict. They continue this conversation: handle the newest one next, reusing what you already know. For multi-step work, track progress with plan.create, task.add and task.update; skip them for simple assignments. Use ${MAIN_SEND_TOOL} when the main agent needs a finding or answer before your report. If you cannot proceed without a reply, finish with Status: partial and name what you need.`;

const SESSION_TOOL_NAMES: ReadonlySet<string> = new Set(SESSION_TOOLS.map((tool) => tool.name));

export function isSessionTool(name: string): boolean {
  return SESSION_TOOL_NAMES.has(name);
}

export interface SessionToolPorts {
  readonly onPlan: (plan: SessionPlan) => void;
  readonly sendToMain?: ((text: string) => void) | undefined;
}

function taskList(plan: SessionPlan): string {
  return plan.tasks.map((task) => `[${task.id}] ${task.state} · ${task.title}`).join("\n");
}

export class SessionTools {
  private readonly policy: SessionPolicy;
  private readonly guard = new LoopGuard();

  constructor(sessionId: string, identity: Identity, private readonly ports: SessionToolPorts) {
    this.policy = createSessionPolicy(sessionId, identity);
    this.policy.planApproved.value = true;
  }

  async run(call: ToolCall): Promise<ToolResult> {
    if (call.name === MAIN_SEND_TOOL) return this.send(call);
    if (!PLAN_TOOLS.has(call.name)) throw new Error(`Tool denied: ${call.name}`);
    const result = await handlePlanTool(call, this.policy, { loopGuard: this.guard, step: 0, autoApprove: true });
    if (!result.plan) return { ok: result.ok, output: result.modelNote };
    this.ports.onPlan(result.plan);
    return { ok: result.ok, output: `${result.modelNote}\n${taskList(result.plan)}` };
  }

  private send(call: ToolCall): ToolResult {
    if (!this.ports.sendToMain) return { ok: false, output: "The main agent cannot receive messages in this session. Put this in your report." };
    this.ports.sendToMain(call.args.message as string);
    return { ok: true, output: "Sent to the main agent. Continue your work." };
  }
}
