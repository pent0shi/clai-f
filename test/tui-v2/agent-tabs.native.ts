import assert from "node:assert/strict";
import { act, createElement } from "react";
import { testRender } from "@opentui/react/test-utils";
import { RGBA } from "@opentui/core";
import { SubagentManager } from "../../src/agent/subagents/manager.js";
import type { SubagentWorkerInput } from "../../src/agent/subagents/types.js";
import { formatToolArgs } from "../../src/agent/parser/arg-formatting.js";
import { createTurnOutcome } from "../../src/agent/turn-outcome.js";
import { createCompositionRoot } from "../../src/ui-core/bootstrap/composition-root.js";
import { detectCapabilities } from "../../src/ui-core/bootstrap/capabilities.js";
import { attachCommandHandlers } from "../../src/ui-core/commands/command-handlers.js";
import { ServicesProvider } from "../../src/ui-core/react/providers.js";
import { App } from "../../src/tui-v2/app/App.js";
import { colorHex, themeFor, type Theme } from "../../src/ui-core/rendering/theme.js";

const WIDTH = 120;
const HEIGHT = 40;
const RAIL_COLUMN = WIDTH - 3;

const workers = new Map<string, SubagentWorkerInput>();
const resolvers = new Map<string, (report: string) => void>();
const manager = new SubagentManager("native-parent", {
  worker: (input) => new Promise<string>((resolve) => {
    workers.set(input.run.id, input);
    resolvers.set(input.run.id, resolve);
    input.signal.addEventListener("abort", () => resolve("stopped"), { once: true });
  }),
});
let finishMain: (() => void) | undefined;
let mainAborted = false;
const services = createCompositionRoot({
  noHistory: true,
  provider: "openai",
  model: "test-model",
  agent: {
    async runTurn(_request, handlers) {
      handlers.signal?.addEventListener("abort", () => { mainAborted = true; });
      await new Promise<void>((resolve) => { finishMain = resolve; });
      return createTurnOutcome({ status: "succeeded", answer: "done", steps: 0, remainingCriteria: [] });
    },
  },
  persistence: {
    async saveSession() {},
    async loadPlan() { return undefined; },
    async savePlan() {},
    async deletePlan() {},
  },
  capabilities: detectCapabilities({
    env: { COLORTERM: "truecolor" }, stdoutIsTTY: true, stdinIsTTY: true, columns: WIDTH, rows: HEIGHT,
  }),
});
const notifySession = (): void => { (Reflect.get(services.session, "notifyState") as () => void).call(services.session); };
Object.defineProperty(services.session, "subagents", { get: () => manager });
Object.assign(services.session, {
  messageSubagent: (id: string, text: string) => { manager.send(id, { text, from: "user" }); },
} satisfies Pick<typeof services.session, "messageSubagent">);
manager.setEnabled(true);
manager.subscribe(notifySession);
notifySession();
attachCommandHandlers(services);

const node = createElement(ServicesProvider, { services, children: createElement(App) });
const setup = await testRender(node, { width: WIDTH, height: HEIGHT, kittyKeyboard: true, useThread: false });
const settle = async (action: () => unknown = () => undefined): Promise<string> => {
  await act(async () => {
    await action();
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
  await setup.flush();
  return setup.captureCharFrame();
};
const waitForFrame = async (pattern: RegExp, action: () => unknown = () => undefined): Promise<string> => {
  let frame = await settle(action);
  const deadline = Date.now() + 3000;
  while (!pattern.test(frame) && Date.now() < deadline) frame = await settle();
  assert.match(frame, pattern);
  return frame;
};
const rail = (frame: string): string => frame.split("\n").map((line) => line.slice(WIDTH - 5)).join("\n");
const railRow = (frame: string, index: number): number => {
  const rows = rail(frame).split("\n");
  let seen = 0;
  const row = rows.findIndex((line) => /\bsu\b/.test(line) && ++seen === index);
  assert.ok(row >= 0, `tab ${index} is missing from the rail\n${rail(frame)}`);
  return row;
};
const assertTabTone = (row: number, token: keyof Theme): void => {
  const expected = RGBA.fromHex(colorHex(themeFor(services.capabilities.themeHint)[token]));
  const spans = setup.captureSpans().lines[row]!.spans;
  assert.ok(spans.some((span) => span.text.includes("su") && span.fg.equals(expected)), `the tab on row ${row} should use ${token}`);
};
const start = (title: string, prompt: string) =>
  manager.start({ title, prompt, cwd: process.cwd(), provider: "openai", model: "test" });

let main: Promise<unknown> | undefined;
try {
  await setup.flush();
  assert.doesNotMatch(rail(await settle()), /su/);
  await settle(() => { main = services.session.submit("Keep the main turn running"); });
  let first!: ReturnType<typeof start>;
  let second!: ReturnType<typeof start>;
  const tabs = await waitForFrame(/su[\s\S]*su/, () => {
    first = start("First inspector", "inspect the first surface");
    second = start("Second inspector", "inspect the second surface");
  });
  assert.match(rail(tabs), /ma/);
  assert.match(tabs, /Keep the main turn running/);
  assertTabTone(railRow(tabs, 1), "activity");

  const firstView = await waitForFrame(/inspect the first surface/, () => setup.mockMouse.click(RAIL_COLUMN, railRow(tabs, 1)));
  assert.doesNotMatch(firstView, /Keep the main turn running/);
  assert.match(firstView, /▸ First inspector/);
  await waitForFrame(/FIRST LIVE FINDING/, () => workers.get(first.id)!.observe?.({ type: "assistant-message", text: "FIRST LIVE FINDING" }));
  const toolView = await waitForFrame(/src\/agent\/subagents\/worker\.ts/, () => {
    const { observe } = workers.get(first.id)!;
    observe?.({ type: "tool-call", id: "tool-1", name: "fs.read", argsDisplay: formatToolArgs({ name: "fs.read", args: { path: "src/agent/subagents/worker.ts" } }) });
    observe?.({ type: "tool-start", id: "tool-1" });
    observe?.({ type: "tool-result", id: "tool-1", ok: true, summary: "read" });
  });
  assert.match(toolView, /Explored/);

  const infoRow = toolView.split("\n").findIndex((line) => line.includes("▸ First inspector"));
  const expanded = await waitForFrame(/▾ First inspector/, () => setup.mockMouse.click(6, infoRow));
  assert.match(expanded, /Status +running · attempt 1 · research/);
  assert.ok(expanded.includes(first.id));
  assert.match(expanded, /Model +openai\/test/);
  await waitForFrame(/▸ First inspector/, () => services.agents.toggleInfo());

  await settle(() => setup.mockInput.typeText("Skip the vendored files"));
  await settle(() => setup.mockInput.pressEnter());
  assert.deepEqual(manager.get(first.id)?.inbox?.map(({ from, text }) => ({ from, text })), [{ from: "user", text: "Skip the vendored files" }]);
  assert.equal(services.session.getState().queued.length, 0);
  await settle(() => setup.mockInput.typeText("draft for the first agent"));

  const secondView = await waitForFrame(/inspect the second surface/, () => setup.mockMouse.click(RAIL_COLUMN, railRow(toolView, 2)));
  assert.doesNotMatch(secondView, /FIRST LIVE FINDING|draft for the first agent/);
  await waitForFrame(/draft for the first agent/, () => services.agents.activate(first.id));

  const reopened = await waitForFrame(/inspect the second surface/, () => services.agents.activate(second.id));
  const closeRow = railRow(reopened, 2) + 3;
  const closed = await waitForFrame(/FIRST LIVE FINDING/, () => setup.mockMouse.click(RAIL_COLUMN, closeRow));
  assert.equal(rail(closed).match(/su/g)?.length, 1);
  assert.equal(manager.get(second.id)?.status, "running");

  await settle(() => services.commands.dispatch({ name: "subagents", args: second.id, context: "composer" }));
  const restored = await waitForFrame(/inspect the second surface/);
  await settle(() => manager.stop(second.id));
  assertTabTone(railRow(await waitForFrame(/Stopped by parent/), 2), "success");
  await settle(() => resolvers.get(first.id)!("The inspector gathered all required evidence."));
  assertTabTone(railRow(restored, 1), "success");

  const mainView = await waitForFrame(/Keep the main turn running/, () => setup.mockMouse.click(RAIL_COLUMN, 0));
  assert.doesNotMatch(mainView, /inspect the second surface/);
  assert.equal(services.session.getState().running, true);
  assert.equal(mainAborted, false);
  await settle(async () => { finishMain?.(); await main; });
  console.log("Native agent tabs passed");
} finally {
  await act(async () => {
    finishMain?.();
    await main;
    manager.dispose();
    services.dispose();
    setup.renderer.destroy();
  });
  await setup.renderer.idle();
}
