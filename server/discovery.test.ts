import { describe, it, expect, vi } from "vitest";
import type { EventEmitter } from "events";

// Fake dgram sockets: no real network, and never binds UDP 9999.
const { sockets } = vi.hoisted(() => ({ sockets: [] as EventEmitter[] }));
vi.mock("dgram", async () => {
  const { EventEmitter } = await import("events");
  return {
    createSocket: () => {
      const socket = Object.assign(new EventEmitter(), {
        bind: vi.fn(),
        setBroadcast: vi.fn(),
        send: vi.fn(),
        close: vi.fn(),
      });
      sockets.push(socket);
      return socket;
    },
  };
});

import { DiscoveryBeacon, DiscoveryListener } from "./discovery.js";

describe("descoberta UDP: erro no socket não derruba o servidor", () => {
  it("DiscoveryBeacon registra 'error' no socket (ex.: bind EPERM)", () => {
    new DiscoveryBeacon({ lobbyId: "l1", code: "ABCD", host: "127.0.0.1", port: 4000, maxPlayers: 6 });
    const socket = sockets.at(-1)!;
    const err = Object.assign(new Error("bind EPERM 0.0.0.0"), { code: "EPERM", syscall: "bind" });
    expect(() => socket.emit("error", err)).not.toThrow();
  });

  it("DiscoveryListener registra 'error' no socket (ex.: bind EADDRINUSE)", () => {
    new DiscoveryListener();
    const socket = sockets.at(-1)!;
    const err = Object.assign(new Error("bind EADDRINUSE 0.0.0.0:9999"), { code: "EADDRINUSE", syscall: "bind" });
    expect(() => socket.emit("error", err)).not.toThrow();
  });
});
