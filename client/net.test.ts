import { describe, it, expect, vi, afterEach } from "vitest";
import * as net from "net";
import { GameClient } from "./net.js";

let server: net.Server | undefined;
let client: GameClient | undefined;

afterEach(async () => {
  client?.disconnect();
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = client = undefined;
  vi.restoreAllMocks();
});

// Server that closes every connection at once, optionally after accepting the login
async function closingServer(acceptLogin: boolean): Promise<{ port: number; connections: () => number }> {
  let count = 0;
  server = net.createServer((socket) => {
    count++;
    if (acceptLogin) socket.end(JSON.stringify({ t: "WELCOME" }) + "\n");
    else socket.destroy();
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as net.AddressInfo;
  return { port, connections: () => count };
}

async function connectFast(port: number): Promise<void> {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  client = new GameClient("127.0.0.1", port);
  // 1 ms instead of 2 s, so the retries run inside the test
  (client as unknown as { reconnectDelay: number }).reconnectDelay = 1;
  await client.connect();
}

describe("GameClient reconnect", () => {
  it("gives up after 5 retries when the server closes before accepting the login", async () => {
    const { port, connections } = await closingServer(false);
    await connectFast(port);
    await new Promise((r) => setTimeout(r, 400));
    // first connection + 5 retries; before the fix every TCP connect reset the count and it never stopped
    expect(connections()).toBe(6);
  });

  it("starts counting again once a login is accepted", async () => {
    const { port, connections } = await closingServer(true);
    await connectFast(port);
    await new Promise((r) => setTimeout(r, 400));
    expect(connections()).toBeGreaterThan(6);
  });
});
