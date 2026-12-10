import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { Game } from "./game.js";
import type { LoadedDeck } from "../shared/deck-loader.js";
import type { Card, ClassCard, DeckKind, ItemCard } from "../shared/types.js";

let seq = 0;
const nextId = (p: string) => `${p}${++seq}`;
const monster = (level: number): Card =>
  ({ id: nextId("M"), tier: 1, type: "monster", name: "Monstro", level, treasures: 1, reward: "", text: "" }) as Card;
const item = (bonus: number): ItemCard =>
  ({ id: nextId("I"), tier: 1, type: "item", name: "Item", bonus, slot: "acessorio", text: "" }) as ItemCard;
const inst = (fields: object): Card =>
  ({ id: nextId("P"), tier: 1, type: "inst", name: "Instantanea", effect: "", ...fields }) as Card;
const curse = (fields: object): Card =>
  ({ id: nextId("C"), tier: 1, type: "curse", name: "Maldicao", effect: "", ...fields }) as Card;
const classe = (): ClassCard => ({ id: nextId("K"), tier: 1, type: "class", name: "Guerreiro", text: "" });

function loaded(kind: DeckKind, cards: Card[]): LoadedDeck {
  return {
    definition: { kind, id: kind, name: kind, version: 1, language: "pt", cards } as any,
    cards,
    cardsByTier: new Map([[1, cards], [2, []], [3, []]]),
  };
}

// Relógio controlado pelos testes
let t = 0;
const now = () => t;
beforeEach(() => {
  t = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
});

function setup(ids = ["p1", "p2"], opts: { now?: () => number; janelaMs?: number } = { now }): Game {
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

function open(g: Game, card: Card) {
  g.state.doorsDeck = [card];
  return act(g, "p1", "OPEN");
}

function give(g: Game, playerId: string, card: Card): string {
  g.state.players[playerId].hand.push(card);
  return card.id;
}

// Cada valor v vira Math.random() que produz v em floor(r * lados) + 1
const dados = (lados: number, ...valores: number[]) => {
  const spy = vi.spyOn(Math, "random");
  for (const v of valores) spy.mockReturnValueOnce((v - 0.5) / lados);
  return spy;
};

const texto = (r: { events: string[] }) => r.events.join(" ");

// The monster rolls first: every pair of d20s gives the monster 20 and the player 1, so each flee fails
const monstroVenceOsDados = () => {
  let i = 0;
  return vi.spyOn(Math, "random").mockImplementation(() => (i++ % 2 ? 0 : 0.99));
};

describe("janela de combate", () => {
  it("fight com a janela aberta diz quanto falta e nao muda o estado (foco 1)", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, monster(1));
    const antes = structuredClone(g.state);
    const r = act(g, "p1", "FIGHT");
    expect(r.success).toBe(false);
    expect(r.error).toBe("Aguarde: a janela fecha em 20 s ou quando todos passarem.");
    expect(g.state).toEqual(antes);
    t = 5_500;
    expect(act(g, "p1", "FIGHT").error).toMatch(/15 s/);
  });

  it("abre narrando a janela e mostrando o placar", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    const r = open(g, monster(1));
    expect(r.events).toContain("p1 3 contra Monstro 1.");
    expect(r.events.filter((e) => e.startsWith("Mestre: "))).toHaveLength(2);
  });

  it("depois do passo de todos, o fight resolve", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, monster(1));
    expect(act(g, "p2", "PASSO").success).toBe(true);
    expect(g.state.fight!.passaram).toEqual(["p2"]);
    expect(g.state.phase).toBe("FIGHT"); // luta que nao foi provocada espera o fight
    expect(act(g, "p1", "FIGHT").success).toBe(true);
    expect(g.state.phase).toBe("END_TURN");
    expect(g.state.players.p1.level).toBe(4);
  });

  it("sem resposta, o fight resolve depois de 20 s", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, monster(1));
    t = 20_000;
    expect(act(g, "p1", "FIGHT").success).toBe(true);
    expect(g.state.players.p1.level).toBe(4);
  });

  it("o atacante nao passa, e passo fora de combate e recusado", () => {
    const g = setup();
    expect(act(g, "p2", "PASSO").success).toBe(false);
    open(g, monster(1));
    expect(act(g, "p1", "PASSO").success).toBe(false);
    expect(g.state.fight!.passaram).toEqual([]);
  });

  it("jogador morto nao entra na janela e a luta nao espera por ele (foco 2)", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    g.state.players.p2.isDead = true;
    const r = open(g, monster(1));
    expect(r.events.filter((e) => e.startsWith("Mestre: "))).toHaveLength(1);
    expect(act(g, "p1", "FIGHT").success).toBe(true);
  });

  it("partida de um jogador nao abre janela", () => {
    const g = setup(["p1"]);
    g.state.players.p1.level = 3;
    open(g, monster(1));
    expect(act(g, "p1", "FIGHT").success).toBe(true);
  });

  it("carta jogada e mod reiniciam o prazo e zeram quem passou", () => {
    const g = setup();
    open(g, monster(4));
    act(g, "p2", "PASSO");
    t = 10_000;
    const r = act(g, "p1", "PLAY", { cardId: give(g, "p1", inst({ bonus: 2 })) });
    expect(r.events).toContain("p1 3 contra Monstro 4.");
    expect(g.state.fight!.passaram).toEqual([]);
    expect(g.state.fight!.ultimaMudanca).toBe(10_000);
    act(g, "p2", "PASSO");
    t = 12_000;
    act(g, "p2", "MOD", { cardId: give(g, "p2", inst({ monster: -2 })) });
    expect(g.state.fight!.passaram).toEqual([]);
    expect(g.state.fight!.ultimaMudanca).toBe(12_000);
  });
});

describe("cartas da luta e rodada", () => {
  it("a luta guarda as cartas jogadas nela, em ordem, com o nome de quem jogou", () => {
    const g = setup();
    open(g, monster(4));
    const pocao = inst({ bonus: 2 });
    const extra = monster(2);
    const contra = inst({ bonus: 1 });
    act(g, "p1", "PLAY", { cardId: give(g, "p1", pocao) });
    act(g, "p2", "ATRAPALHAR", { cardId: give(g, "p2", extra) });
    act(g, "p2", "ATRAPALHAR", { cardId: give(g, "p2", contra) });
    expect(g.state.fight!.jogadas).toEqual([
      { card: pocao, quem: "p1" },
      { card: extra, quem: "p2" },
      { card: contra, quem: "p2" },
    ]);
  });

  it("a rodada sobe quando a vez volta ao primeiro jogador", () => {
    const g = setup();
    expect(g.state.rodada).toBe(1);
    g.state.phase = "END_TURN";
    act(g, "p1", "END");
    expect(g.state.rodada).toBe(1);
    g.state.phase = "END_TURN";
    act(g, "p2", "END");
    expect([g.state.activePlayer, g.state.rodada]).toEqual(["p1", 2]);
  });
});

describe("atrapalhar", () => {
  it("soma o bonus ao monstro, sem contar como modificador, e reinicia a janela", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, monster(1));
    act(g, "p2", "PASSO");
    t = 10_000;
    const cardId = give(g, "p2", inst({ bonus: 3 }));
    const r = act(g, "p2", "ATRAPALHAR", { cardId });
    expect(r.success).toBe(true);
    expect(r.events).toContain("p1 3 contra Monstro 4.");
    expect(r.events.some((e) => e.startsWith("Mestre: "))).toBe(true);
    const f = g.state.fight!;
    expect(f.monsterBonus).toBe(3);
    expect(f.modifierCount).toBe(0);
    expect(f.passaram).toEqual([]);
    expect(g.state.players.p2.hand).toHaveLength(0);
    expect(g.state.treasuresDiscard.map((c) => c.id)).toContain(cardId);
    // o prazo conta da ultima mudanca
    t = 25_000;
    expect(act(g, "p1", "FIGHT").error).toMatch(/5 s/);
    // pode atrapalhar de novo
    expect(act(g, "p2", "ATRAPALHAR", { cardId: give(g, "p2", inst({ bonus: 1 })) }).events).toContain(
      "p1 3 contra Monstro 5."
    );
  });

  it("recusa o atacante, carta sem bonus e fora de combate; a carta fica na mao (foco 4)", () => {
    const g = setup();
    const fora = give(g, "p2", inst({ bonus: 2 }));
    expect(act(g, "p2", "ATRAPALHAR", { cardId: fora }).success).toBe(false);
    expect(g.state.players.p2.hand.map((c) => c.id)).toContain(fora);

    open(g, monster(1));
    const doAtacante = give(g, "p1", inst({ bonus: 2 }));
    expect(act(g, "p1", "ATRAPALHAR", { cardId: doAtacante }).success).toBe(false);
    expect(g.state.players.p1.hand.map((c) => c.id)).toContain(doAtacante);

    for (const card of [inst({ monster: -2 }), item(2)]) {
      const cardId = give(g, "p2", card);
      expect(act(g, "p2", "ATRAPALHAR", { cardId }).success).toBe(false);
      expect(g.state.players.p2.hand.map((c) => c.id)).toContain(cardId);
    }
    expect(g.state.fight!.monsterBonus).toBe(0);
  });

  it("um placar empatado avisa que vai para o d20", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, monster(1));
    const r = act(g, "p2", "ATRAPALHAR", { cardId: give(g, "p2", inst({ bonus: 2 })) });
    expect(texto(r)).toMatch(/Empate: se ficar assim, vai para o d20/);
  });
});

describe("empate no d20", () => {
  it("rola de novo no empate do dado; maior vence (monstro primeiro, depois o jogador)", () => {
    const g = setup();
    open(g, monster(1)); // 1 contra 1
    act(g, "p2", "PASSO");
    dados(20, 7, 7, 9, 12);
    const r = act(g, "p1", "FIGHT");
    expect(r.success).toBe(true);
    expect(texto(r)).toMatch(/d20/);
    expect(g.state.players.p1.level).toBe(2);
    expect(g.state.phase).toBe("END_TURN");
  });

  it("se o monstro ganha o dado, o combate esta perdido e um novo fight nao rola de novo", () => {
    const g = setup();
    open(g, monster(1));
    act(g, "p2", "PASSO");
    dados(20, 15, 3);
    const r = act(g, "p1", "FIGHT");
    expect(r.success).toBe(false);
    expect(r.error).toContain("flee");
    expect(g.state.fight!.perdeu).toBe(true);
    const spy = vi.spyOn(Math, "random");
    spy.mockClear();
    expect(act(g, "p1", "FIGHT").success).toBe(false);
    expect(spy).not.toHaveBeenCalled();
    // uma mudanca no combate permite lutar de novo
    act(g, "p1", "PLAY", { cardId: give(g, "p1", inst({ bonus: 1 })) });
    act(g, "p2", "PASSO");
    expect(act(g, "p1", "FIGHT").success).toBe(true);
  });
});

describe("derrota e morte", () => {
  const fugaFalha = (g: Game) => {
    monstroVenceOsDados();
    return act(g, "p1", "FLEE");
  };

  it("fuga que falha tira niveis iguais a diferenca, sem tesouro e sem saque", () => {
    const g = setup();
    g.state.players.p1.level = 5;
    g.state.players.p1.equipped = [item(1)];
    open(g, monster(9)); // 6 contra 9
    const r = fugaFalha(g);
    expect(r.success).toBe(true);
    expect(g.state.players.p1.level).toBe(2);
    expect(g.state.players.p1.isDead).toBe(false);
    expect(g.state.players.p1.equipped).toHaveLength(1);
    expect(g.state.players.p1.hand).toHaveLength(0);
    expect(g.state.phase).toBe("END_TURN");
    expect(act(g, "p1", "LOOT").success).toBe(false);
    expect(r.events.filter((e) => e.startsWith("Mestre: "))).toHaveLength(1);
  });

  it("perde ao menos 1 nivel, sem cair abaixo do 1", () => {
    const g = setup();
    g.state.players.p1.level = 2;
    open(g, monster(2)); // empate: diferenca 0 vira 1
    fugaFalha(g);
    expect(g.state.players.p1.level).toBe(1);
    expect(g.state.players.p1.isDead).toBe(false);
  });

  it("fuga que falha com diferenca maior que o nivel mata e zera o personagem", () => {
    const g = setup();
    const p1 = g.state.players.p1;
    p1.level = 4;
    p1.maldicoes = [{ nome: "Maldição", combate: -1 }];
    open(g, monster(12)); // 3 contra 12
    const equipado = item(2);
    const naMao = inst({ bonus: 1 });
    const k = classe();
    p1.equipped = [equipado];
    p1.hand = [naMao];
    p1.classe = k;
    const r = fugaFalha(g);
    expect(p1.level).toBe(1);
    expect(p1.equipped).toEqual([]);
    expect(p1.hand).toEqual([]);
    expect(p1.classe).toBeUndefined();
    expect(p1.isDead).toBe(true);
    expect(g.state.treasuresDiscard.map((c) => c.id)).toEqual(expect.arrayContaining([equipado.id, naMao.id]));
    expect(g.state.doorsDiscard.map((c) => c.id)).toContain(k.id);
    expect(texto(r)).toContain("morreu");
    expect(g.state.phase).toBe("END_TURN");
  });

  it("no Nivel 1, a fuga que falha nao fala em perder 0 niveis", () => {
    const g = setup();
    open(g, monster(2)); // 1 contra 2: diferenca 1, nao morre
    const r = fugaFalha(g);
    expect(g.state.players.p1.level).toBe(1);
    expect(g.state.players.p1.isDead).toBe(false);
    expect(texto(r)).not.toMatch(/\b0 n[ií]ve/);
    expect(texto(r)).not.toContain("(+0)");
    expect(texto(r)).toContain("já está no Nível 1");
  });

  it("carta de classe na mao de quem morre vai para o descarte de Porta", () => {
    const g = setup();
    const p1 = g.state.players.p1;
    open(g, monster(20));
    const naMao = classe();
    p1.hand = [naMao];
    fugaFalha(g);
    expect(p1.isDead).toBe(true);
    expect(g.state.doorsDiscard.map((c) => c.id)).toContain(naMao.id);
    expect(g.state.treasuresDiscard.map((c) => c.id)).not.toContain(naMao.id);
  });

  it("quem morreu volta na propria vez com 3 cartas de Tesouro", () => {
    const g = setup();
    open(g, monster(20));
    fugaFalha(g);
    act(g, "p1", "END");
    expect(g.state.players.p1.hand).toHaveLength(0);
    g.state.phase = "END_TURN";
    const r = act(g, "p2", "END");
    const hand = g.state.players.p1.hand;
    expect(hand).toHaveLength(3);
    expect(hand.every((c) => c.type === "item")).toBe(true);
    expect(g.state.players.p1.isDead).toBe(false);
    expect(texto(r)).toContain("3 carta(s) de Tesouro");
  });
});

describe("quem ajuda corre o mesmo risco", () => {
  const ajudaAceita = (g: Game) => {
    act(g, "p2", "HELP", { offer: "1 tesouro" });
    return act(g, "p1", "ACCEPT");
  };

  it("a janela espera quem so ofereceu ajuda, mas nao o ajudante aceito", () => {
    const g = setup(["p1", "p2", "p3"]);
    g.state.players.p2.level = 5;
    open(g, monster(3));
    act(g, "p2", "HELP", { offer: "ajuda" });
    act(g, "p3", "PASSO");
    expect(act(g, "p1", "FIGHT").error).toMatch(/Aguarde/); // p2 ainda pode desistir e atrapalhar
    act(g, "p1", "ACCEPT");
    act(g, "p3", "PASSO");
    const r = act(g, "p1", "FIGHT");
    expect(r.success).toBe(true);
    expect(g.state.players.p1.level).toBe(2);
  });

  it("ajuda aceita narra, reinicia a janela e mostra o placar", () => {
    const g = setup();
    g.state.players.p2.level = 3;
    open(g, monster(6));
    act(g, "p2", "PASSO");
    t = 3_000;
    const r = ajudaAceita(g);
    expect(r.events).toContain("p1 e p2 4 contra Monstro 6.");
    expect(r.events.some((e) => e.startsWith("Mestre: "))).toBe(true);
    expect(g.state.fight!.passaram).toEqual([]);
    expect(g.state.fight!.ultimaMudanca).toBe(3_000);
  });

  it("os dois rolam a fuga; o ajudante perde os niveis da diferenca pelo proprio nivel", () => {
    const g = setup();
    g.state.players.p2.level = 3;
    open(g, monster(6)); // 1 + 3 contra 6: diferenca 2
    ajudaAceita(g);
    // p1 contra o monstro, a fala da morte de p1 (que tambem sorteia), p2 contra o monstro
    dados(20, 20, 1, 1, 20, 1);
    const r = act(g, "p1", "FLEE");
    expect(texto(r)).toContain("@p2 tirou 1");
    expect(g.state.players.p2.level).toBe(1);
    expect(g.state.players.p2.isDead).toBe(false);
    expect(g.state.players.p1.isDead).toBe(true); // diferenca 2 > nivel 1
  });

  it("com nivel 1 e diferenca 2, o ajudante morre", () => {
    const g = setup();
    open(g, monster(4)); // 1 + 1 contra 4
    ajudaAceita(g);
    dados(20, 20, 1, 1, 20, 1); // p1, a fala da morte de p1, p2
    act(g, "p1", "FLEE");
    expect(g.state.players.p2.isDead).toBe(true);
  });

  it("ajuda nao aceita nao corre risco", () => {
    const g = setup();
    g.state.players.p2.level = 3;
    open(g, monster(6));
    act(g, "p2", "HELP", { offer: "1 tesouro" });
    monstroVenceOsDados();
    act(g, "p1", "FLEE");
    expect(g.state.players.p2.level).toBe(3);
  });
});

describe("provocar", () => {
  it("em partida de 1 jogador, provocar vencendo resolve na hora", () => {
    const g = setup(["p1"]);
    g.state.players.p1.level = 3;
    open(g, curse({}));
    expect(act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(2)) }).success).toBe(true);
    expect(g.state.fight).toBeUndefined();
    expect(g.state.players.p1.level).toBe(4);
  });

  it("em partida de 2, abre a janela e o passo do outro resolve a vitoria", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, curse({}));
    act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(2)) });
    expect(g.state.phase).toBe("FIGHT");
    expect(g.state.fight!.provocado).toBe(true);
    const r = act(g, "p2", "PASSO");
    expect(texto(r)).toContain("Vitória");
    expect(g.state.fight).toBeUndefined();
    expect(g.state.players.p1.level).toBe(4);
  });

  it("provocar perdendo nao resolve no passo", () => {
    const g = setup();
    open(g, curse({}));
    act(g, "p1", "PROVOKE", { cardId: give(g, "p1", monster(5)) });
    act(g, "p2", "PASSO");
    expect(g.state.phase).toBe("FIGHT");
  });
});

describe("monstro extra na luta de outro", () => {
  const nomeado = (level: number, name: string, fields: object = {}) => ({ ...monster(level), name, ...fields }) as Card;

  it("atrapalhar com um monstro da mao junta ele a luta e soma o nivel ao placar", () => {
    const g = setup();
    g.state.players.p1.level = 3;
    open(g, monster(1));
    act(g, "p2", "PASSO");
    const extra = nomeado(4, "Orc Extra");
    const r = act(g, "p2", "ATRAPALHAR", { cardId: give(g, "p2", extra) });
    expect(r.success).toBe(true);
    expect(r.events).toContain("p1 3 contra Monstro e Orc Extra 5.");
    expect(r.events.some((e) => e.startsWith("Mestre: "))).toBe(true);
    const f = g.state.fight!;
    expect(f.monstroExtra?.id).toBe(extra.id);
    expect(f.passaram).toEqual([]);
    expect(g.state.players.p2.hand).toHaveLength(0);
  });

  it("derrota e fuga nomeiam os dois monstros, no evento e no Mestre", () => {
    const g = setup();
    g.state.players.p1.level = 2;
    open(g, nomeado(1, "Rato"));
    act(g, "p2", "ATRAPALHAR", { cardId: give(g, "p2", nomeado(3, "Esqueleto")) });
    act(g, "p2", "PASSO");
    const luta = act(g, "p1", "FIGHT");
    expect(luta.events).toContain("@p1 perdeu o combate contra Rato e Esqueleto!");
    expect(luta.events.find((e) => e.startsWith("Mestre: "))).toContain("Rato e Esqueleto");
    monstroVenceOsDados();
    const fuga = act(g, "p1", "FLEE");
    expect(fuga.events.filter((e) => e.startsWith("Mestre: ")).join(" ")).toContain("Rato e Esqueleto");
  });

  it("aceita no maximo 1 monstro extra por luta; o segundo fica na mao", () => {
    const g = setup();
    open(g, monster(1));
    act(g, "p2", "ATRAPALHAR", { cardId: give(g, "p2", monster(1)) });
    const segundo = give(g, "p2", monster(2));
    const r = act(g, "p2", "ATRAPALHAR", { cardId: segundo });
    expect(r.success).toBe(false);
    expect(r.error).toMatch(/1 por luta/);
    expect(g.state.players.p2.hand.map((c) => c.id)).toContain(segundo);
  });

  it("vitoria leva os Niveis e os Tesouros dos dois monstros, e os dois vao para o descarte", () => {
    const g = setup();
    g.state.players.p1.level = 5;
    const principal = nomeado(1, "Rato", { reward: "+1 Nível", treasures: 1 });
    const extra = nomeado(2, "Lobo", { reward: "+2 Níveis", treasures: 2 });
    open(g, principal);
    act(g, "p2", "ATRAPALHAR", { cardId: give(g, "p2", extra) });
    act(g, "p2", "PASSO");
    const r = act(g, "p1", "FIGHT");
    expect(r.success).toBe(true);
    expect(texto(r)).toMatch(/Rato.*Lobo/);
    expect(g.state.players.p1.level).toBe(8);
    expect(g.state.players.p1.hand).toHaveLength(3);
    expect(g.state.doorsDiscard.map((c) => c.id)).toEqual(expect.arrayContaining([principal.id, extra.id]));
    expect(g.state.fight).toBeUndefined();
  });

  it("fuga que falha perde Niveis pela diferenca total e os dois monstros saem", () => {
    const g = setup();
    g.state.players.p1.level = 5;
    open(g, monster(3));
    const extra = monster(4);
    act(g, "p2", "ATRAPALHAR", { cardId: give(g, "p2", extra) }); // 5 contra 7
    monstroVenceOsDados();
    act(g, "p1", "FLEE");
    expect(g.state.players.p1.level).toBe(3);
    expect(g.state.doorsDiscard.map((c) => c.id)).toContain(extra.id);
  });
});

describe("fuga no d20 contra o d20 do monstro", () => {
  it("mostra os dois dados e falha quando o monstro tira mais", () => {
    const g = setup();
    g.state.players.p1.level = 5;
    open(g, { ...monster(9), name: "Lich" } as Card);
    dados(20, 15, 7);
    const r = act(g, "p1", "FLEE");
    expect(r.events).toContain("Fuga no d20: Lich tirou 15 e @p1 tirou 7.");
    expect(r.events).toContain("A fuga de @p1 falhou!");
    expect(g.state.players.p1.level).toBe(1);
  });

  it("escapa quando tira mais que o monstro", () => {
    const g = setup();
    g.state.players.p1.level = 5;
    open(g, monster(9));
    dados(20, 3, 12);
    const r = act(g, "p1", "FLEE");
    expect(r.events).toContain("@p1 fugiu!");
    expect(g.state.players.p1.level).toBe(5);
  });

  it("empate no dado rola de novo", () => {
    const g = setup();
    open(g, monster(9));
    dados(20, 8, 8, 2, 19);
    const r = act(g, "p1", "FLEE");
    expect(r.events.filter((e) => e.startsWith("Fuga no d20"))).toHaveLength(2);
    expect(r.events).toContain("@p1 fugiu!");
  });
});
