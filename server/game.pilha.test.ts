import { describe, it, expect, vi, afterEach } from "vitest";
import { Game } from "./game.js";
import type { LoadedDeck } from "../shared/deck-loader.js";
import type { Card, CardTier, DeckKind, ItemCard } from "../shared/types.js";

let seq = 0;
const nextId = (p: string) => `${p}${++seq}`;
const monster = (level: number, tier: CardTier = 1): Card =>
  ({ id: nextId("M"), tier, type: "monster", name: "Monstro", level, treasures: 1, reward: "", text: "" }) as Card;
const item = (bonus: number): ItemCard =>
  ({ id: nextId("I"), tier: 1, type: "item", name: "Item", bonus, text: "" }) as ItemCard;

function loaded(kind: DeckKind, cards: Card[]): LoadedDeck {
  const by = (t: CardTier) => cards.filter((c) => c.tier === t);
  return {
    definition: { kind, id: kind, name: kind, version: 1, language: "pt", cards } as any,
    cards,
    cardsByTier: new Map<CardTier, Card[]>([[1, by(1)], [2, by(2)], [3, by(3)]]),
  };
}

function setup(ids = ["p1", "p2"], doors?: Card[]): Game {
  const g = new Game(
    ids,
    new Map(ids.map((id) => [id, id])),
    loaded("doors", doors ?? Array.from({ length: 30 }, () => monster(1))),
    loaded("treasures", Array.from({ length: 30 }, () => item(1)))
  );
  for (const id of ids) g.state.players[id].hand = [];
  return g;
}

const act = (g: Game, playerId: string, kind: string, extra: object = {}) =>
  g.processAction({ playerId, kind, ...extra });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("pilha de Porta", () => {
  it("open revela o topo (fim do array), ignorando o tier", () => {
    const g = setup();
    const a = monster(1, 1);
    const b = monster(9, 3);
    g.state.doorsDeck = [a, b];
    const r = act(g, "p1", "OPEN");
    expect(r.success).toBe(true);
    expect(g.state.fight?.monster.id).toBe(b.id);
  });

  it("pilha vazia com descarte cheio reabastece e revela do antigo descarte", () => {
    const g = setup();
    const d = monster(1);
    g.state.doorsDeck = [];
    g.state.doorsDiscard = [d];
    const r = act(g, "p1", "OPEN");
    expect(r.success).toBe(true);
    expect(g.state.fight?.monster.id).toBe(d.id);
    expect(g.state.doorsDiscard).toHaveLength(0);
  });

  it("pilha e descarte vazios: open falha com mensagem clara", () => {
    const g = setup();
    g.state.doorsDeck = [];
    g.state.doorsDiscard = [];
    const r = act(g, "p1", "OPEN");
    expect(r.success).toBe(false);
    expect(r.error).toMatch(/Acabaram as cartas de Porta/);
  });

  it("mao inicial tem 4 Portas tiradas do topo, sem filtrar por tier", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.999999); // shuffle vira identidade
    const cards = [
      ...Array.from({ length: 15 }, () => monster(1, 1)),
      ...Array.from({ length: 15 }, () => monster(5, 3)),
    ];
    const ids = cards.map((c) => c.id);
    const g = new Game(
      ["p1", "p2"],
      new Map([["p1", "p1"], ["p2", "p2"]]),
      loaded("doors", cards),
      loaded("treasures", Array.from({ length: 30 }, () => item(1)))
    );
    const doors = (id: string) => g.state.players[id].hand.filter((c) => c.type === "monster").map((c) => c.id);
    expect(doors("p1")).toEqual(ids.slice(-4).reverse());
    expect(doors("p2")).toEqual(ids.slice(-8, -4).reverse());
    expect(g.state.doorsDeck).toHaveLength(22);
  });

  it("tesouros continuam saindo por tier", () => {
    const g = setup();
    const t1 = item(1);
    const t3 = { ...item(3), tier: 3 } as ItemCard;
    const tr = loaded("treasures", [t1, t3]);
    (g as any).treasuresDeck = tr;
    g.state.treasuresDeck = [t3, t1];
    // nivel 1 pesa tier 1 em quase tudo; o topo (t1) deve sair sem erro
    const c = (g as any).draw("treasures", 1);
    expect(c).not.toBeNull();
    expect(g.state.treasuresDeck).toHaveLength(1);
  });
});
