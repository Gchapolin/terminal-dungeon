import { describe, it, expect, vi, afterEach } from "vitest";
import { Game } from "./game.js";
import { loadDecksFromDir } from "../shared/deck-loader.js";
import type { LoadedDeck } from "../shared/deck-loader.js";
import type { Card, DeckKind, ItemCard } from "../shared/types.js";

let seq = 0;
const nextId = (p: string) => `${p}${++seq}`;
const monster = (level: number): Card =>
  ({ id: nextId("M"), tier: 1, type: "monster", name: "Monstro", level, treasures: 1, reward: "", text: "" }) as Card;
const item = (bonus: number): ItemCard =>
  ({ id: nextId("I"), tier: 1, type: "item", name: "Item", bonus, text: "" }) as ItemCard;
const inst = (fields: object, effect = ""): Card =>
  ({ id: nextId("P"), tier: 1, type: "inst", name: "Instantanea", effect, ...fields }) as Card;
const levelup = (fields: object = {}): Card =>
  ({ id: nextId("L"), tier: 1, type: "levelup", name: "Suba", effect: "", ...fields }) as Card;
const curse = (fields: object): Card =>
  ({ id: nextId("C"), tier: 1, type: "curse", name: "Maldicao", effect: "", ...fields }) as Card;
const event = (fields: object): Card =>
  ({ id: nextId("E"), tier: 1, type: "event", name: "Evento", effect: "", ...fields }) as Card;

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

// p1 abre uma porta que revela exatamente `card`
function open(g: Game, card: Card) {
  g.state.doorsDeck = [card];
  return act(g, "p1", "OPEN");
}

function give(g: Game, playerId: string, card: Card): string {
  g.state.players[playerId].hand.push(card);
  return card.id;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("cartas instantaneas em combate", () => {
  it("bonus +N soma so ao lado de quem luta", () => {
    const g = setup();
    open(g, monster(2)); // p1 tem poder 1
    act(g, "p1", "PLAY", { cardId: give(g, "p1", inst({ bonus: 2 }, "Use in combat: +2 to your side.")) });
    expect(act(g, "p1", "FIGHT").success).toBe(true);
  });

  it("bonus jogado por outro jogador ajuda o atacante", () => {
    const g = setup();
    open(g, monster(2));
    act(g, "p2", "PLAY", { cardId: give(g, "p2", inst({ bonus: 2 }, "Use in combat: +2 to your side.")) });
    expect(act(g, "p1", "FIGHT").success).toBe(true);
  });

  it("carta que enfraquece o monstro reduz o poder dele", () => {
    const g = setup();
    open(g, monster(2));
    act(g, "p1", "PLAY", { cardId: give(g, "p1", inst({ monster: -2 }, "Use in combat: Monster gets -2.")) });
    expect(act(g, "p1", "FIGHT").success).toBe(true);
  });

  it("fuga automatica encerra o combate sem morte", () => {
    const g = setup();
    g.state.players.p1.equipped.push(item(3));
    open(g, monster(10));
    expect(act(g, "p1", "PLAY", { cardId: give(g, "p1", inst({ escape: true })) }).success).toBe(true);
    expect(g.state.fight).toBeUndefined();
    expect(g.state.phase).toBe("END_TURN");
    expect(g.state.players.p1.equipped).toHaveLength(1);
  });

  it("so o atacante usa a fuga automatica", () => {
    const g = setup();
    open(g, monster(10));
    expect(act(g, "p2", "PLAY", { cardId: give(g, "p2", inst({ escape: true })) }).success).toBe(false);
    expect(g.state.phase).toBe("FIGHT");
  });

  it("vitoria automatica vale para monstro dentro do limite", () => {
    const g = setup();
    open(g, monster(10));
    expect(act(g, "p1", "PLAY", { cardId: give(g, "p1", inst({ winUpTo: 12 })) }).success).toBe(true);
    expect(g.state.players.p1.level).toBe(2);
    expect(g.state.phase).toBe("END_TURN");
  });

  it("vitoria automatica e recusada acima do limite e a carta fica na mao", () => {
    const g = setup();
    open(g, monster(13));
    const cardId = give(g, "p1", inst({ winUpTo: 12 }));
    expect(act(g, "p1", "PLAY", { cardId }).success).toBe(false);
    expect(g.state.players.p1.hand.map((c) => c.id)).toContain(cardId);
  });
});

describe("mod", () => {
  it("sem carta e recusado", () => {
    const g = setup();
    open(g, monster(20));
    expect(act(g, "p1", "MOD", { value: -100 }).success).toBe(false);
  });

  it("usa o valor da carta, nao o enviado pelo cliente", () => {
    const g = setup();
    open(g, monster(4));
    const cardId = give(g, "p2", inst({ monster: -2 }));
    expect(act(g, "p2", "MOD", { cardId, value: -100 }).success).toBe(true);
    expect(g.state.fight!.modifiers).toBe(-2);
    expect(g.state.players.p2.hand).toHaveLength(0);
  });

  it("aceita so um modificador por monstro", () => {
    const g = setup();
    open(g, monster(4));
    act(g, "p2", "MOD", { cardId: give(g, "p2", inst({ monster: -2 })) });
    expect(act(g, "p1", "MOD", { cardId: give(g, "p1", inst({ monster: -2 })) }).success).toBe(false);
  });
});

describe("fases e turnos", () => {
  it("nao deixa encerrar o turno no meio do combate", () => {
    const g = setup();
    open(g, monster(20));
    expect(act(g, "p1", "END").success).toBe(false);
    expect(g.state.phase).toBe("FIGHT");
  });

  it("nao deixa encerrar o turno sem abrir a porta", () => {
    const g = setup();
    expect(act(g, "p1", "END").success).toBe(false);
    expect(g.state.activePlayer).toBe("p1");
  });

  it("so o atacante resolve o combate", () => {
    const g = setup();
    open(g, monster(1));
    expect(act(g, "p2", "FIGHT").success).toBe(false);
  });

  it("so o atacante pode fugir", () => {
    const g = setup();
    g.state.players.p2.equipped.push(item(3));
    open(g, monster(20));
    vi.spyOn(Math, "random").mockReturnValue(0); // rolagem 1: fuga falha
    expect(act(g, "p2", "FLEE").success).toBe(false);
    expect(g.state.players.p2.equipped).toHaveLength(1);
    expect(g.state.phase).toBe("FIGHT");
  });
});

describe("ajuda", () => {
  it("o poder do ajudante so conta depois do accept", () => {
    const g = setup();
    g.state.players.p2.equipped.push(item(5));
    open(g, monster(3));
    act(g, "p2", "HELP", { offer: "1 tesouro" });
    expect(act(g, "p1", "FIGHT").success).toBe(false);
    act(g, "p1", "ACCEPT");
    expect(act(g, "p1", "FIGHT").success).toBe(true);
  });
});

describe("niveis e vitoria", () => {
  it("carta de subir nivel usa a quantidade da carta", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    give(g, "p1", levelup({ levels: 2 }));
    act(g, "p1", "LEVELUP");
    expect(g.state.players.p1.level).toBe(5);
  });

  it("nivel nao passa do maximo e chegar nele vence na hora", () => {
    const g = setup();
    g.state.players.p1.level = g.state.maxLevel - 1;
    give(g, "p1", levelup({ levels: 2 }));
    act(g, "p1", "LEVELUP");
    expect(g.state.players.p1.level).toBe(g.state.maxLevel);
    expect(g.state.phase).toBe("LOBBY");
  });

  it("vencer o combate no penultimo nivel encerra o jogo", () => {
    const g = setup();
    g.state.players.p1.level = g.state.maxLevel - 1;
    open(g, monster(1));
    act(g, "p1", "FIGHT");
    expect(g.state.players.p1.level).toBe(g.state.maxLevel);
    expect(g.state.phase).toBe("LOBBY");
  });

  it("depois do fim do jogo nenhuma acao e aceita", () => {
    const g = setup();
    g.state.players.p1.level = g.state.maxLevel - 1;
    open(g, monster(1));
    act(g, "p1", "FIGHT");
    expect(act(g, "p1", "END").success).toBe(false);
    expect(act(g, "p2", "EQUIP", { cardId: give(g, "p2", item(1)) }).success).toBe(false);
  });
});

describe("maldicoes e eventos", () => {
  it("maldicao tira niveis, no minimo 1", () => {
    const g = setup();
    g.state.players.p1.level = 2;
    open(g, curse({ levels: -2 }));
    expect(g.state.players.p1.level).toBe(1);
  });

  it("maldicao de item leva o melhor item equipado", () => {
    const g = setup();
    g.state.players.p1.level = 5;
    g.state.players.p1.equipped.push(item(1), item(3));
    open(g, curse({ lose: "best", levels: -2 }));
    expect(g.state.players.p1.equipped.map((i) => i.bonus)).toEqual([1]);
    expect(g.state.players.p1.level).toBe(5);
  });

  it("maldicao de item sem item equipado tira os niveis", () => {
    const g = setup();
    g.state.players.p1.level = 5;
    open(g, curse({ lose: "best", levels: -2 }));
    expect(g.state.players.p1.level).toBe(3);
  });

  it("maldicao pode levar todos os itens", () => {
    const g = setup();
    g.state.players.p1.equipped.push(item(1), item(3));
    open(g, curse({ lose: "all" }));
    expect(g.state.players.p1.equipped).toHaveLength(0);
  });

  it("maldicao de combate reduz o poder no proximo combate", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, curse({ combat: -2 }));
    act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(2)) });
    expect(g.state.fight!.playerPower).toBe(1);
  });

  it("evento sobe nivel e compra tesouros", () => {
    const g = setup();
    open(g, event({ levels: 1, treasures: 2 }));
    expect(g.state.players.p1.level).toBe(2);
    expect(g.state.players.p1.hand).toHaveLength(2);
  });
});

describe("baralhos e descarte", () => {
  it("quando o baralho de portas acaba, o descarte e embaralhado de volta", () => {
    const g = setup();
    const m = monster(1);
    g.state.doorsDeck = [];
    g.state.doorsDiscard = [m];
    act(g, "p1", "OPEN");
    expect(g.state.fight?.monster.id).toBe(m.id);
  });

  it("recompensa do combate usa o descarte de tesouros quando o baralho acaba", () => {
    const g = setup();
    open(g, monster(1));
    g.state.treasuresDeck = [];
    g.state.treasuresDiscard = [item(2)];
    act(g, "p1", "FIGHT");
    expect(g.state.players.p1.hand).toHaveLength(1);
  });

  it("descartar uma maldicao manda para o descarte de portas", () => {
    const g = setup();
    const cardId = give(g, "p1", curse({}));
    act(g, "p1", "DISCARD", { cardId });
    expect(g.state.doorsDiscard.map((c) => c.id)).toContain(cardId);
  });
});

describe("cartas dos baralhos", () => {
  // Sem mecanica possivel nesta versao: nao ha classes nem itens amaldicoados
  const semEfeito = ["D106", "D121"];
  const all = [
    ...loadDecksFromDir("./decks/doors", "doors").values(),
    ...loadDecksFromDir("./decks/treasures", "treasures").values(),
  ].flatMap((d) => d.cards) as any[];

  it("toda instantanea, maldicao e evento tem efeito estruturado", () => {
    const missing = all.filter((c) => {
      if (semEfeito.some((id) => c.id === id || c.id.startsWith(`${id}-`))) return false;
      if (c.type === "inst") return !(c.bonus || c.monster || c.escape || c.winUpTo);
      if (c.type === "curse") return !(c.levels || c.lose || c.combat);
      if (c.type === "event") return !(c.levels || c.treasures);
      return false;
    });
    expect(missing.map((c) => c.id)).toEqual([]);
  });
});
