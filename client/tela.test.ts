import { describe, it, expect, afterEach } from "vitest";
import { loadDecksFromDir } from "../shared/deck-loader.js";
import type { Card, FightState, StateMessage } from "../shared/types.js";
import { CARD_WIDTH } from "./render.js";
import type { Table } from "./hand.js";
import {
  LINHAS_DOS_MONTES,
  Tela,
  caboDeGuerra,
  cabeNaTela,
  cartasNaMesa,
  colunaDoChat,
  desenharMao,
  desenharMesa,
  desenharMontes,
  fatia,
  moldura,
  placar,
  quebrar,
  trilhaDeNivel,
  visivel,
} from "./tela.js";

const baralho = (k: "doors" | "treasures") => [...loadDecksFromDir(`./decks/${k}`, k).values()].flatMap((d) => d.cards);
const portas = baralho("doors");
const tesouros = baralho("treasures");
type Monstro = Extract<Card, { type: "monster" }>;
// copies share the name: one of each
const monstros = portas.filter((c): c is Monstro => c.type === "monster").filter((c, i, todos) => todos.findIndex((x) => x.name === c.name) === i);
const pocao = tesouros.find((c) => c.type === "inst" && c.bonus) as Card;
const mao7 = tesouros.slice(0, 7).map((c, i): [number, Card] => [i + 1, c]);

const luta = (campos: Partial<FightState> = {}): FightState => ({
  monster: monstros[0],
  attacker: "a",
  modifiers: 0,
  modifierCount: 0,
  playerPower: 7,
  monsterPower: monstros[0].level,
  monsterBonus: 0,
  ultimaMudanca: 0,
  passaram: [],
  provocado: false,
  ...campos,
});

const estado = (campos: Partial<StateMessage> = {}): StateMessage => ({
  t: "STATE",
  rev: 1,
  phase: "FIGHT",
  active: "a",
  players: [
    { id: "a", name: "Ana", level: 3, power: 7, handSize: 2, equipped: [], isDead: false, classe: "Guerreiro" },
    { id: "b", name: "Bia", level: 2, power: 4, handSize: 4, equipped: [], isDead: true },
  ],
  fight: luta(),
  turnOrder: ["a", "b"],
  currentTurnIndex: 0,
  rodada: 3,
  montes: { porta: 61, tesouro: 40, descartePorta: 0, descarteTesouro: 0 },
  ...campos,
});
const mesa = (campos: Partial<StateMessage> = {}, hand: Table["hand"] = mao7.slice(0, 2)): Table => ({ state: estado(campos), myId: "a", hand });
const texto = (linhas: string[]) => linhas.map(visivel).join("\n");

describe("desenharMesa", () => {
  it("tem sempre a altura pedida e nenhuma linha passa da largura", () => {
    const jogadas = monstros.slice(1, 7).map((card) => ({ card, quem: "Bia" }));
    for (const [largura, altura] of [[20, 5], [40, 12], [70, 40], [100, 70], [180, 80]]) {
      for (const t of [mesa(), mesa({ fight: undefined, phase: "OPEN_DOOR" }), mesa({ fight: luta({ jogadas }) }), mesa({}, mao7)]) {
        const linhas = desenharMesa(t, largura, altura);
        expect(linhas).toHaveLength(altura);
        for (const l of linhas) expect(visivel(l).length).toBeLessThanOrEqual(largura);
      }
    }
  });

  it("a placa mostra rodada, turno e vez, e acende a fase atual na trilha", () => {
    const [topo, fases] = desenharMesa(mesa(), 90, 90).map(visivel);
    expect(topo).toMatch(/RODADA 3 .*turno 1 de 2.*vez de Ana/);
    expect(fases).toContain("Porta › [COMBATE] › Encrenca › Saque › Fim");
  });

  it("cada jogador numa linha: voce marcado, o morto dito", () => {
    const t = texto(desenharMesa(mesa(), 120, 90));
    expect(t).toMatch(/► Ana\s+Guerreiro\s+Nv {2}3 ■■■□+\s+Poder {2}7 {2}Mão 2 {2}\(você\)/);
    expect(t).toMatch(/Bia\s+morto/);
  });

  it("sem luta, a arena espera; com a porta para abrir, diz de quem e a vez", () => {
    const t = texto(desenharMesa(mesa({ fight: undefined, phase: "OPEN_DOOR" }), 90, 90));
    expect(t).toContain("A masmorra espera em silêncio.");
    expect(t).toContain("Ana abre a próxima porta.");
  });

  it("as cartas da luta aparecem com a arte e de onde vieram; numa coluna curta guardam a borda de baixo", () => {
    const t = mesa({ fight: luta({ jogadas: [{ card: pocao, quem: "Ana" }, { card: monstros[1], quem: "Bia" }] }) });
    const larga = texto(desenharMesa(t, 3 * (CARD_WIDTH + 1), 120));
    for (const c of [monstros[0], pocao, monstros[1]]) expect(larga).toContain(c.name.toUpperCase().slice(0, 20));
    expect(larga).toMatch(/da porta\s+de Ana\s+de Bia/);
    const fixo = LINHAS_DOS_MONTES + desenharMao(t.hand, CARD_WIDTH + 1).length;
    const curta = desenharMesa(t, CARD_WIDTH + 1, 13 + 10 + fixo).map(visivel);
    const i = curta.findIndex((l) => l.includes("de Bia"));
    expect(curta[i - 1]).toMatch(/^╚═+╝/);
  });

  it("os montes ficam logo acima da mao, que fica sempre embaixo", () => {
    const t = mesa({ montes: { porta: 61, tesouro: 0, descartePorta: 1, descarteTesouro: 0, topoPorta: monstros[0] } });
    const linhas = desenharMesa(t, 140, 80);
    const mao = desenharMao(t.hand, 140);
    expect(linhas.slice(-mao.length)).toEqual(mao);
    const montes = texto(linhas.slice(-mao.length - LINHAS_DOS_MONTES, -mao.length));
    expect(montes).toContain("BARALHOS");
    expect(montes).toContain("61 cartas");
    expect(montes).toContain(monstros[0].name.slice(0, 18));
    expect(montes).toContain(" 1 carta");
    expect(montes).toContain("acabou");
    expect(montes).toContain("vazio");
  });

  it("sem os montes no estado (servidor antigo), a mesa segue sem eles", () => {
    expect(texto(desenharMesa(mesa({ montes: undefined }), 140, 80))).not.toContain("BARALHOS");
  });
});

describe("placar e cartas na mesa", () => {
  it("o placar soma o ajudante aceito e junta o monstro extra", () => {
    const extra = monstros[1];
    const p = placar(estado({ fight: luta({ helper: "b", helperPower: 4, monstroExtra: extra, monsterBonus: 2 }) }));
    expect(p).toEqual({
      lado: "Ana e Bia",
      poder: 11,
      monstro: monstros[0].level + extra.level + 2,
      contra: `${monstros[0].name} + ${extra.name}`,
    });
    expect(placar(estado({ fight: luta({ helper: "b", helperOffer: "1" }) }))?.lado).toBe("Ana"); // only offered
    expect(placar(estado({ fight: undefined }))).toBeUndefined();
  });

  it("na luta: o monstro e as jogadas; procurando encrenca, o monstro e de quem luta; fora da luta, a carta da porta", () => {
    const jogadas = [{ card: pocao, quem: "Bia" }];
    expect(cartasNaMesa(estado({ fight: luta({ jogadas }) }))).toEqual([{ card: monstros[0], quem: "porta" }, ...jogadas]);
    expect(cartasNaMesa(estado({ fight: luta({ provocado: true }) }))[0].quem).toBe("Ana");
    const porta = { vez: 1, carta: portas[0] };
    expect(cartasNaMesa(estado({ fight: undefined, phase: "LOOT", ultimaPorta: porta }))).toEqual([{ card: portas[0], quem: "porta" }]);
    expect(cartasNaMesa(estado({ fight: undefined, phase: "OPEN_DOOR", ultimaPorta: porta }))).toEqual([]);
  });
});

describe("desenharMao", () => {
  it("usa os numeros da mao e completa com espacos vazios ate o limite", () => {
    const mao = desenharMao([[3, tesouros[0]], [7, tesouros[1]]], 140);
    const t = texto(mao);
    expect(t).toContain("SUA MÃO (2 de 5)");
    expect(t).toContain("[3]");
    expect(t).toContain("[7]");
    expect(t).not.toContain("[1]");
    expect(t.match(/vazio/g)).toHaveLength(3);
    expect(mao.join("")).toContain("▀"); // the half-block pixels of the illustration
  });

  it("com 7 cartas, as 2 acima do limite ganham a marca vermelha embaixo", () => {
    const mao = desenharMao(mao7, 7 * (CARD_WIDTH + 1));
    expect(visivel(mao[0])).toContain("SUA MÃO (7 de 5) ── 2 acima do limite");
    expect(visivel(mao.at(-1) ?? "").match(/acima do limite/g)).toHaveLength(2);
  });

  it("sem espaco, vira um leque: cada carta mostra a borda com o numero e a ultima fica inteira", () => {
    const mao = desenharMao(mao7, 100);
    for (const l of mao) expect(visivel(l).length).toBeLessThanOrEqual(100);
    const topo = visivel(mao[1]);
    for (const n of [1, 2, 3, 4, 5, 6, 7]) expect(topo).toContain(`[${n}]`);
    expect(topo.trimEnd().endsWith("╗")).toBe(true);
  });
});

describe("pecas", () => {
  it("os montes cabem na largura em qualquer coluna", () => {
    for (const largura of [30, 50, 90, 200]) {
      const l = desenharMontes({ porta: 3, tesouro: 9, descartePorta: 2, descarteTesouro: 1, topoTesouro: pocao }, largura);
      expect(l).toHaveLength(LINHAS_DOS_MONTES);
      for (const x of l) expect(visivel(x).length).toBeLessThanOrEqual(largura);
    }
  });

  it("a trilha de nivel enche ate o nivel, sem passar do maximo", () => {
    const casas = (n: number) => trilhaDeNivel(n).map(([t]) => t).join("");
    expect(casas(3)).toBe("■■■" + "□".repeat(12));
    expect(casas(20)).toBe("■".repeat(15));
  });

  it("a arena divide a barra pela forca de cada lado e diz quanto falta", () => {
    const linhas = (poder: number, monstro: number) => caboDeGuerra({ lado: "Ana", poder, monstro, contra: "Orc" }, 40).map((l) => l.map(([t]) => t).join(""));
    expect(linhas(9, 3)[0]).toMatch(/^Ana 9 █+ 3 Orc$/);
    expect(linhas(9, 3)[1]).toBe("Vencendo por 6.");
    expect(linhas(4, 6)[1]).toBe("Perdendo por 2: falta +3.");
    expect(linhas(6, 6)[1]).toBe("Empate: o d20 decide.");
  });

  it("a moldura tem a largura da coluna em todas as linhas", () => {
    for (const l of moldura([[" TITULO "]], [[["dentro"]], [["outra linha bem comprida que passa da largura"]]], 24, true)) {
      expect(visivel(l).length).toBe(24);
    }
  });

  it("fatia corta pelo texto visivel e guarda as cores", () => {
    const l = "\x1b[31mabc\x1b[32mdef\x1b[0m";
    expect(visivel(fatia(l, 2, 5))).toBe("cde");
    expect(fatia(l, 2, 5)).toContain("\x1b[32m");
  });

  it("o chat quebra nos espacos guardando as cores, e mostra as ultimas linhas embaixo", () => {
    const colorida = "\x1b[36m[EVENTO] uma mensagem comprida\x1b[0m";
    expect(quebrar(colorida, 12).map(visivel)).toEqual(["[EVENTO] uma", "mensagem", "comprida"]);
    expect(quebrar(colorida, 12)[1]).toContain("\x1b[36m");
    expect(colunaDoChat(["primeira", colorida], 12, 4).map(visivel)).toEqual(["primeira", "[EVENTO] uma", "mensagem", "comprida"]);
    expect(colunaDoChat(["so uma"], 12, 3).map(visivel)).toEqual(["", "", "so uma"]);
  });

  it("a tela dividida so entra num terminal grande", () => {
    expect(cabeNaTela(160, 50)).toBe(true);
    expect(cabeNaTela(100, 50)).toBe(false);
    expect(cabeNaTela(160, 30)).toBe(false);
  });
});

describe("Tela", () => {
  const logDeVerdade = console.log;
  afterEach(() => {
    console.log = logDeVerdade;
  });
  const proximoTique = () => new Promise((r) => setImmediate(r));

  function montar() {
    let escrito = "";
    const out = { write: (s: string) => ((escrito += s), true), columns: 160, rows: 60 } as unknown as NodeJS.WriteStream;
    let prompts = 0;
    const tela = new Tela(out, () => mesa(), () => prompts++);
    return { tela, escrito: () => visivel(escrito), limpar: () => (escrito = ""), prompts: () => prompts };
  }

  it("guarda o que foi impresso antes de montar; montada, o console.log vai so para o chat; desmontada, volta ao terminal", async () => {
    const impressos: unknown[] = [];
    console.log = (...partes: unknown[]) => impressos.push(partes.join(" "));
    const { tela, escrito, limpar, prompts } = montar();
    console.log("Bem-vindo ao jogo!");
    expect(impressos).toEqual(["Bem-vindo ao jogo!"]); // not up yet: printed as always
    tela.montar();
    expect(escrito()).toContain("Bem-vindo ao jogo!"); // and it is in the chat
    expect(tela.montada()).toBe(true);
    expect(escrito()).toContain("RODADA 3");
    expect(prompts()).toBe(1);
    limpar();
    console.log("[EVENTO] oi da mesa");
    expect(escrito()).toBe(""); // drawn on the next tick, not now
    await proximoTique();
    expect(escrito()).toContain("[EVENTO] oi da mesa");
    expect(escrito()).not.toContain("RODADA 3"); // the table did not change: its rows are not written again
    expect(impressos).toEqual(["Bem-vindo ao jogo!"]); // nothing went to the terminal while up
    tela.desmontar();
    expect(tela.montada()).toBe(false);
    expect(impressos.slice(-2)).toEqual(["Bem-vindo ao jogo!", "[EVENTO] oi da mesa"]); // the chat's last lines, printed again
    console.log("depois");
    expect(impressos.at(-1)).toBe("depois");
  });

  it("o menu de acoes aparece no pe do chat e some ao esconder", async () => {
    const { tela, escrito, limpar } = montar();
    tela.montar();
    const painel = tela.painel();
    expect(painel.largura()).toBe(tela.larguraDoChat());
    limpar();
    painel.mostrar(["> 1. open"]);
    await proximoTique();
    expect(escrito()).toContain("> 1. open");
    limpar();
    painel.esconder();
    await proximoTique();
    expect(escrito()).not.toContain("> 1. open");
    tela.desmontar();
  });
});
