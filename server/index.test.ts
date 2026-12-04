import { describe, it, expect, vi } from "vitest";
import type { EventEmitter } from "events";

// Drives the real ServerHost (server/index.ts starts it on import) through a fake console,
// with the network parts faked: no TCP port, no UDP beacon.
const { start } = vi.hoisted(() => ({ start: vi.fn() }));

vi.mock("readline", async () => {
  const { EventEmitter } = await import("events");
  const rl = Object.assign(new EventEmitter(), {
    prompt: () => {},
    close: () => {},
    question: (_q: string, answer: (s: string) => void) => answer("senha"),
  });
  return { createInterface: () => rl, __rl: rl };
});
vi.mock("pino", () => ({ default: () => ({ info() {}, warn() {}, error() {}, debug() {} }) }));
vi.mock("./net.js", () => ({
  GameServer: vi.fn(() => ({ start, stop: vi.fn(), getClients: () => new Map() })),
  playerView: vi.fn(),
}));
vi.mock("./discovery.js", () => ({
  DiscoveryBeacon: vi.fn(() => ({ start: vi.fn(), stop: vi.fn(), updatePlayerCount: vi.fn() })),
}));
vi.mock("../shared/port-utils.js", () => ({ findAvailablePortSmart: async () => 4999 }));

describe("server console: create", () => {
  it("can create the lobby again after the TCP server failed to start", async () => {
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    const on = vi.spyOn(process, "on").mockReturnValue(process); // keep exit handlers out of the test worker
    await import("./index.js");
    on.mockRestore();
    const rl = ((await import("readline")) as unknown as { __rl: EventEmitter }).__rl;
    const printed = () => out.mock.calls.flat().join("\n");

    start.mockRejectedValueOnce(new Error("listen EADDRINUSE: porta ocupada"));
    rl.emit("line", "create Masmorra");
    await vi.waitFor(() => expect(printed()).toContain("porta ocupada"));

    start.mockResolvedValueOnce(undefined);
    rl.emit("line", "create Masmorra");
    await vi.waitFor(() => expect(printed()).toMatch(/Sala criada|já existe/));
    expect(printed()).not.toContain("já existe");
    expect(printed()).toContain("Sala criada");
    out.mockRestore();
  });
});
