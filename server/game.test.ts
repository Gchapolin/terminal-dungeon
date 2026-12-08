import { describe, it, expect, vi, afterEach } from "vitest";
import { Game } from "./game.js";
import { loadDecksFromDir } from "../shared/deck-loader.js";
import type { LoadedDeck } from "../shared/deck-loader.js";
import type { Card, DeckKind, ItemCard } from "../shared/types.js";

// The monster rolls first: every pair of d20s gives the monster 20 and the player 1, so each flee fails
const monstroVenceOsDados = () => {
  let i = 0;
  return vi.spyOn(Math, "random").mockImplementation(() => (i++ % 2 ? 0 : 0.99));
};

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

function setup(ids = ["p1", "p2"]): Game {
  const g = new Game(
    ids,
    new Map(ids.map((id) => [id, id])),
    loaded("doors", Array.from({ length: 30 }, () => monster(1))),
    loaded("treasures", Array.from({ length: 30 }, () => item(1))),
    undefined,
    { janelaMs: 0 } // sem janela de combate: a janela tem testes proprios em game.combate.test.ts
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
    monstroVenceOsDados();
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

  it("maldicao de combate fica no jogador, com o nome, ate o proximo combate", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, curse({ name: "Maldição da Fraqueza", combat: -2 }));
    expect(g.state.players.p1.maldicoes).toEqual([{ nome: "Maldição da Fraqueza", combate: -2 }]);
    act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(2)) });
    expect(g.state.players.p1.maldicoes).toBeUndefined();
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
    open(g, monster(0)); // 1 contra 1 seria empate, que agora vai para o d20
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
  // Sem mecanica possivel nesta versao: ainda nao ha classes
  const semEfeito = ["D121"];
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

describe("combate perdido", () => {
  it("diz que resta fugir, sem oferecer aceitar a penalidade", () => {
    const g = setup();
    open(g, monster(5));
    const r = act(g, "p1", "FIGHT");
    expect(r.success).toBe(false);
    const texto = r.events.join(" ");
    expect(texto).not.toContain("aceitar a penalidade");
    expect(texto).toContain("flee");
  });

  it("avisa que falhar a fuga custa Niveis pela diferenca, sem dizer que sempre mata", () => {
    const g = setup();
    open(g, monster(5));
    const texto = act(g, "p1", "FIGHT").events.join(" ");
    expect(texto).toMatch(/diferen[cç]a/);
    expect(texto).not.toMatch(/falhar é morte|mata se falhar/);
    expect(texto).not.toContain("penalidade");
  });
});

describe("fuga e morte", () => {
  const fleeFails = (g: Game) => {
    monstroVenceOsDados();
    return act(g, "p1", "FLEE");
  };

  it("fuga que falha mata e nao anuncia a penalidade do monstro", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    g.state.players.p1.equipped.push(item(2));
    open(g, { ...monster(20), penalty: "Perca 2 Niveis" } as Card);
    const texto = fleeFails(g).events.join(" ");
    expect(texto).not.toContain("Perca 2 Niveis");
    expect(texto).toContain("morreu");
    expect(texto).toContain("3 cartas de Tesouro");
    expect(g.state.players.p1.level).toBe(1); // morte zera o personagem
    expect(g.state.players.p1.equipped).toHaveLength(0);
    expect(g.state.players.p1.isDead).toBe(true);
  });

  it("quem morreu volta no proprio turno com 3 Tesouros", () => {
    const g = setup();
    open(g, monster(20));
    fleeFails(g);
    act(g, "p1", "END");
    expect(g.state.players.p1.hand).toHaveLength(0);
    g.state.phase = "END_TURN";
    const r = act(g, "p2", "END");
    const hand = g.state.players.p1.hand;
    expect(hand.filter((c) => c.type === "monster")).toHaveLength(0);
    expect(hand.filter((c) => c.type === "item")).toHaveLength(3);
    expect(g.state.players.p1.isDead).toBe(false);
    expect(r.events.join(" ")).toContain("comprou 3 carta(s) de Tesouro");
  });

  it("sem cartas suficientes no baralho, recebe o que houver", () => {
    const g = setup();
    open(g, monster(20));
    fleeFails(g);
    act(g, "p1", "END");
    g.state.treasuresDeck = [item(1)];
    g.state.treasuresDiscard = [];
    g.state.phase = "END_TURN";
    act(g, "p2", "END");
    expect(g.state.players.p1.hand.filter((c) => c.type === "item")).toHaveLength(1);
    expect(g.state.players.p1.isDead).toBe(false);
  });
});

describe("recompensa", () => {
  // monstro de nivel 0: 1 contra 1 seria empate, que agora vai para o d20
  it("o numero de niveis vem do texto da recompensa do monstro", () => {
    const g = setup();
    open(g, { ...monster(0), reward: "+2 Níveis" } as Card);
    act(g, "p1", "FIGHT");
    expect(g.state.players.p1.level).toBe(3);
  });

  it("recompensa sem numero vale 1 nivel", () => {
    const g = setup();
    open(g, { ...monster(0), reward: "Glória" } as Card);
    act(g, "p1", "FIGHT");
    expect(g.state.players.p1.level).toBe(2);
  });
});

describe("procurar encrenca", () => {
  it("depois de combater, diz que ja combateu em vez de falar da fase", () => {
    const g = setup();
    open(g, monster(1));
    act(g, "p1", "FIGHT");
    const r = act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(1)) });
    expect(r.error).toBe("Você já combateu neste turno.");
  });

  it("na fase errada explica em portugues quando pode", () => {
    const g = setup();
    const r = act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(1)) });
    expect(r.error).toContain("Procurar Encrenca");
    expect(r.error).not.toContain("OPTIONAL_TROUBLE");
  });

  it("se o jogador ja vence, o combate se resolve sozinho", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, curse({}));
    const r = act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(2)) });
    expect(r.success).toBe(true);
    expect(g.state.fight).toBeUndefined();
    expect(g.state.phase).toBe("END_TURN");
    expect(g.state.players.p1.level).toBe(4);
  });

  it("se o monstro e mais forte, o combate fica aberto", () => {
    const g = setup();
    open(g, curse({}));
    act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(5)) });
    expect(g.state.phase).toBe("FIGHT");
    expect(g.state.players.p1.level).toBe(1);
  });
});

describe("play por tipo de carta", () => {
  it("item manda usar equip", () => {
    const g = setup();
    expect(act(g, "p1", "PLAY", { cardId: give(g, "p1", item(1)) }).error).toContain("equip <n>");
  });

  it("subir de nivel manda usar levelup", () => {
    const g = setup();
    const error = act(g, "p1", "PLAY", { cardId: give(g, "p1", levelup()) }).error;
    expect(error).toContain("levelup");
    expect(error).not.toContain("equip");
  });

  it("monstro manda usar provoke", () => {
    const g = setup();
    expect(act(g, "p1", "PLAY", { cardId: give(g, "p1", monster(1)) }).error).toContain("provoke <n>");
  });
});

describe("jogar eventos e maldicoes da mao", () => {
  it("evento no proprio turno aplica o efeito e vai para o descarte de portas", () => {
    const g = setup();
    const cardId = give(g, "p1", event({ name: "Festa", effect: "+1 Nível", levels: 1 }));
    const r = act(g, "p1", "PLAY", { cardId });
    expect(r.success).toBe(true);
    expect(r.events[0]).toBe("@you jogou Festa: +1 Nível");
    expect(g.state.players.p1.level).toBe(2);
    expect(g.state.players.p1.hand).toHaveLength(0);
    expect(g.state.doorsDiscard.map((c) => c.id)).toContain(cardId);
  });

  it("evento fora do proprio turno e recusado", () => {
    const g = setup();
    const cardId = give(g, "p2", event({ levels: 1 }));
    expect(act(g, "p2", "PLAY", { cardId }).success).toBe(false);
    expect(g.state.players.p2.level).toBe(1);
  });

  it("evento durante combate e recusado", () => {
    const g = setup();
    open(g, monster(20));
    const cardId = give(g, "p1", event({ levels: 1 }));
    expect(act(g, "p1", "PLAY", { cardId }).success).toBe(false);
    expect(g.state.players.p1.hand.map((c) => c.id)).toContain(cardId);
  });

  it("maldicao sem alvo ou com alvo desconhecido e recusada", () => {
    const g = setup();
    const cardId = give(g, "p1", curse({ levels: -1 }));
    const msg = "Diga em quem lançar a maldição: play <n> @jogador.";
    expect(act(g, "p1", "PLAY", { cardId }).error).toBe(msg);
    expect(act(g, "p1", "PLAY", { cardId, target: "@ninguem" }).error).toBe(msg);
    expect(g.state.players.p1.hand.map((c) => c.id)).toContain(cardId);
  });

  it("maldicao atinge o alvo, em qualquer momento, e vai para o descarte", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, monster(20)); // turno de p1, em combate
    const cardId = give(g, "p2", curse({ name: "Pato", effect: "-1 Nível", levels: -1 }));
    const r = act(g, "p2", "PLAY", { cardId, target: "@P1" });
    expect(r.success).toBe(true);
    expect(r.events[0]).toBe("@you lançou Pato em @p1: -1 Nível");
    expect(g.state.players.p1.level).toBe(2);
    expect(g.state.doorsDiscard.map((c) => c.id)).toContain(cardId);
  });

  it("maldicao pode ser lancada em si mesmo, sem @", () => {
    const g = setup();
    g.state.players.p2.level = 3;
    act(g, "p2", "PLAY", { cardId: give(g, "p2", curse({ levels: -1 })), target: "p2" });
    expect(g.state.players.p2.level).toBe(2);
  });
});

describe("limite de cartas no fim do turno", () => {
  const fill = (g: Game, id: string, n: number) => {
    for (let i = 0; i < n; i++) give(g, id, i % 2 ? item(1) : monster(1));
  };

  it("quem tem o menor nivel descarta o excesso", () => {
    const g = setup();
    open(g, curse({}));
    fill(g, "p1", 7);
    const antes = g.state.players.p1.hand.map((c) => c.id);
    expect(act(g, "p1", "END").success).toBe(false);
    const r = act(g, "p1", "END");
    expect(g.state.players.p1.hand).toHaveLength(5);
    expect(g.state.players.p2.hand).toHaveLength(0);
    const descartadas = [...g.state.doorsDiscard, ...g.state.treasuresDiscard].map((c) => c.id);
    expect(antes.filter((id) => descartadas.includes(id))).toHaveLength(2);
    expect(r.events.join(" ")).toContain("descartou 2 carta(s)");
  });

  it("quem tem nivel maior doa ao jogador de menor nivel", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, curse({}));
    fill(g, "p1", 7);
    const antes = g.state.players.p1.hand.map((c) => c.id);
    act(g, "p1", "END");
    act(g, "p1", "END");
    expect(g.state.players.p2.hand).toHaveLength(2);
    expect(g.state.players.p2.hand.every((c) => antes.includes(c.id))).toBe(true);
  });

  it("empate no menor nivel vai para o proximo jogador na ordem do turno", () => {
    const g = setup(["p1", "p2", "p3"]);
    g.state.players.p2.level = 5;
    g.state.activePlayer = "p2";
    g.state.currentTurnIndex = 1;
    g.state.phase = "END_TURN";
    fill(g, "p2", 6);
    act(g, "p2", "END");
    act(g, "p2", "END");
    expect(g.state.players.p3.hand).toHaveLength(1);
    expect(g.state.players.p1.hand).toHaveLength(0);
  });
});

describe("Mestre", () => {
  const falas = (events: string[]) => events.filter((e) => e.startsWith("Mestre: "));

  it("narra a porta que revela um monstro", () => {
    const g = setup();
    const card = { ...monster(5), name: "Ogro de Teste" } as Card;
    expect(falas(open(g, card).events).join(" ")).toContain("Ogro de Teste");
  });

  it("narra maldicao e evento da porta", () => {
    const g = setup();
    expect(falas(open(g, curse({ name: "Praga" })).events).join(" ")).toContain("Praga");
  });

  it("ao provocar um monstro que perde, diz que o combate se resolve sem fight e o que falta", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, curse({}));
    const texto = falas(act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(2)) }).events).join(" ");
    expect(texto).toContain("fight");
    expect(texto).toContain("end");
  });

  it("ao provocar um monstro mais forte, sugere instantaneas ou fuga", () => {
    const g = setup();
    open(g, curse({}));
    const texto = falas(act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(5)) }).events).join(" ");
    expect(texto).toContain("flee");
    expect(texto).toContain("play <n>");
  });

  it("no combate perdido, as opcoes vem do Mestre", () => {
    const g = setup();
    open(g, monster(5));
    const r = act(g, "p1", "FIGHT");
    expect(falas(r.events).join(" ")).toContain("flee");
  });

  it("narra fuga, fim do turno e volta dos mortos", () => {
    const g = setup();
    open(g, monster(5));
    monstroVenceOsDados();
    expect(falas(act(g, "p1", "FLEE").events)).toHaveLength(1);
    expect(falas(act(g, "p1", "END").events).join(" ")).toContain("p2");
    g.state.doorsDeck = [curse({})];
    act(g, "p2", "OPEN");
    g.state.doorsDeck = Array.from({ length: 8 }, () => monster(1));
    const volta = act(g, "p2", "END").events;
    expect(falas(volta).length).toBeGreaterThanOrEqual(2);
  });

  it("narra maldicao lancada e evento jogado da mao", () => {
    const g = setup();
    const lancada = act(g, "p1", "PLAY", { cardId: give(g, "p1", curse({ name: "Praga", levels: -1 })), target: "p2" });
    expect(falas(lancada.events).join(" ")).toContain("p2");
    const jogado = act(g, "p1", "PLAY", { cardId: give(g, "p1", event({ name: "Festa", levels: 1 })) });
    expect(falas(jogado.events).join(" ")).toContain("Festa");
  });

  it("quem vence o jogo ganha a fala de vitoria, sem mandar encerrar o turno", () => {
    const g = setup();
    g.state.players.p1.level = g.state.maxLevel - 1;
    g.state.players.p1.equipped = [item(5)];
    const texto = falas(open(g, monster(1)).events.concat(act(g, "p1", "FIGHT").events)).join(" ");
    expect(texto).toMatch(/vence o jogo|vitória/i);
    expect(texto).not.toContain("end");
  });
});

describe("carta da Porta na mesa", () => {
  it("guarda a carta revelada e conta cada Porta aberta", () => {
    const g = setup();
    const maldicao = curse({ levels: -1 });
    open(g, maldicao);
    expect(g.state.ultimaPorta).toEqual({ vez: 1, carta: maldicao });
    act(g, "p1", "END");
    const m = monster(1);
    g.state.doorsDeck = [m];
    act(g, "p2", "OPEN");
    expect(g.state.ultimaPorta).toEqual({ vez: 2, carta: m });
  });
});
