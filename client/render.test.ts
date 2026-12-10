import { describe, it, expect, vi } from "vitest";
import { CARD_WIDTH, CARTA_GRANDE, Renderer, type Resumo, cartaGrande, cartaPequena, eventLine, fichaDesenhada, larguraDaSaida, layoutCards, printAbovePrompt, renderFicha, usarLarguraDaSaida, welcomeHint } from "./render.js";
import { CommandHandler } from "./commands.js";
import type { GameClient } from "./net.js";
import { loadDecksFromDir } from "../shared/deck-loader.js";
import type { CurseCard, ItemCard, MonsterCard, StateMessage } from "../shared/types.js";

const goblin: MonsterCard = {
  id: "D001",
  tier: 1,
  type: "monster",
  name: "Goblin Mirrado",
  level: 2,
  treasures: 1,
  reward: "+1 Nível",
  penalty: "Descarte 1 carta.",
  text: "Um goblin fracote procurando encrenca.",
};

const longName: ItemCard = {
  id: "T999",
  tier: 1,
  type: "item",
  name: "Esconderijo Épico de Tesouros",
  slot: "acessorio",
  bonus: 3,
  text: "A melhor proteção que o dinheiro pode comprar.",
};

const curse: CurseCard = {
  id: "D099",
  tier: 1,
  type: "curse",
  name: "Maldição Pesada",
  effect: "Perca seu melhor item equipado; sem item equipado, -2 Níveis (mínimo 1).",
};

// eslint-disable-next-line no-control-regex -- strips terminal color codes
const plano = (l: string) => l.replace(/\x1b\[[0-9;]*m/g, "");

// Text inside the border, as one string
function body(lines: string[]): string {
  return lines
    .map(plano)
    .slice(1, -1)
    .map((l) => l.slice(1, -1).trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ");
}

const realCards = () =>
  [...loadDecksFromDir("decks/doors", "doors").values(), ...loadDecksFromDir("decks/treasures", "treasures").values()].flatMap((d) => d.cards);

describe("cartaPequena", () => {
  it("draws every card of the real decks at the same width", () => {
    const cards = realCards();
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      for (const line of cartaPequena(card, 9)) expect([...plano(line)].length, `${card.id}: ${plano(line)}`).toBe(CARD_WIDTH);
    }
  });

  it("shows the monster's level, text, reward and penalty in full", () => {
    const text = body(cartaPequena(goblin));
    expect(text).toContain("GOBLIN MIRRADO");
    expect(text).toContain("Nível 2");
    expect(text).toContain("Um goblin fracote procurando encrenca.");
    expect(text).toContain("Vence: +1 Nível e 1 tesouro");
    expect(text).toContain("Perde: Descarte 1 carta.");
  });

  it("wraps a long name and a long effect without losing words", () => {
    expect(body(cartaPequena(longName))).toContain("ESCONDERIJO ÉPICO DE TESOUROS");
    expect(body(cartaPequena(curse))).toContain(curse.effect);
  });

  it("puts the hand index on the top border", () => {
    expect(plano(cartaPequena(goblin, 3)[0])).toContain("[3]");
    expect(plano(cartaPequena(goblin)[0])).not.toContain("[");
  });

  it("shows the illustration when the card has one, and says so when it does not", () => {
    expect(cartaPequena(goblin).join("")).toContain("▀");
    expect(body(cartaPequena(longName))).toContain("sem ilustração");
  });
});

describe("cartaGrande", () => {
  it("draws every card of the real decks at the same width", () => {
    for (const card of realCards()) {
      for (const line of cartaGrande(card)) expect([...plano(line)].length, `${card.id}: ${plano(line)}`).toBe(CARTA_GRANDE);
    }
  });

  it("shows the name, the level, the flavor text and the fields of a monster", () => {
    const text = body(cartaGrande(goblin));
    expect(text).toContain("GOBLIN MIRRADO");
    expect(text).toContain("NÍVEL 2");
    expect(text).toContain('"Um goblin fracote procurando encrenca"');
    expect(text).toContain("PENALIDADE Descarte 1 carta.");
    expect(text).toContain("RECOMPENSA +1 Nível");
    expect(text).toContain("TESOUROS 1");
  });

  it("shows the effect of a curse and the bonus and slot of an item", () => {
    expect(body(cartaGrande(curse))).toContain(`EFEITO ${curse.effect.split(" ").slice(0, 4).join(" ")}`);
    const item = body(cartaGrande(longName));
    expect(item).toContain("BÔNUS +3");
    expect(item).toContain("ESPAÇO Acessório");
  });

  it("shows the full-size illustration: 24 lines of half blocks", () => {
    expect(cartaGrande(goblin).filter((l) => plano(l).includes("▀"))).toHaveLength(24);
  });
});

describe("layoutCards", () => {
  const boxes = [goblin, longName, curse, goblin, longName].map((c, i) => cartaPequena(c, i));

  it("fits as many cards per row as the terminal width allows", () => {
    const lines = layoutCards(boxes, 80).map(plano);
    // 80 columns hold 3 cards of 24 plus gaps: rows of 3 and 2
    const tops = lines.filter((l) => l.startsWith("╔"));
    expect(tops).toHaveLength(2);
    expect(tops[0].match(/╔/g)).toHaveLength(3);
    expect(tops[1].match(/╔/g)).toHaveLength(2);
    for (const line of lines) expect([...line].length).toBeLessThanOrEqual(80);
  });

  it("pads shorter cards so a row's borders line up", () => {
    const lines = layoutCards([cartaPequena(goblin), cartaPequena(curse)], 80).map(plano);
    expect(lines[lines.length - 1].match(/╚/g)).toHaveLength(2);
  });

  it("still shows one card per row on a narrow terminal", () => {
    const lines = layoutCards(boxes.slice(0, 2), 10).map(plano);
    expect(lines.filter((l) => l.startsWith("╔"))).toHaveLength(2);
  });
});

const state: StateMessage = {
  t: "STATE",
  rev: 0,
  phase: "OPEN_DOOR",
  active: "p1",
  players: [{ id: "p1", name: "Ana", level: 1, power: 1, handSize: 8, equipped: [], isDead: false }],
  turnOrder: ["p1"],
  currentTurnIndex: 0,
};

// Everything printed with console.log while fn runs
function printed(fn: () => void): string {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    fn();
    return log.mock.calls.flat().join("\n");
  } finally {
    log.mockRestore();
  }
}

describe("phase names", () => {
  it("shows the table's phase in Portuguese", () => {
    const out = printed(() => new Renderer().renderTable(state));
    expect(out).toContain("Abrir a Porta");
    expect(out).not.toContain("OPEN_DOOR");
  });

  it("shows the phase in Portuguese in the status command", () => {
    const handler = new CommandHandler({} as GameClient, new Renderer());
    handler.setMyId("p1");
    printed(() => handler.setState(state));
    const out = plano(printed(() => handler.execute("status")));
    expect(out).toMatch(/Fase\s+Abrir a/);
    expect(out).not.toContain("OPEN_DOOR");
  });
});

describe("welcomeHint", () => {
  it("says the game will start soon while still in the lobby", () => {
    expect(welcomeHint("LOBBY")).toContain("vai começar em breve");
  });

  it("says the game has started once it is under way", () => {
    expect(welcomeHint("OPEN_DOOR")).toContain("O jogo começou");
    expect(welcomeHint("OPEN_DOOR")).not.toContain("em breve");
  });

  it("tells about the action menu", () => {
    expect(welcomeHint("OPEN_DOOR")).toContain("menu");
  });
});

describe("renderHand", () => {
  it("draws each card with the number it was given", () => {
    const out = printed(() => new Renderer().renderHand([[4, goblin], [7, curse]]));
    expect(out).toContain("[4]");
    expect(out).toContain("[7]");
    expect(out).not.toContain("[0]");
  });

  it("uses the given title", () => {
    expect(printed(() => new Renderer().renderHand([], "Sua vez! Sua mão:"))).toContain("Sua vez! Sua mão:");
  });

  it("with the split screen up, lists the hand in one line and shows the Door card by name, without art", () => {
    const r = new Renderer();
    r.semArte = true;
    const mao = printed(() => r.renderHand([[4, goblin], [7, curse]], "Sua vez! Sua mão:"));
    expect(mao).toContain(`[4] ${goblin.name}  [7] ${curse.name}`);
    expect(mao).not.toContain("▀");
    const porta = printed(() => r.renderPorta(goblin));
    expect(porta).toContain(`Carta da Porta: ${goblin.name}`);
    expect(porta).not.toContain("▀");
  });
});

describe("larguraDaSaida", () => {
  it("is the terminal's until the split screen gives the chat's", () => {
    usarLarguraDaSaida(() => 40);
    expect(larguraDaSaida()).toBe(40);
    usarLarguraDaSaida();
    expect(larguraDaSaida()).toBe(process.stdout.columns || 80);
  });
});

describe("eventLine", () => {
  it("shows game master narration as [MESTRE] in magenta", () => {
    const line = eventLine("Mestre: A porta range.");
    expect(line).toContain("[MESTRE] A porta range.");
    expect(line).not.toContain("Mestre:");
    expect(line).toContain("\x1b[35m");
  });

  it("shows other events as [EVENTO]", () => {
    expect(eventLine("@Ana abriu uma Porta.")).toContain("[EVENTO] @Ana abriu uma Porta.");
  });

  it("draws the monster's d20 and the player's side by side under a roll", () => {
    const linhas = eventLine("Fuga no d20: Lich tirou 15 e @Ferguis tirou 7.", 120).split("\n").map(plano);
    expect(linhas[0]).toBe("[EVENTO] Fuga no d20: Lich tirou 15 e @Ferguis tirou 7.");
    expect(linhas.filter((l) => l.includes("▀"))).toHaveLength(24);
    const nomes = linhas[linhas.length - 1];
    expect(nomes).toContain("Lich: 15");
    expect(nomes).toContain("Ferguis: 7");
    expect(nomes.indexOf("Lich")).toBeLessThan(nomes.indexOf("Ferguis"));
  });

  it("stacks the two dice on a narrow terminal", () => {
    const linhas = eventLine("Fuga no d20: Lich tirou 15 e @Ferguis tirou 7.", 80).split("\n").map(plano);
    expect(linhas.filter((l) => l.includes("▀"))).toHaveLength(48);
    for (const l of linhas.slice(1)) expect([...l].length).toBeLessThanOrEqual(80);
  });
});

describe("printAbovePrompt", () => {
  it("clears the prompt line, prints, then redraws the prompt keeping the typed input", () => {
    const calls: string[] = [];
    const out = { write: (s: string) => (calls.push(`write ${JSON.stringify(s)}`), true) } as unknown as NodeJS.WritableStream;
    const rl = { prompt: (keep?: boolean) => calls.push(`prompt ${keep}`) };
    printAbovePrompt(rl, out, () => calls.push("print"));
    expect(calls).toEqual(['write "\\u001b[2K"', 'write "\\u001b[1G"', "print", "prompt true"]);
  });
});

describe("fichaDesenhada", () => {
  const peca = (id: string, name: string, slot: ItemCard["slot"], bonus: number): ItemCard => ({ id, tier: 1, type: "item", name, bonus, text: "x", slot });
  const resumo: Resumo = { nome: "Ferguis", nivel: 3, poder: 11, itens: 7, bonusClasse: 1, classe: "Mago", classeCodigo: "C007", mao: 4, fase: "Procurar Encrenca", suaVez: true };
  // Top border of each frame, in order
  const titulos = (linhas: string[]) => linhas.map(plano).flatMap((l) => [...l.matchAll(/╔═([^═]+)═/g)].map((m) => m[1]));
  // The text of the first frame in each line (the summary comes first)
  const primeiro = (linhas: string[]) => linhas.map((l) => plano(l).slice(0, CARD_WIDTH)).join("\n");

  it("draws the summary and the class side by side, then one frame per slot below, all empty", () => {
    const linhas = fichaDesenhada([], { ...resumo, classe: undefined, classeCodigo: undefined }, 250);
    expect(titulos(linhas)).toEqual(["RESUMO", "CLASSE", "CABEÇA", "CORPO", "PÉS", "MÃO", "MÃO", "ACESSÓRIO", "ACESSÓRIO"]);
    expect(titulos([linhas[0]])).toEqual(["RESUMO", "CLASSE"]); // items start on a row of their own
    const texto = linhas.map(plano).join("\n");
    expect(texto.match(/vazio/g)).toHaveLength(7);
    expect(texto).toContain("nenhuma");
  });

  it("draws the class card's small illustration, its name and the class bonus", () => {
    const linhas = fichaDesenhada([], resumo, 250).map(plano);
    const linhaDeCima = linhas.slice(0, linhas.findIndex((l, i) => i > 0 && l.startsWith("╔")));
    expect(linhaDeCima.filter((l) => l.includes("▀"))).toHaveLength(12);
    expect(linhaDeCima.join("\n")).toContain("MAGO");
    expect(linhaDeCima.join("\n")).toContain("bônus de classe +1");
  });

  it("sums up name, level, power with its parts, hand, phase and turn", () => {
    const quadro = primeiro(fichaDesenhada([], resumo, 250));
    expect(quadro).toContain("FERGUIS");
    expect(quadro).toMatch(/Nível\s+3/);
    expect(quadro).toMatch(/Poder\s+11/);
    expect(quadro).toMatch(/itens\s+\+7/);
    expect(quadro).toMatch(/classe\s+\+1/);
    expect(quadro).toMatch(/Mão\s+4 cartas/);
    expect(quadro).toMatch(/Fase\s+Procurar\s/);
    expect(quadro).toContain("Encrenca");
    expect(quadro).toMatch(/Sua vez\s+sim/);
  });

  it("shows each curse waiting for the next fight in red, only when there is one", () => {
    const com = fichaDesenhada([], { ...resumo, maldicoes: [{ nome: "Maldição da Fraqueza", combate: -2 }] }, 250).join("\n");
    expect(com).toContain("\x1b[38;2;226;84;70m MALDIÇÃO DA FRAQUEZA");
    expect(com).toContain("\x1b[38;2;226;84;70m Próximo combate: -2");
    expect(plano(fichaDesenhada([], resumo, 250).join("\n"))).not.toContain("Próximo combate");
  });

  it("shows the item's small illustration, name and bonus in its slot", () => {
    const semClasse = { ...resumo, classe: undefined, classeCodigo: undefined };
    const linhas = fichaDesenhada([peca("T005", "Elmo de Ferro +1", "cabeca", 1)], semClasse, 250).map(plano);
    const texto = linhas.join("\n");
    expect(texto).toContain("ELMO DE FERRO +1");
    expect(linhas.filter((l) => l.includes("▀"))).toHaveLength(12);
    expect(texto.match(/vazio/g)).toHaveLength(6);
  });

  it("puts a two-handed item in both hand frames", () => {
    const texto = fichaDesenhada([peca("T305", "Cajado do Relâmpago", "duas_maos", 5)], resumo, 250).map(plano).join("\n");
    expect(texto.match(/CAJADO DO RELÂMPAGO/g)).toHaveLength(2);
    expect(texto.match(/duas mãos/g)).toHaveLength(2);
  });

  it("keeps every frame at the hand-card width and wraps rows to the terminal", () => {
    const linhas = fichaDesenhada([], resumo, 80).map(plano);
    for (const l of linhas) expect([...l].length).toBeLessThanOrEqual(80);
    expect(linhas.filter((l) => l.startsWith("╔"))).toHaveLength(4); // summary and class, then items 3, 3, 1
  });
});

describe("renderFicha", () => {
  const piece = (name: string, slot: ItemCard["slot"], bonus: number): ItemCard => ({
    id: name,
    tier: 1,
    type: "item",
    name,
    bonus,
    text: "x",
    slot,
  });

  it("shows an empty sheet: a class line and 7 slots, all empty", () => {
    const lines = renderFicha([], undefined);
    expect(lines).toHaveLength(8);
    expect(lines[0]).toContain("nenhuma");
    expect(lines.filter((l) => l.includes("(vazio)"))).toHaveLength(7);
    expect(lines.slice(1).map((l) => l.split(":")[0])).toEqual([
      "Cabeça", "Corpo", "Pés", "Mão", "Mão", "Acessório", "Acessório",
    ]);
  });

  it("puts a two-handed item on both hand lines and the class bonus on the class line", () => {
    const staff = piece("Cajado do Relâmpago +7", "duas_maos", 7);
    const lines = renderFicha([staff, piece("Elmo de Ferro +1", "cabeca", 1)], "Mago");
    expect(lines[0]).toContain("Mago");
    expect(lines[0]).toContain("+1");
    expect(lines[1]).toContain("Elmo de Ferro");
    expect(lines[4]).toContain("Cajado do Relâmpago");
    expect(lines[5]).toContain("Cajado do Relâmpago");
    expect(lines.filter((l) => l.includes("(vazio)"))).toHaveLength(4);
  });

  it("fills one-handed and accessory slots in order", () => {
    const lines = renderFicha(
      [piece("Adaga +1", "mao", 1), piece("Escudo de Madeira +1", "mao", 1), piece("Capa +1", "acessorio", 1)],
      undefined
    );
    expect(lines[4]).toContain("Adaga");
    expect(lines[5]).toContain("Escudo de Madeira");
    expect(lines[6]).toContain("Capa");
    expect(lines[7]).toContain("(vazio)");
  });
});
