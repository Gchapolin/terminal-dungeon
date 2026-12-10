import { describe, it, expect } from "vitest";
import { Game } from "./game.js";
import { calculatePower } from "../shared/utils.js";
import { bonusDeClasse } from "../shared/classes.js";
import type { LoadedDeck } from "../shared/deck-loader.js";
import type { Card, ClassCard, ClassName, DeckKind, ItemCard, Slot } from "../shared/types.js";

let seq = 0;
const nextId = (p: string) => `${p}${++seq}`;
const monster = (level: number): Card =>
  ({ id: nextId("M"), tier: 1, type: "monster", name: "Monstro", level, treasures: 1, reward: "", text: "" }) as Card;
const item = (bonus: number, slot: Slot = "acessorio", name = "Item"): ItemCard =>
  ({ id: nextId("I"), tier: 1, type: "item", name, bonus, slot, text: "" }) as ItemCard;
const classe = (name: ClassName): ClassCard =>
  ({ id: nextId("K"), tier: 1, type: "class", name, text: "" }) as ClassCard;
const curse = (fields: object): Card =>
  ({ id: nextId("C"), tier: 1, type: "curse", name: "Perdeu a Classe", effect: "", ...fields }) as Card;

function loaded(kind: DeckKind, cards: Card[]): LoadedDeck {
  return {
    definition: { kind, id: kind, name: kind, version: 1, language: "pt", cards } as any,
    cards,
    cardsByTier: new Map([[1, cards], [2, []], [3, []]]),
  };
}

function setup(): Game {
  const ids = ["p1", "p2"];
  const g = new Game(
    ids,
    new Map(ids.map((id) => [id, id])),
    loaded("doors", Array.from({ length: 30 }, () => monster(1))),
    loaded("treasures", Array.from({ length: 30 }, () => item(1)))
  );
  for (const id of ids) g.state.players[id].hand = [];
  return g;
}

const act = (g: Game, playerId: string, kind: string, extra: object = {}) =>
  g.processAction({ playerId, kind, ...extra });
const give = (g: Game, id: string, card: Card): string => {
  g.state.players[id].hand.push(card);
  return card.id;
};

describe("equipar", () => {
  it("segundo elmo devolve o primeiro para a mao", () => {
    const g = setup();
    const a = item(1, "cabeca", "Elmo A");
    const b = item(2, "cabeca", "Elmo B");
    g.state.players.p1.equipped = [a];
    act(g, "p1", "EQUIP", { cardId: give(g, "p1", b) });
    expect(g.state.players.p1.equipped.map((i) => i.id)).toEqual([b.id]);
    expect(g.state.players.p1.hand.map((c) => c.id)).toContain(a.id);
  });

  it("Mago nao equipa espada e a carta fica na mao", () => {
    const g = setup();
    g.state.players.p1.classe = classe("Mago");
    const id = give(g, "p1", item(3, "mao", "Espada Curta +3"));
    const r = act(g, "p1", "EQUIP", { cardId: id });
    expect(r.success).toBe(false);
    expect(r.error).toMatch(/Mago/);
    expect(g.state.players.p1.hand.map((c) => c.id)).toContain(id);
    expect(g.state.players.p1.equipped).toEqual([]);
  });
});

describe("jogar classe", () => {
  it("preenche a classe, tira da mao, narra e soma o bonus no poder", () => {
    const g = setup();
    const p = g.state.players.p1;
    const k = classe("Guerreiro");
    const id = give(g, "p1", k);
    const r = act(g, "p1", "PLAY", { cardId: id });
    expect(r.success).toBe(true);
    expect(p.classe?.id).toBe(k.id);
    expect(p.hand.find((c) => c.id === id)).toBeUndefined();
    expect(r.events.some((e) => e.includes("Guerreiro"))).toBe(true);
    expect(r.events.length).toBeGreaterThanOrEqual(2);
    expect(calculatePower(p)).toBe(p.level + p.equipped.reduce((s, i) => s + i.bonus, 0) + bonusDeClasse(p.equipped, p.classe?.name));
  });

  it("a primeira classe tambem devolve arma incompativel para a mao, e o Mestre avisa", () => {
    const g = setup();
    const p = g.state.players.p1;
    const espada = item(3, "mao", "Espada Curta +3");
    const elmo = item(1, "cabeca", "Elmo de Ferro +1");
    p.equipped = [espada, elmo];
    const r = act(g, "p1", "PLAY", { cardId: give(g, "p1", classe("Clérigo")) });
    expect(r.success).toBe(true);
    expect(p.equipped.map((i) => i.id)).toEqual([elmo.id]);
    expect(p.hand.map((c) => c.id)).toContain(espada.id);
    expect(r.events).toContain("Voltaram para a mão: Espada Curta +3.");
    const falas = r.events.filter((e) => e.startsWith("Mestre: "));
    expect(falas.some((f) => f.includes("Clérigo") && f.includes("1 carta"))).toBe(true);
  });

  it("sem item incompativel, nada volta e o Mestre nao avisa", () => {
    const g = setup();
    const p = g.state.players.p1;
    p.equipped = [item(3, "mao", "Espada Curta +3")];
    const r = act(g, "p1", "PLAY", { cardId: give(g, "p1", classe("Guerreiro")) });
    expect(p.equipped).toHaveLength(1);
    expect(r.events.some((e) => e.startsWith("Voltaram"))).toBe(false);
    expect(r.events.filter((e) => e.startsWith("Mestre: "))).toHaveLength(1);
  });

  it("as falas do Mestre dizem o nome da classe, sem '?'", () => {
    const g = setup();
    const primeira = act(g, "p1", "PLAY", { cardId: give(g, "p1", classe("Bardo")) });
    const fala = primeira.events.find((e) => e.startsWith("Mestre: "))!;
    expect(fala).toContain("Bardo");
    expect(fala).not.toContain("?");
    const troca = act(g, "p1", "PLAY", { cardId: give(g, "p1", classe("Mago")) });
    const falaTroca = troca.events.find((e) => e.startsWith("Mestre: "))!;
    expect(falaTroca).toContain("Bardo");
    expect(falaTroca).toContain("Mago");
  });

  it("na fase FIGHT da erro", () => {
    const g = setup();
    g.state.doorsDeck = [monster(1)];
    act(g, "p1", "OPEN");
    expect(g.state.phase).toBe("FIGHT");
    const id = give(g, "p1", classe("Guerreiro"));
    const r = act(g, "p1", "PLAY", { cardId: id });
    expect(r.success).toBe(false);
    expect(g.state.players.p1.classe).toBeUndefined();
  });

  it("trocar manda a antiga ao descarte, devolve arma incompativel e narra", () => {
    const g = setup();
    const p = g.state.players.p1;
    const velha = classe("Guerreiro");
    p.classe = velha;
    const espada = item(3, "mao", "Espada Curta +3");
    const elmo = item(1, "cabeca", "Elmo de Ferro +1");
    p.equipped = [espada, elmo];
    const r = act(g, "p1", "PLAY", { cardId: give(g, "p1", classe("Mago")) });
    expect(r.success).toBe(true);
    expect(p.classe?.name).toBe("Mago");
    expect(g.state.doorsDiscard.map((c) => c.id)).toContain(velha.id);
    expect(p.hand.map((c) => c.id)).toContain(espada.id);
    expect(p.equipped.map((i) => i.id)).toEqual([elmo.id]);
    expect(r.events.some((e) => e.includes("Guerreiro"))).toBe(true);
  });
});

describe("Perdeu a Classe", () => {
  it("aberta na Porta tira a classe", () => {
    const g = setup();
    const p = g.state.players.p1;
    const k = classe("Bardo");
    p.classe = k;
    g.state.doorsDeck = [curse({ loseClass: true })];
    const r = act(g, "p1", "OPEN");
    expect(r.success).toBe(true);
    expect(p.classe).toBeUndefined();
    expect(g.state.doorsDiscard.map((c) => c.id)).toContain(k.id);
  });

  it("lancada em alguem tira a classe do alvo", () => {
    const g = setup();
    const p2 = g.state.players.p2;
    const k = classe("Bardo");
    p2.classe = k;
    const id = give(g, "p1", curse({ loseClass: true }));
    const r = act(g, "p1", "PLAY", { cardId: id, target: "@p2" });
    expect(r.success).toBe(true);
    expect(p2.classe).toBeUndefined();
    expect(g.state.doorsDiscard.map((c) => c.id)).toContain(k.id);
    // The Mestre names the class lost (it said "Adeus, ?" before)
    const mestre = r.events.filter((e) => e.startsWith("Mestre: ")).join(" ");
    expect(mestre).toContain("Bardo");
    expect(mestre).not.toContain("?");
  });

  it("sem classe nada acontece", () => {
    const g = setup();
    const before = g.state.doorsDiscard.length;
    const id = give(g, "p1", curse({ loseClass: true }));
    const r = act(g, "p1", "PLAY", { cardId: id, target: "@p2" });
    expect(r.success).toBe(true);
    expect(g.state.players.p2.classe).toBeUndefined();
    expect(g.state.doorsDiscard.length).toBe(before + 1); // so a maldicao
  });
});

describe("classe revelada na Porta", () => {
  it("vai para a mao, fase OPTIONAL_TROUBLE, sem combate", () => {
    const g = setup();
    const k = classe("Clérigo");
    g.state.doorsDeck = [k];
    const r = act(g, "p1", "OPEN");
    expect(r.success).toBe(true);
    expect(g.state.players.p1.hand.map((c) => c.id)).toContain(k.id);
    expect(g.state.phase).toBe("OPTIONAL_TROUBLE");
    expect(g.state.fight).toBeFalsy();
    expect(g.state.doorsDiscard.map((c) => c.id)).not.toContain(k.id);
  });
});
