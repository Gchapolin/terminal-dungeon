import { describe, it, expect, vi } from "vitest";
import { EventEmitter } from "events";
import { Game } from "./game.js";
import { GameServer, playerView } from "./net.js";
import type { LoadedDeck } from "../shared/deck-loader.js";
import type { Card, DeckKind, GameState, StateMessage } from "../shared/types.js";

let seq = 0;
const card = (type: "monster" | "item"): Card =>
  ({ id: `X${++seq}`, tier: 1, type, name: "Carta", level: 1, bonus: 1, treasures: 1, reward: "", text: "" }) as Card;

function loaded(kind: DeckKind, cards: Card[]): LoadedDeck {
  return {
    definition: { kind, id: kind, name: kind, version: 1, language: "pt", cards } as any,
    cards,
    cardsByTier: new Map([[1, cards], [2, []], [3, []]]),
  };
}

describe("playerView (estado enviado no WELCOME)", () => {
  it("mostra so a mao do destinatario e esconde baralhos e descartes", () => {
    const ids = ["p1", "p2"];
    const g = new Game(
      ids,
      new Map(ids.map((id) => [id, id])),
      loaded("doors", Array.from({ length: 30 }, () => card("monster"))),
      loaded("treasures", Array.from({ length: 30 }, () => card("item")))
    );
    g.state.doorsDiscard.push(g.state.doorsDeck.pop()!);
    g.state.treasuresDiscard.push(g.state.treasuresDeck.pop()!);

    const s = g.state;
    const hidden = [
      ...s.players.p2.hand,
      ...s.doorsDeck,
      ...s.treasuresDeck,
      ...s.doorsDiscard,
      ...s.treasuresDiscard,
    ];
    expect(s.players.p2.hand.length).toBeGreaterThan(0);
    expect(s.doorsDiscard.length).toBe(1);

    const view = playerView(s, "p1");
    const json = JSON.stringify(view);

    expect(view.players.p1.hand).toEqual(s.players.p1.hand);
    expect(view.players.p1.hand.length).toBeGreaterThan(0);
    for (const c of hidden) expect(json).not.toContain(`"${c.id}"`);
    expect(view.players.p2.name).toBe("p2");

    // O estado real do jogo nao pode ser alterado
    expect(s.players.p2.hand.length).toBe(8);
    expect(s.doorsDiscard.length).toBe(1);
  });
});


// Drives GameServer's per-connection line handler with a fake socket (no real network).
function connect(server: GameServer) {
  const socket = Object.assign(new EventEmitter(), { write: vi.fn(), destroy: vi.fn() });
  (server as any).handleConnection(socket);
  return {
    async send(line: string) {
      socket.emit("data", Buffer.from(line + "\n"));
      await new Promise((r) => setImmediate(r));
    },
    replies: () => socket.write.mock.calls.map(([s]) => JSON.parse(s)),
  };
}

describe("GameServer message validation", () => {
  it("answers invalid messages with an ERROR and does not process them", async () => {
    const server = new GameServer(0);
    server.onJoin = vi.fn(async () => ({ success: true, playerId: "p1", sessionToken: "tok" }));
    const c = connect(server);

    await c.send(JSON.stringify({ t: "JOIN", lobbyId: "L1" }));
    await c.send("{nao e json");

    expect(server.onJoin).not.toHaveBeenCalled();
    expect(c.replies().filter((r) => r.t !== "CHALLENGE")).toEqual([
      { t: "ERROR", msg: "Mensagem inválida." },
      { t: "ERROR", msg: "Mensagem inválida." },
    ]);
  });

  it("dispatches only valid messages after joining", async () => {
    const server = new GameServer(0);
    server.onJoin = vi.fn(async () => ({ success: true, playerId: "p1", sessionToken: "tok" }));
    server.onMessage = vi.fn();
    const c = connect(server);

    await c.send(JSON.stringify({ t: "JOIN", lobbyId: "L1", name: "Ana", proof: "a".repeat(64) }));
    await c.send(JSON.stringify({ t: "WHISPER", msg: "sem destinatario" }));
    await c.send(JSON.stringify({ t: "ACTION", kind: "HACK" }));
    await c.send(JSON.stringify({ t: "CHAT", msg: "oi" }));

    expect(server.onJoin).toHaveBeenCalledWith(expect.anything(), "L1", "Ana", "a".repeat(64), expect.stringMatching(/^[0-9a-f]{64}$/));
    expect(server.onMessage).toHaveBeenCalledTimes(1);
    expect(server.onMessage).toHaveBeenCalledWith("p1", { t: "CHAT", msg: "oi" });
    expect(c.replies().filter((r) => r.t === "ERROR")).toHaveLength(2);
  });
});

describe("buildStateMessage", () => {
  it("traz a classe do jogador", () => {
    const ids = ["p1", "p2"];
    const g = new Game(
      ids,
      new Map(ids.map((id) => [id, id])),
      loaded("doors", Array.from({ length: 30 }, () => card("monster"))),
      loaded("treasures", Array.from({ length: 30 }, () => card("item")))
    );
    g.state.players.p1.classe = { id: "C1", tier: 1, type: "class", name: "Mago", text: "" } as any;
    const msg = (new GameServer(0) as any).buildStateMessage(g.state, "p1");
    expect(msg.players.find((p: any) => p.id === "p1").classe).toBe("Mago");
    expect(msg.players.find((p: { id: string }) => p.id === "p1").classeCodigo).toBe("C1");
    expect(msg.players.find((p: any) => p.id === "p2").classe).toBeUndefined();
  });

  it("traz a ultima carta de Porta aberta", () => {
    const ids = ["p1", "p2"];
    const g = new Game(
      ids,
      new Map(ids.map((id) => [id, id])),
      loaded("doors", Array.from({ length: 30 }, () => card("monster"))),
      loaded("treasures", Array.from({ length: 30 }, () => card("item")))
    );
    const porta = { vez: 3, carta: card("monster") };
    g.state.ultimaPorta = porta;
    const servidor = new GameServer(0) as unknown as { buildStateMessage(s: GameState, id: string): StateMessage };
    expect(servidor.buildStateMessage(g.state, "p2").ultimaPorta).toEqual(porta);
  });

  it("traz a rodada e os montes: quantas cartas tem cada um e a carta de cima dos descartes", () => {
    const ids = ["p1", "p2"];
    const g = new Game(
      ids,
      new Map(ids.map((id) => [id, id])),
      loaded("doors", Array.from({ length: 30 }, () => card("monster"))),
      loaded("treasures", Array.from({ length: 30 }, () => card("item")))
    );
    const topo = card("monster");
    g.state.doorsDiscard = [card("monster"), topo];
    g.state.rodada = 4;
    const servidor = new GameServer(0) as unknown as { buildStateMessage(s: GameState, id: string): StateMessage };
    const msg = servidor.buildStateMessage(g.state, "p1");
    expect(msg.rodada).toBe(4);
    expect(msg.montes).toEqual({
      porta: g.state.doorsDeck.length,
      tesouro: g.state.treasuresDeck.length,
      descartePorta: 2,
      descarteTesouro: 0,
      topoPorta: topo,
      topoTesouro: undefined,
    });
  });

  it("traz as maldicoes que esperam o proximo combate de cada jogador", () => {
    const ids = ["p1", "p2"];
    const g = new Game(
      ids,
      new Map(ids.map((id) => [id, id])),
      loaded("doors", Array.from({ length: 30 }, () => card("monster"))),
      loaded("treasures", Array.from({ length: 30 }, () => card("item")))
    );
    g.state.players.p1.maldicoes = [{ nome: "Maldição da Tumba", combate: -3 }];
    const servidor = new GameServer(0) as unknown as { buildStateMessage(s: GameState, id: string): StateMessage };
    const msg = servidor.buildStateMessage(g.state, "p2");
    expect(msg.players.find((p) => p.id === "p1")!.maldicoes).toEqual([{ nome: "Maldição da Tumba", combate: -3 }]);
    expect(msg.players.find((p) => p.id === "p2")!.maldicoes).toBeUndefined();
  });
});
