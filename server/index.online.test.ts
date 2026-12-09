import { describe, it, expect, vi } from "vitest";
import { hashPassword } from "../shared/utils.js";
import { joinProof } from "../shared/auth.js";

// The room made at boot from TD_SALA/TD_SENHA (npm run online), and START sent by a player.
// Same fakes as index.test.ts: no real console, TCP port or UDP beacon.
const { srv } = vi.hoisted(() => ({
  srv: {
    start: async () => {},
    stop: () => {},
    getClients: () => new Map(),
    send: (() => {}) as (...a: unknown[]) => void,
    broadcast: (() => {}) as (...a: unknown[]) => void,
    broadcastState: () => {},
  } as Record<string, any>, // eslint-disable-line @typescript-eslint/no-explicit-any -- the host assigns its callbacks here
}));

vi.mock("readline", async () => {
  const { EventEmitter } = await import("events");
  const rl = Object.assign(new EventEmitter(), {
    prompt: () => {},
    close: () => {},
    question: () => { throw new Error("a sala do ambiente não pergunta a senha"); },
  });
  return { createInterface: () => rl };
});
vi.mock("pino", () => ({ default: () => ({ info() {}, warn() {}, error() {}, debug() {} }) }));
vi.mock("./net.js", () => ({ GameServer: vi.fn(() => srv), playerView: vi.fn() }));
vi.mock("./discovery.js", () => ({
  DiscoveryBeacon: vi.fn(() => ({ start: vi.fn(), stop: vi.fn(), updatePlayerCount: vi.fn(), updateStatus: vi.fn() })),
}));
vi.mock("../shared/port-utils.js", () => ({ findAvailablePortSmart: async () => 4999 }));

const NONCE = "ab".repeat(32);

describe("sala online", () => {
  it("creates the room at boot from the environment, and only the leader starts it", async () => {
    srv.send = vi.fn();
    srv.broadcast = vi.fn();
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    const on = vi.spyOn(process, "on").mockReturnValue(process);
    process.env.TD_SALA = "Mesa";
    process.env.TD_SENHA = "segredo";
    await import("./index.js");
    on.mockRestore();
    const printed = () => out.mock.calls.flat().join("\n");
    await vi.waitFor(() => expect(printed()).toContain("Sala criada"));

    const proof = joinProof(await hashPassword("segredo"), NONCE);
    const socket = () => ({ write: vi.fn(), remoteAddress: "10.0.0.9" });
    expect((await srv.onJoin(socket(), "", "Ana", proof, NONCE)).success).toBe(true);
    const bia = socket();
    expect((await srv.onJoin(bia, "", "Bia", proof, NONCE)).success).toBe(true);

    // Everyone hears who arrived; the newcomer gets the notice on its own socket
    const aviso = "@Bia entrou na sala. Na mesa: Ana, Bia. Quando todos chegarem, @Ana digita start.";
    expect(srv.broadcast).toHaveBeenCalledWith({ t: "EVENT", msg: aviso });
    expect(bia.write.mock.calls.flat().join("")).toContain(aviso);

    srv.onMessage("p2", { t: "START" });
    expect(srv.send).toHaveBeenLastCalledWith("p2", { t: "ERROR", msg: "Só @Ana, que entrou primeiro, pode iniciar a partida." });
    expect(printed()).not.toContain("Jogo iniciado");

    srv.onMessage("p1", { t: "START" });
    await vi.waitFor(() => expect(printed()).toContain("Jogo iniciado"));

    srv.onMessage("p1", { t: "START" });
    await vi.waitFor(() => expect(srv.send).toHaveBeenLastCalledWith("p1", { t: "ERROR", msg: "O jogo já começou." }));
    out.mockRestore();
    delete process.env.TD_SALA;
    delete process.env.TD_SENHA;
  });
});
