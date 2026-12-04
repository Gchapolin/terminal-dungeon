import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as net from "net";
import { GameServer } from "./net.js";
import { Lobby } from "./lobby.js";
import { GameClient } from "../client/net.js";
import { joinProof } from "../shared/auth.js";
import { hashPassword } from "../shared/utils.js";

// Reads the first JSON line the server sends on a socket.
function firstLine(socket: net.Socket): Promise<{ t: string; nonce: string }> {
  return new Promise((resolve) => {
    let buf = "";
    const onData = (data: Buffer) => {
      buf += data.toString();
      const end = buf.indexOf("\n");
      if (end >= 0) {
        socket.off("data", onData);
        resolve(JSON.parse(buf.slice(0, end)));
      }
    };
    socket.on("data", onData);
  });
}

describe("desafio de senha no protocolo TCP", () => {
  let server: GameServer;
  let port: number;
  let hash: string;
  let joins: { proof: string; nonce: string; ok: boolean }[];
  const sockets: net.Socket[] = [];

  const connect = (): Promise<net.Socket> =>
    new Promise((resolve) => {
      const socket: net.Socket = net.createConnection({ host: "127.0.0.1", port }, () => resolve(socket));
      sockets.push(socket);
    });

  beforeEach(async () => {
    hash = await hashPassword("goblin42");
    const lobby = new Lobby("e3c7-42b8", "F9K3", "p0", "Anfitriao", hash);
    joins = [];
    server = new GameServer(0); // port 0: the OS picks a free port
    server.onJoin = async (_socket, _lobbyId, _name, proof, nonce) => {
      const ok = await lobby.verifyPassword(proof, nonce, "p1");
      joins.push({ proof, nonce, ok });
      return ok ? { success: true, playerId: "p1", sessionToken: "token" } : { success: false, error: "Senha incorreta" };
    };
    await server.start();
    port = ((server as unknown as { server: net.Server }).server.address() as net.AddressInfo).port;
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.destroy();
    server.stop();
  });

  it("cada conexao recebe um nonce novo e o JOIN com a prova e aceito sem enviar a senha", async () => {
    const a = await connect();
    const b = await connect();
    const [challengeA, challengeB] = await Promise.all([firstLine(a), firstLine(b)]);
    expect(challengeA.t).toBe("CHALLENGE");
    expect(challengeA.nonce).toMatch(/^[0-9a-f]{64}$/);
    expect(challengeB.nonce).not.toBe(challengeA.nonce);

    const proof = joinProof(hash, challengeA.nonce);
    a.write(JSON.stringify({ t: "JOIN", lobbyId: "e3c7-42b8", name: "Escanor", proof }) + "\n");
    await vi.waitFor(() => expect(joins).toHaveLength(1));
    expect(joins[0]).toEqual({ proof, nonce: challengeA.nonce, ok: true });

    // Replaying the sniffed proof on another connection fails: that connection has another nonce.
    b.write(JSON.stringify({ t: "JOIN", lobbyId: "e3c7-42b8", name: "Escanor", proof }) + "\n");
    await vi.waitFor(() => expect(joins).toHaveLength(2));
    expect(joins[1]).toEqual({ proof, nonce: challengeB.nonce, ok: false });
  });

  it("o GameClient espera o desafio e responde com a prova", async () => {
    const client = new GameClient("127.0.0.1", port);
    client.onChallenge = (nonce) => client.sendJoin("e3c7-42b8", "Escanor", hash, nonce);
    await client.connect();
    try {
      await vi.waitFor(() => expect(joins).toHaveLength(1));
      expect(joins[0].ok).toBe(true);
    } finally {
      client.disconnect();
    }
  });
});
