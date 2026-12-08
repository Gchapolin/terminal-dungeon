import { describe, it, expect } from "vitest";
import { Game } from "./game.js";
import type { Card, ItemCard } from "../shared/types.js";

let seq = 0;
const item = (bonus: number, extra: object = {}): ItemCard =>
  ({ id: `LI${++seq}`, tier: 1, type: "item", name: `Item${bonus}`, bonus, slot: "acessorio", text: "", ...extra }) as ItemCard;
const monster = (): Card =>
  ({ id: `LM${++seq}`, tier: 1, type: "monster", name: "Monstro", level: 1, treasures: 1, reward: "", text: "" }) as Card;

function loaded(cards: Card[]) {
  return {
    definition: { kind: "doors", id: "d", name: "d", version: 1, language: "pt", cards } as any,
    cards,
    cardsByTier: new Map<1 | 2 | 3, Card[]>([[1, cards], [2, []], [3, []]]),
  };
}

function setup(): Game {
  const ids = ["p1", "p2"];
  const g = new Game(
    ids,
    new Map(ids.map((id) => [id, id])),
    loaded(Array.from({ length: 30 }, monster)),
    loaded(Array.from({ length: 30 }, () => item(1)))
  );
  for (const id of ids) g.state.players[id].hand = [];
  g.state.phase = "END_TURN";
  return g;
}

const act = (g: Game, playerId: string, kind: string, extra: object = {}) =>
  g.processAction({ playerId, kind, ...extra });

function fill(g: Game, bonuses: number[]): ItemCard[] {
  const cards = bonuses.map((b) => item(b));
  g.state.players.p1.hand = [...cards];
  return cards;
}

describe("limite de mao", () => {
  it("primeiro end com 7 cartas falha e avisa", () => {
    const g = setup();
    fill(g, [1, 2, 3, 4, 5, 6, 7]);
    const r = act(g, "p1", "END");
    expect(r.success).toBe(false);
    expect(r.error).toMatch(/Escolha 2/);
    expect(g.state.activePlayer).toBe("p1");
    expect(g.state.players.p1.avisoLimite).toBe(true);
    expect(g.state.players.p1.hand).toHaveLength(7);
  });

  it("depois de descartar 2, o end passa", () => {
    const g = setup();
    const c = fill(g, [1, 2, 3, 4, 5, 6, 7]);
    act(g, "p1", "END");
    expect(act(g, "p1", "DISCARD", { cardIds: [c[0].id, c[1].id] }).success).toBe(true);
    expect(act(g, "p1", "END").success).toBe(true);
    expect(g.state.activePlayer).toBe("p2");
    expect(g.state.players.p1.avisoLimite).toBeFalsy();
  });

  it("segundo end descarta as mais fracas", () => {
    const g = setup();
    const c = fill(g, [5, 1, 7, 2, 6, 4, 3]);
    g.state.players.p1.level = 1;
    g.state.players.p2.level = 1;
    act(g, "p1", "END");
    const r = act(g, "p1", "END");
    expect(r.success).toBe(true);
    const ids = g.state.players.p1.hand.map((x) => x.id);
    expect(ids).toHaveLength(5);
    expect(ids).not.toContain(c[1].id); // bonus 1
    expect(ids).not.toContain(c[3].id); // bonus 2
    expect(g.state.players.p1.avisoLimite).toBeFalsy();
  });

  it("Mago descarta a arma primeiro", () => {
    const g = setup();
    const espada = item(3, { name: "Espada Curta +3", slot: "mao" });
    const outras = [2, 2, 2, 2, 2, 2].map((b) => item(b));
    g.state.players.p1.hand = [...outras, espada];
    g.state.players.p1.classe = { id: "CL1", tier: 1, type: "class", name: "Mago", text: "" } as any;
    g.state.players.p1.level = 1;
    g.state.players.p2.level = 1;
    act(g, "p1", "END");
    act(g, "p1", "END");
    expect(g.state.players.p1.hand.map((x) => x.id)).not.toContain(espada.id);
  });

  it("doa as mais fracas ao jogador de menor nivel", () => {
    const g = setup();
    const c = fill(g, [5, 1, 7, 2, 6, 4, 3]);
    g.state.players.p1.level = 3;
    g.state.players.p2.level = 1;
    act(g, "p1", "END");
    act(g, "p1", "END");
    const dado = g.state.players.p2.hand.map((x) => x.id);
    expect(dado.sort()).toEqual([c[1].id, c[3].id].sort());
  });

  it("DISCARD aceita cardIds", () => {
    const g = setup();
    const c = fill(g, [1, 2, 3]);
    const r = act(g, "p1", "DISCARD", { cardIds: [c[0].id, c[2].id] });
    expect(r.success).toBe(true);
    expect(g.state.players.p1.hand.map((x) => x.id)).toEqual([c[1].id]);
  });

  it("DISCARD com carta fora da mao nao descarta nada", () => {
    const g = setup();
    const c = fill(g, [1, 2]);
    const r = act(g, "p1", "DISCARD", { cardIds: [c[0].id, "xx"] });
    expect(r.success).toBe(false);
    expect(g.state.players.p1.hand).toHaveLength(2);
  });
});
