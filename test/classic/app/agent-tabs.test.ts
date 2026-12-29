import { createElement } from "react";
import { render } from "ink-testing-library";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createTurnOutcome } from "../../../src/agent/turn-outcome.js";
import type { SubagentWorkerInput } from "../../../src/agent/subagents/types.js";
import { runSubagent } from "../../../src/agent/subagents/worker.js";
import { ClassicApp } from "../../../src/classic/app/ClassicApp.js";
import { stripAnsi } from "../../../src/classic/render/measure.js";
import { AGENT_RAIL_WIDTH } from "../../../src/ui-core/agents/agent-rail.js";
import { ServicesProvider } from "../../../src/ui-core/react/providers.js";
import { createHarness, type Harness } from "./harness.js";

vi.mock("../../../src/agent/subagents/worker.js", () => ({ runSubagent: vi.fn() }));

const COLUMNS = 100;
const RAIL_COLUMN = COLUMNS - 2;
const inputs = new Map<string, SubagentWorkerInput>();
let h: Harness;
let ui: ReturnType<typeof render>;

beforeEach(() => {
  inputs.clear();
  vi.mocked(runSubagent).mockImplementation((input) => new Promise((resolve) => {
    inputs.set(input.run.id, input);
    input.signal.addEventListener("abort", () => resolve("stopped"), { once: true });
  }));
  h = createHarness({
    columns: COLUMNS, rows: 30, commands: true,
    agent: { runTurn: async () => createTurnOutcome({ status: "succeeded", answer: "Noted", steps: 0, remainingCriteria: [] }) },
  });
  h.services.session.setOrchestrationEnabled(true);
  ui = render(createElement(ServicesProvider, { services: h.services, children: createElement(ClassicApp, { wiring: h.wiring }) }));
});

afterEach(() => {
  ui.unmount();
  ui.cleanup();
  h.dispose();
  vi.clearAllMocks();
});

const lines = (): readonly string[] => stripAnsi(ui.lastFrame() ?? "").split("\n");
const rail = (): readonly string[] => lines().map((line) => line.padEnd(COLUMNS).slice(COLUMNS - AGENT_RAIL_WIDTH));
const shows = (text: string): Promise<void> => vi.waitFor(() => expect(lines().join("\n")).toContain(text));
const hides = (text: string): Promise<void> => vi.waitFor(() => expect(lines().join("\n")).not.toContain(text));

function press(column: number, row: number): void {
  const event = { x: column, y: row, button: "left", release: false, drag: false, scroll: undefined, ctrl: false, alt: false, shift: false } as const;
  h.wiring.handleMouse(event);
  h.wiring.handleMouse({ ...event, release: true });
}

async function start(title: string): Promise<string> {
  const { id } = h.services.session.subagents.start({ title, prompt: `Inspect the ${title}`, cwd: process.cwd(), provider: "openai", model: "test" });
  await vi.waitFor(() => expect(inputs.has(id)).toBe(true));
  return id;
}

it("switches, expands, messages and closes agent tabs with the pointer", async () => {
  expect(rail().join("")).not.toContain("su");
  const first = await start("routes");
  const second = await start("styles");
  await vi.waitFor(() => expect(rail().filter((row) => row.includes("su"))).toHaveLength(2));
  const top = rail().findIndex((row) => row.includes("ma"));

  press(RAIL_COLUMN, top + 3);
  await shows("Inspect the routes");
  await shows("▸ routes");
  inputs.get(first)!.observe?.({ type: "assistant-message", text: "Routes live in src/app" });
  await shows("Routes live in src/app");

  const info = lines().findIndex((line) => line.includes("▸ routes"));
  press(4, info);
  await shows("▾ routes");
  expect(lines().join("\n")).toContain(first);
  press(4, lines().findIndex((line) => line.includes("▾ routes")));
  await shows("▸ routes");

  h.wiring.composer.setText("Skip the vendored files");
  h.wiring.handleData("\r");
  expect(h.services.session.subagents.get(first)?.inbox).toMatchObject([{ from: "user", text: "Skip the vendored files" }]);
  h.wiring.composer.setText("draft for routes");

  press(RAIL_COLUMN, top + 8);
  await shows("Inspect the styles");
  await hides("Routes live in src/app");
  expect(h.wiring.composer.text).toBe("");

  press(RAIL_COLUMN, top + 11);
  await shows("Routes live in src/app");
  expect(h.wiring.composer.text).toBe("draft for routes");
  expect(rail().filter((row) => row.includes("su"))).toHaveLength(1);
  expect(h.services.session.subagents.get(second)?.status).toBe("running");

  press(RAIL_COLUMN, top);
  await hides("Routes live in src/app");
  expect(h.services.agents.viewingSubagent).toBe(false);
});
