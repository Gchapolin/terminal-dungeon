import { describe, it, expect, vi, afterEach } from "vitest";
import * as dgram from "dgram";
import { ClientDiscovery } from "./discovery.js";
import { GAME_VERSION } from "../shared/types.js";
import type { BeaconMessage } from "../shared/types.js";

// Ephemeral port, so the test never touches the real discovery port (9999).
async function freeUdpPort(): Promise<number> {
  const probe = dgram.createSocket("udp4");
  await new Promise<void>((resolve) => probe.bind(0, resolve));
  const { port } = probe.address();
  await new Promise<void>((resolve) => probe.close(resolve));
  return port;
}

// Same way the server sends beacons (server/discovery.ts): broadcast to 255.255.255.255.
async function broadcastBeacon(port: number): Promise<void> {
  const beacon: BeaconMessage = {
    t: "BEACON",
    game: "Terminal Dungeon",
    lobbyId: "lobby-1",
    code: "ABCD",
    host: "127.0.0.1",
    port: 4000,
    players: 1,
    maxPlayers: 6,
    status: "OPEN",
    version: GAME_VERSION,
  };
  const sender = dgram.createSocket("udp4");
  await new Promise<void>((resolve) => sender.bind(resolve));
  sender.setBroadcast(true);
  await new Promise<void>((resolve, reject) =>
    sender.send(Buffer.from(JSON.stringify(beacon)), port, "255.255.255.255", (err) => (err ? reject(err) : resolve()))
  );
  sender.close();
}

describe("ClientDiscovery", () => {
  const clients: ClientDiscovery[] = [];

  afterEach(() => {
    clients.splice(0).forEach((c) => c.stop());
    vi.restoreAllMocks();
  });

  it("dois clientes na mesma máquina abrem a porta e ambos recebem o beacon", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const port = await freeUdpPort();

    const a = new ClientDiscovery(port);
    await a.start();
    clients.push(a);
    const b = new ClientDiscovery(port);
    await b.start();
    clients.push(b);

    await broadcastBeacon(port);

    await vi.waitFor(() => {
      expect(a.findLobbyByCode("ABCD")).toBeDefined();
      expect(b.findLobbyByCode("ABCD")).toBeDefined();
    }, { timeout: 2000 });
  });
});
