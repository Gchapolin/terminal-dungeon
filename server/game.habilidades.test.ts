import { describe, it, expect, vi, afterEach } from "vitest";
import { Game } from "./game.js";
import type { GameResult } from "./game.js";
import { calculatePower } from "../shared/utils.js";
import type { LoadedDeck } from "../shared/deck-loader.js";
import type { Card, ClassCard, ClassName, DeckKind, FightState, ItemCard, MonsterCard } from "../shared/types.js";

// The Mestre's line names the moment, so a test can tell which narration happened.
vi.mock("./mestre.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./mestre.js")>()),
  narrar: (momento: string) => `Mestre: <${momento}>`,
}));

let seq = 0;
const nextId = (p: string) => `${p}${++seq}`;
const monster = (level: number, fields: object = {}): MonsterCard =>
  ({ id: nextId("M"), tier: 1, type: "monster", name: "Monstro", level, treasures: 1, reward: "", text: "", ...fields }) as MonsterCard;
const item = (bonus: number): ItemCard =>
  ({ id: nextId("I"), tier: 1, type: "item", name: `Item +${bonus}`, bonus, slot: "acessorio", text: "" }) as ItemCard;
const curse = (fields: object = {}): Card =>
  ({ id: nextId("C"), tier: 1, type: "curse", name: "Maldicao", effect: "", ...fields }) as Card;
// The monster rolls first: every pair of d20s gives the monster 20 and the player 1, so each flee fails
const monstroVenceOsDados = () => {
  let i = 0;
  return vi.spyOn(Math, "random").mockImplementation(() => (i++ % 2 ? 0 : 0.99));
};
const classe = (name: ClassName): ClassCard => ({ id: nextId("K"), tier: 1, type: "class", name, text: "" });

function loaded(kind: DeckKind, cards: Card[]): LoadedDeck {
  return {
    definition: { kind, id: kind, name: kind, version: 1, language: "pt", cards } as any,
    cards,
    cardsByTier: new Map([[1, cards], [2, []], [3, []]]),
  };
}

function setup(opts: { janelaMs?: number } = {}): Game {
  const ids = ["p1", "p2"];
  const g = new Game(
    ids,
    new Map(ids.map((id) => [id, id])),
    loaded("doors", Array.from({ length: 30 }, () => monster(1))),
    loaded("treasures", Array.from({ length: 30 }, () => item(1))),
    undefined,
    opts
  );
  for (const id of ids) g.state.players[id].hand = [];
  return g;
}

const act = (g: Game, playerId: string, kind: string, extra: object = {}) =>
  g.processAction({ playerId, kind, ...extra });
const hab = (g: Game, playerId: string, cardIds: string[] = [], target?: string) =>
  act(g, playerId, "HAB", { cardIds, target });
const give = (g: Game, playerId: string, card: Card): string => {
  g.state.players[playerId].hand.push(card);
  return card.id;
};
const cartas = (g: Game, playerId: string, n: number) => Array.from({ length: n }, () => give(g, playerId, item(1)));
const comClasse = (g: Game, playerId: string, name: ClassName) => {
  g.state.players[playerId].classe = classe(name);
};
// p1 abre uma porta que revela exatamente `card`
function open(g: Game, card: Card) {
  g.state.doorsDeck = [card];
  return act(g, "p1", "OPEN");
}
const placar = (g: Game): { jogador: number; monstro: number } => g["placar"](g.state.fight!);
const mao = (g: Game, playerId: string) => g.state.players[playerId].hand.map((c) => c.id);
const narrou = (r: GameResult) => r.events.includes("Mestre: <habilidade>");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("hab: validacao comum", () => {
  it("sem classe da erro e a carta fica na mao", () => {
    const g = setup();
    open(g, monster(10));
    const [a] = cartas(g, "p1", 1);
    expect(hab(g, "p1", [a]).success).toBe(false);
    expect(mao(g, "p1")).toEqual([a]);
  });

  it("classe passiva nao tem hab", () => {
    const g = setup();
    comClasse(g, "p1", "Cavaleiro");
    open(g, monster(10));
    expect(hab(g, "p1").success).toBe(false);
  });

  it("a mesma carta repetida da erro e nada e descartado (foco 5)", () => {
    const g = setup();
    comClasse(g, "p1", "Guerreiro");
    open(g, monster(10));
    const [a] = cartas(g, "p1", 1);
    const antes = g.state.fight!.playerPower;
    expect(hab(g, "p1", [a, a]).success).toBe(false);
    expect(mao(g, "p1")).toEqual([a]);
    expect(g.state.fight!.playerPower).toBe(antes);
    expect(g.state.players.p1.usosCombate).toEqual([]);
  });

  it("carta fora da mao da erro e nada e descartado", () => {
    const g = setup();
    comClasse(g, "p1", "Guerreiro");
    open(g, monster(10));
    const [a] = cartas(g, "p1", 1);
    expect(hab(g, "p1", [a, "X999"]).success).toBe(false);
    expect(mao(g, "p1")).toEqual([a]);
  });

  it("segundo uso no mesmo combate da erro", () => {
    const g = setup();
    comClasse(g, "p1", "Guerreiro");
    open(g, monster(10));
    expect(hab(g, "p1", cartas(g, "p1", 1)).success).toBe(true);
    const [b] = cartas(g, "p1", 1);
    expect(hab(g, "p1", [b]).success).toBe(false);
    expect(mao(g, "p1")).toEqual([b]);
  });

  it("segundo uso no mesmo turno da erro", () => {
    const g = setup();
    comClasse(g, "p1", "Patrulheiro");
    expect(hab(g, "p1").success).toBe(true);
    expect(hab(g, "p1").success).toBe(false);
  });
});

describe("Guerreiro: Furia", () => {
  it("no proprio combate, +1 por carta descartada, e o Mestre narra", () => {
    const g = setup();
    comClasse(g, "p1", "Guerreiro");
    open(g, monster(10));
    const ids = cartas(g, "p1", 3);
    const antes = g.state.fight!.playerPower;
    const r = hab(g, "p1", ids);
    expect(r.success).toBe(true);
    expect(g.state.fight!.playerPower).toBe(antes + 3);
    expect(mao(g, "p1")).toEqual([]);
    expect(g.state.treasuresDiscard.map((c) => c.id)).toEqual(expect.arrayContaining(ids));
    expect(narrou(r)).toBe(true);
  });

  it("mais de 3 cartas da erro", () => {
    const g = setup();
    comClasse(g, "p1", "Guerreiro");
    open(g, monster(10));
    expect(hab(g, "p1", cartas(g, "p1", 4)).success).toBe(false);
    expect(mao(g, "p1")).toHaveLength(4);
  });

  it("no combate de outro jogador da erro", () => {
    const g = setup();
    comClasse(g, "p2", "Guerreiro");
    open(g, monster(10));
    expect(hab(g, "p2", cartas(g, "p2", 1)).success).toBe(false);
  });
});

describe("Ladrao", () => {
  it("Golpe: p2 no combate de p1 tira 2 do placar e zera passaram", () => {
    const g = setup();
    comClasse(g, "p2", "Ladrão");
    open(g, monster(10));
    g.state.fight!.passaram = ["p2"];
    const antes = placar(g).jogador;
    const r = hab(g, "p2", cartas(g, "p2", 1));
    expect(r.success).toBe(true);
    expect(placar(g).jogador).toBe(antes - 2);
    expect(g.state.fight!.passaram).toEqual([]);
    expect(mao(g, "p2")).toEqual([]);
    expect(narrou(r)).toBe(true);
  });

  it("Golpe no proprio combate da erro", () => {
    const g = setup();
    comClasse(g, "p1", "Ladrão");
    open(g, monster(10));
    const [a] = cartas(g, "p1", 1);
    expect(hab(g, "p1", [a]).success).toBe(false);
    expect(mao(g, "p1")).toEqual([a]);
  });

  it("Furto com d6 de 4 a 6 pega o item de maior bonus entre os de +3 ou menos", () => {
    const g = setup();
    comClasse(g, "p1", "Ladrão");
    open(g, curse());
    const [i2, i3, i5] = [item(2), item(3), item(5)];
    g.state.players.p2.equipped = [i2, i3, i5];
    vi.spyOn(Math, "random").mockReturnValue(0.5); // d6 = 4
    const r = hab(g, "p1", cartas(g, "p1", 1), "@p2");
    expect(r.success).toBe(true);
    expect(mao(g, "p1")).toEqual([i3.id]);
    expect(g.state.players.p2.equipped).toEqual([i2, i5]);
    expect(narrou(r)).toBe(true);
  });

  it("Furto com d6 de 1 a 3 perde 1 Nivel e o alvo fica com tudo", () => {
    const g = setup();
    comClasse(g, "p1", "Ladrão");
    g.state.players.p1.level = 3;
    open(g, curse());
    g.state.players.p2.equipped = [item(2)];
    vi.spyOn(Math, "random").mockReturnValue(0); // d6 = 1
    expect(hab(g, "p1", cartas(g, "p1", 1), "p2").success).toBe(true);
    expect(g.state.players.p1.level).toBe(2);
    expect(g.state.players.p2.equipped).toHaveLength(1);
  });

  it("Furto sem item de +3 ou menos no alvo, ou fora do proprio turno, da erro", () => {
    const g = setup();
    comClasse(g, "p1", "Ladrão");
    comClasse(g, "p2", "Ladrão");
    open(g, curse());
    g.state.players.p2.equipped = [item(5)];
    g.state.players.p1.equipped = [item(1)];
    const [a] = cartas(g, "p1", 1);
    expect(hab(g, "p1", [a], "p2").success).toBe(false);
    expect(mao(g, "p1")).toEqual([a]);
    expect(hab(g, "p2", cartas(g, "p2", 1), "p1").success).toBe(false);
  });
});

describe("Bardo: Inspirar", () => {
  it("p2 no combate de p1 da +2 e zera passaram", () => {
    const g = setup();
    comClasse(g, "p2", "Bardo");
    open(g, monster(10));
    g.state.fight!.passaram = ["p2"];
    const antes = placar(g).jogador;
    const r = hab(g, "p2", cartas(g, "p2", 1));
    expect(r.success).toBe(true);
    expect(placar(g).jogador).toBe(antes + 2);
    expect(g.state.fight!.passaram).toEqual([]);
    expect(narrou(r)).toBe(true);
  });

  it("fora de combate da erro", () => {
    const g = setup();
    comClasse(g, "p1", "Bardo");
    open(g, curse());
    expect(hab(g, "p1", cartas(g, "p1", 1)).success).toBe(false);
  });
});

describe("Patrulheiro: Rastrear", () => {
  it("mostra o topo da Porta so para quem usou", () => {
    const g = setup();
    comClasse(g, "p1", "Patrulheiro");
    const a = monster(1);
    const b = monster(2, { name: "Dragao Secreto" });
    g.state.doorsDeck = [a, b];
    const r = hab(g, "p1");
    expect(r.success).toBe(true);
    expect(r.privateEvents?.join(" ")).toContain("Dragao Secreto");
    expect(r.events.join(" ")).not.toContain("Dragao Secreto");
    expect(g.state.players.p1.usosTurno).toContain("rastrear");
    expect(g.state.doorsDeck).toEqual([a, b]);
    expect(narrou(r)).toBe(true);
  });

  it("fundo, depois de rastrear, manda o topo para o fundo", () => {
    const g = setup();
    comClasse(g, "p1", "Patrulheiro");
    const a = monster(1);
    const b = monster(2);
    g.state.doorsDeck = [a, b];
    hab(g, "p1");
    const r = hab(g, "p1", [], "fundo");
    expect(r.success).toBe(true);
    expect(narrou(r)).toBe(true);
    expect(g.state.doorsDeck).toEqual([b, a]);
    act(g, "p1", "OPEN");
    expect(g.state.fight!.monster.id).toBe(a.id);
  });

  it("fundo sem rastrear antes, ou pela segunda vez, da erro", () => {
    const g = setup();
    comClasse(g, "p1", "Patrulheiro");
    g.state.doorsDeck = [monster(1), monster(2)];
    expect(hab(g, "p1", [], "fundo").success).toBe(false);
    hab(g, "p1");
    expect(hab(g, "p1", [], "fundo").success).toBe(true);
    expect(hab(g, "p1", [], "fundo").success).toBe(false);
  });

  it("depois de abrir a porta da erro", () => {
    const g = setup();
    comClasse(g, "p1", "Patrulheiro");
    open(g, curse());
    expect(hab(g, "p1").success).toBe(false);
  });
});

describe("Mago: Banir", () => {
  it("descarta a mao inteira, o monstro sai, compra os Tesouros e nao sobe de Nivel", () => {
    const g = setup();
    comClasse(g, "p1", "Mago");
    const m = monster(20, { treasures: 2 });
    open(g, m);
    const ids = cartas(g, "p1", 3);
    const r = hab(g, "p1");
    expect(r.success).toBe(true);
    expect(g.state.treasuresDiscard.map((c) => c.id)).toEqual(expect.arrayContaining(ids));
    expect(g.state.doorsDiscard).toContain(m);
    expect(mao(g, "p1")).toHaveLength(2);
    expect(mao(g, "p1")).not.toEqual(expect.arrayContaining([ids[0]]));
    expect(g.state.players.p1.level).toBe(1);
    expect(g.state.fight).toBeUndefined();
    expect(g.state.phase).toBe("END_TURN");
    expect(narrou(r)).toBe(true);
  });

  it("com um monstro extra na luta, compra os Tesouros dos dois", () => {
    const g = setup();
    comClasse(g, "p1", "Mago");
    open(g, monster(20, { treasures: 2 }));
    const extra = monster(1, { treasures: 1 });
    act(g, "p2", "ATRAPALHAR", { cardId: give(g, "p2", extra) });
    cartas(g, "p1", 3);
    expect(hab(g, "p1").success).toBe(true);
    expect(mao(g, "p1")).toHaveLength(3);
    expect(g.state.doorsDiscard).toContain(extra);
  });

  it("com menos de 3 cartas na mao da erro e nada e descartado", () => {
    const g = setup();
    comClasse(g, "p1", "Mago");
    open(g, monster(20));
    const ids = cartas(g, "p1", 2);
    expect(hab(g, "p1").success).toBe(false);
    expect(mao(g, "p1")).toEqual(ids);
    expect(g.state.phase).toBe("FIGHT");
  });
});

describe("Bruxo", () => {
  it("Pacto: no proprio combate, perde 1 Nivel e ganha +4", () => {
    const g = setup();
    comClasse(g, "p1", "Bruxo");
    g.state.players.p1.level = 3;
    open(g, monster(20));
    const antes = g.state.fight!.playerPower;
    const r = hab(g, "p1");
    expect(r.success).toBe(true);
    expect(g.state.players.p1.level).toBe(2);
    expect(g.state.fight!.playerPower).toBe(antes + 4);
    expect(narrou(r)).toBe(true);
  });

  it("Pacto no Nivel 1 da erro", () => {
    const g = setup();
    comClasse(g, "p1", "Bruxo");
    open(g, monster(20));
    expect(hab(g, "p1").success).toBe(false);
  });

  it("Praga: maldicao de Nivel lancada pelo Bruxo tira 1 a mais", () => {
    const g = setup();
    comClasse(g, "p1", "Bruxo");
    g.state.players.p2.level = 5;
    const r = act(g, "p1", "PLAY", { cardId: give(g, "p1", curse({ levels: -1 })), target: "p2" });
    expect(g.state.players.p2.level).toBe(3);
    expect(narrou(r)).toBe(true);

    const sem = setup();
    sem.state.players.p2.level = 5;
    act(sem, "p1", "PLAY", { cardId: give(sem, "p1", curse({ levels: -1 })), target: "p2" });
    expect(sem.state.players.p2.level).toBe(4);
  });

  it("Praga nao vale quando a maldicao leva o item em vez dos Niveis", () => {
    const g = setup();
    comClasse(g, "p1", "Bruxo");
    g.state.players.p2.level = 5;
    g.state.players.p2.equipped = [item(2)];
    const r = act(g, "p1", "PLAY", { cardId: give(g, "p1", curse({ lose: "best", levels: -1 })), target: "p2" });
    expect(g.state.players.p2.level).toBe(5);
    expect(g.state.players.p2.equipped).toEqual([]);
    expect(narrou(r)).toBe(false);
  });
});

describe("Clerigo: Expulsar mortos-vivos", () => {
  it("contra morto-vivo, +3 por carta", () => {
    const g = setup();
    comClasse(g, "p1", "Clérigo");
    open(g, monster(20, { tags: ["morto-vivo"] }));
    const antes = g.state.fight!.playerPower;
    const r = hab(g, "p1", cartas(g, "p1", 2));
    expect(r.success).toBe(true);
    expect(g.state.fight!.playerPower).toBe(antes + 6);
    expect(narrou(r)).toBe(true);
  });

  it("contra monstro que nao e morto-vivo da erro", () => {
    const g = setup();
    comClasse(g, "p1", "Clérigo");
    open(g, monster(20));
    const [a] = cartas(g, "p1", 1);
    expect(hab(g, "p1", [a]).success).toBe(false);
    expect(mao(g, "p1")).toEqual([a]);
  });
});

// Os testes abaixo passam pelo fluxo real e dependem dos ganchos em startFight,
// morrer e handleEnd, que o controlador liga depois da Tarefa 8.
describe("passivas e usos zerados (aguardando ligacao)", () => {
  it("Cacador ganha +3 so no combate que ele provocou", () => {
    const g = setup();
    comClasse(g, "p1", "Caçador");
    open(g, curse());
    act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(20)) });
    expect(g.state.fight!.playerPower).toBe(calculatePower(g.state.players.p1) + 3);

    const aberta = setup();
    comClasse(aberta, "p1", "Caçador");
    open(aberta, monster(20));
    expect(aberta.state.fight!.playerPower).toBe(calculatePower(aberta.state.players.p1));
  });

  it("Xama ganha +3 quando e o menor Nivel, empate incluido", () => {
    const g = setup();
    comClasse(g, "p1", "Xamã");
    open(g, monster(20));
    expect(g.state.fight!.playerPower).toBe(calculatePower(g.state.players.p1) + 3);

    const maior = setup();
    comClasse(maior, "p1", "Xamã");
    maior.state.players.p1.level = 2;
    open(maior, monster(20));
    expect(maior.state.fight!.playerPower).toBe(calculatePower(maior.state.players.p1));
  });

  it("Cavaleiro morre e mantem os 2 itens de maior bonus", () => {
    const g = setup({ janelaMs: 0 });
    comClasse(g, "p1", "Cavaleiro");
    const [i1, i4, i2] = [item(1), item(4), item(2)];
    g.state.players.p1.equipped = [i1, i4, i2];
    open(g, monster(20));
    act(g, "p1", "FIGHT");
    monstroVenceOsDados();
    act(g, "p1", "FLEE");
    expect(g.state.players.p1.isDead).toBe(true);
    expect(g.state.players.p1.equipped).toEqual([i4, i2]);
    expect(g.state.treasuresDiscard).toContain(i1);
  });

  it("novo combate zera usosCombate de todos", () => {
    const g = setup();
    g.state.players.p1.usosCombate = ["furia"];
    g.state.players.p2.usosCombate = ["golpe"];
    open(g, monster(20));
    expect(g.state.players.p1.usosCombate).toEqual([]);
    expect(g.state.players.p2.usosCombate).toEqual([]);
  });

  it("fim do turno zera usosTurno", () => {
    const g = setup();
    comClasse(g, "p1", "Patrulheiro");
    hab(g, "p1");
    open(g, curse());
    act(g, "p1", "END");
    expect(g.state.players.p1.usosTurno).toEqual([]);
  });
});

describe("metodos dos ganchos (chamada direta)", () => {
  const luta = (fields: Partial<FightState> = {}) => ({ playerPower: 5, provocado: false, ...fields }) as FightState;

  it("passivasNoInicio: Cacador provocado e Xama de menor Nivel ganham +3 e narram", () => {
    const g = setup();
    const p1 = g.state.players.p1;
    const events: string[] = [];
    p1.classe = classe("Caçador");
    const provocada = luta({ provocado: true });
    g["passivasNoInicio"](p1, provocada, events);
    expect(provocada.playerPower).toBe(8);
    expect(events).toContain("Mestre: <habilidade>");

    const normal = luta();
    g["passivasNoInicio"](p1, normal, []);
    expect(normal.playerPower).toBe(5);

    p1.classe = classe("Xamã");
    const empate = luta();
    g["passivasNoInicio"](p1, empate, []);
    expect(empate.playerPower).toBe(8);

    p1.level = 2;
    const maior = luta();
    g["passivasNoInicio"](p1, maior, []);
    expect(maior.playerPower).toBe(5);
  });

  it("itensMantidosNaMorte: so o Cavaleiro mantem os 2 de maior bonus", () => {
    const g = setup();
    const p1 = g.state.players.p1;
    const [i1, i4, i2] = [item(1), item(4), item(2)];
    p1.equipped = [i1, i4, i2];
    expect(g["itensMantidosNaMorte"](p1)).toEqual([]);
    p1.classe = classe("Cavaleiro");
    expect(g["itensMantidosNaMorte"](p1)).toEqual([i4, i2]);
    expect(p1.equipped).toEqual([i1, i4, i2]);
  });

  it("zerarUsosDeCombate zera todos; zerarUsosDeTurno so o jogador", () => {
    const g = setup();
    const { p1, p2 } = g.state.players;
    p1.usosCombate = ["furia"];
    p2.usosCombate = ["golpe"];
    p1.usosTurno = ["rastrear"];
    p2.usosTurno = ["furto"];
    g["zerarUsosDeCombate"]();
    g["zerarUsosDeTurno"](p1);
    expect([p1.usosCombate, p2.usosCombate, p1.usosTurno, p2.usosTurno]).toEqual([[], [], [], ["furto"]]);
  });
});
