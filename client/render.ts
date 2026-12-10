// ============================================================================
// CLIENT RENDERING - Format game state for CLI display
// ============================================================================

import * as readline from "readline";
import type {
  StateMessage,
  Card,
  ClassName,
  GamePhase,
  ItemCard,
  Maldicao,
  Slot,
} from "../shared/types.js";
import { ROTULO_ESPACO, bonusDeClasse } from "../shared/classes.js";
import { colorize, lerD20, poderDoMonstro } from "../shared/utils.js";
import { LARGURA_ARTE, LARGURA_DADO, dado, ilustracao, linhasDaArte, metade } from "./arte.js";

// ============================================================================
// CARDS - illustration from decks/arte (see client/arte.ts); frame and texts from the card data
// ============================================================================

type Cor = [number, number, number];
const fg = (c: Cor) => `\x1b[38;2;${c.join(";")}m`;
const bg = (c: Cor) => `\x1b[48;2;${c.join(";")}m`;
const RESET = "\x1b[0m";
const OURO: Cor = [212, 170, 80];
const FUNDO: Cor = [30, 24, 22];
const CREME: Cor = [236, 226, 200];
const CINZA: Cor = [150, 138, 120];
const VERMELHO: Cor = [226, 84, 70];
const VERDE: Cor = [140, 200, 90];
const AMARELO: Cor = [244, 204, 92];
const AZUL: Cor = [120, 170, 230];
const ROXO: Cor = [190, 110, 220];
const SOMBRA: Cor = [22, 18, 26];

const TIPO: Record<Card["type"], [string, Cor]> = {
  monster: ["MONSTRO", VERMELHO],
  curse: ["MALDIÇÃO", ROXO],
  event: ["EVENTO", AZUL],
  class: ["CLASSE", AMARELO],
  item: ["ITEM", VERDE],
  inst: ["INSTANTÂNEO", AZUL],
  levelup: ["SUBIR DE NÍVEL", AMARELO],
};

export const CARD_WIDTH = 24; // hand-sized card
export const CARTA_GRANDE = LARGURA_ARTE + 2; // the card as printed

// Lines of a frame with inner width w; each one is exactly w + 2 columns on screen
function moldura(w: number) {
  const L = `${fg(OURO)}${bg(FUNDO)}║`;
  const R = `${fg(OURO)}${bg(FUNDO)}║${RESET}`;
  const linha = (...partes: [Cor, string][]) =>
    `${L}${partes.map(([c, t]) => fg(c) + t).join("")}${" ".repeat(w - partes.reduce((n, [, t]) => n + t.length, 0))}${R}`;
  return {
    linha,
    borda: (s: string) => `${fg(OURO)}${bg(FUNDO)}${s}${RESET}`,
    lados: (corE: Cor, esq: string, corD: Cor, dir: string): string =>
      linha([corE, esq], [corE, " ".repeat(w - esq.length - dir.length)], [corD, dir]),
    dentro: (s: string) => `${L}${s}${R}`,
  };
}

function semArte(w: number, altura: number, meio = "sem ilustração"): string[] {
  const esq = " ".repeat(Math.floor((w - meio.length) / 2));
  return Array.from({ length: altura }, (_, i) => `${bg(SOMBRA)}${fg(CINZA)}${(i === altura >> 1 ? esq + meio : "").padEnd(w)}${RESET}`);
}

const codigo = (card: Card) => card.id.replace(/-\d+$/, ""); // copies share the code

function textosPequenos(card: Card): [Cor, string][] {
  switch (card.type) {
    case "monster": {
      const loot = card.treasures === 1 ? "1 tesouro" : `${card.treasures} tesouros`;
      const out: [Cor, string][] = [[AMARELO, `Nível ${card.level}`], [CREME, card.text], [VERDE, `Vence: ${card.reward} e ${loot}`]];
      if (card.penalty) out.push([VERMELHO, `Perde: ${card.penalty}`]);
      return out;
    }
    case "item":
      return [[AMARELO, `Bônus +${card.bonus}`], [CREME, card.text]];
    case "class":
      return [[CREME, card.text]];
    default:
      return [[CREME, card.effect]];
  }
}

// Half-size illustration, as on hand cards; without one, a dark box with a note
function artePequena(card: Pick<Card, "id"> | undefined, nota: string): string[] {
  const px = card && ilustracao(card);
  return px ? linhasDaArte(metade(px.map((row) => row.slice(1, -1)))) : semArte(CARD_WIDTH - 2, 12, nota);
}

// Hand-sized card: half-size illustration and every text, nothing cut
export function cartaPequena(card: Card, index?: number): string[] {
  const w = CARD_WIDTH - 2;
  const m = moldura(w);
  const label = index === undefined ? "" : `[${index}]`;
  const [tipo, corTipo] = TIPO[card.type];
  const nome = wrap(card.name.toUpperCase(), w - 2);
  while (nome.length < 2) nome.push(""); // keeps the dividers lined up across a row
  return [
    m.borda(`╔═${label}${"═".repeat(w - 1 - label.length)}╗`),
    m.lados(CINZA, ` ${codigo(card)}`, corTipo, `${tipo} `),
    ...nome.map((l) => m.linha([AMARELO, ` ${l}`])),
    m.borda(`╟${"─".repeat(w)}╢`),
    ...artePequena(card, "sem ilustração").map(m.dentro),
    m.borda(`╟${"─".repeat(w)}╢`),
    ...textosPequenos(card)
      .filter(([, t]) => t)
      .flatMap(([cor, t]) => wrap(t, w - 2).map((l) => m.linha([cor, ` ${l}`]))),
    m.borda(`╚${"═".repeat(w)}╝`),
  ];
}

function campos(card: Card): [Cor, string, string][] {
  switch (card.type) {
    case "monster": {
      const out: [Cor, string, string][] = [];
      if (card.penalty) out.push([VERMELHO, "PENALIDADE", card.penalty]);
      out.push([VERDE, "RECOMPENSA", card.reward], [AMARELO, "TESOUROS", String(card.treasures)]);
      return out;
    }
    case "item":
      return [[VERDE, "BÔNUS", `+${card.bonus}`], [AMARELO, "ESPAÇO", ROTULO_ESPACO[card.slot]]];
    case "class":
      return [[AMARELO, "HABILIDADE", card.text]];
    default:
      return [[AZUL, "EFEITO", card.effect]];
  }
}

// The card as printed: full-size illustration, the flavor text, then its fields
export function cartaGrande(card: Card): string[] {
  const w = LARGURA_ARTE;
  const m = moldura(w);
  const [tipo, corTipo] = TIPO[card.type];
  const canto = card.type === "monster" ? `NÍVEL ${card.level} ` : card.type === "item" ? `+${card.bonus} ` : "";
  const px = ilustracao(card);
  const regua = m.borda(`╟${"─".repeat(w)}╢`);
  const out = [
    m.borda(`╔${"═".repeat(w)}╗`),
    m.lados(CINZA, ` ${codigo(card)}`, corTipo, `${tipo} `),
    ...wrap(card.name.toUpperCase(), w - 2 - canto.length).map((l, i) => m.lados(AMARELO, ` ${l}`, CREME, i === 0 ? canto : "")),
    m.borda(`╠${"═".repeat(w)}╣`),
    ...(px ? linhasDaArte(px) : semArte(w, 3)).map(m.dentro),
  ];
  const citacao = card.type === "class" ? undefined : card.text;
  if (citacao) {
    out.push(regua);
    for (const q of wrap(`"${citacao.replace(/\.$/, "")}"`, w - 4)) {
      const esq = " ".repeat(Math.floor((w - q.length) / 2));
      out.push(m.dentro(`${bg([58, 46, 38])}${fg([200, 190, 160])}${(esq + q).padEnd(w)}`));
    }
  }
  out.push(regua);
  for (const [cor, rotulo, valor] of campos(card)) {
    wrap(valor, w - 13).forEach((t, i) => out.push(m.linha([cor, i === 0 ? ` ${rotulo.padEnd(11)} ` : " ".repeat(13)], [CREME, t])));
  }
  out.push(regua, m.linha([CINZA, ` Faixa ${card.tier}`]), m.borda(`╚${"═".repeat(w)}╝`));
  return out;
}

const PHASE_NAMES: Record<GamePhase, string> = {
  LOBBY: "Sala de espera",
  OPEN_DOOR: "Abrir a Porta",
  FIGHT: "Combate",
  OPTIONAL_TROUBLE: "Procurar Encrenca",
  LOOT: "Saquear a Sala",
  END_TURN: "Encerrar o Turno",
};

export function phaseName(phase: GamePhase): string {
  return PHASE_NAMES[phase] ?? phase;
}

// Shown on WELCOME: one arrives on joining the lobby and another when the game starts
export function welcomeHint(phase: GamePhase): string {
  return phase === "LOBBY"
    ? "O jogo vai começar em breve! Digite 'help' para ver os comandos."
    : "O jogo começou! Aperte Enter numa linha vazia para escolher uma ação no menu, ou digite 'help' para ver os comandos.";
}

// Word wrap; a word wider than the line is split
function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(/\s+/)) {
    while (word.length > width) {
      if (line) lines.push(line);
      line = "";
      lines.push(word.slice(0, width));
      word = word.slice(width);
    }
    if (!word) continue;
    if (!line) line = word;
    else if (line.length + 1 + word.length <= width) line += " " + word;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Rows of cards that fit the terminal width; shorter cards get blank lines before the bottom border
export function layoutCards(boxes: string[][], columns: number): string[] {
  const perRow = Math.max(1, Math.floor((columns + 1) / (CARD_WIDTH + 1)));
  const blank = moldura(CARD_WIDTH - 2).linha();
  const lines: string[] = [];
  for (let start = 0; start < boxes.length; start += perRow) {
    const row = boxes.slice(start, start + perRow);
    const height = Math.max(...row.map((b) => b.length));
    const padded = row.map((b) => [...b.slice(0, -1), ...Array<string>(height - b.length).fill(blank), b[b.length - 1]]);
    for (let y = 0; y < height; y++) lines.push(padded.map((b) => b[y]).join(" "));
  }
  return lines;
}

// Columns the output has: the terminal's, or the chat column's while the split screen is up
let colunasDaSaida = () => process.stdout.columns || 80;
export const larguraDaSaida = () => colunasDaSaida();
export function usarLarguraDaSaida(colunas?: () => number): void {
  colunasDaSaida = colunas ?? (() => process.stdout.columns || 80);
}

function printCards(cards: Card[], numbers?: number[]): void {
  const boxes = cards.map((c, i) => cartaPequena(c, numbers?.[i]));
  for (const line of layoutCards(boxes, larguraDaSaida())) console.log(line);
}

// The 7 slots in sheet order with the item in each: head, body, feet, 2 hands, 2 accessories.
// A two-handed item fills both hands.
function espacos(equipados: ItemCard[]): [string, ItemCard | undefined][] {
  const bySlot = (slot: Slot) => equipados.filter((i) => i.slot === slot);
  const hands = bySlot("duas_maos").length > 0 ? [bySlot("duas_maos")[0], bySlot("duas_maos")[0]] : bySlot("mao").slice(0, 2);
  return [
    [ROTULO_ESPACO.cabeca, bySlot("cabeca")[0]],
    [ROTULO_ESPACO.corpo, bySlot("corpo")[0]],
    [ROTULO_ESPACO.pes, bySlot("pes")[0]],
    [ROTULO_ESPACO.mao, hands[0]],
    [ROTULO_ESPACO.mao, hands[1]],
    [ROTULO_ESPACO.acessorio, bySlot("acessorio")[0]],
    [ROTULO_ESPACO.acessorio, bySlot("acessorio")[1]],
  ];
}

const linhaDaClasse = (equipados: ItemCard[], classe?: ClassName) =>
  classe ? `Classe: ${classe} (bônus de classe +${bonusDeClasse(equipados, classe)}, itens compatíveis)` : "Classe: nenhuma";

// The equipment sheet as text: the class line, then one line per slot
export function renderFicha(equipados: ItemCard[], classe?: ClassName): string[] {
  return [
    linhaDaClasse(equipados, classe),
    ...espacos(equipados).map(([rotulo, item]) =>
      `${rotulo}: ${item ? `${item.name}${item.slot === "duas_maos" ? " (duas mãos)" : ""}` : "(vazio)"}`
    ),
  ];
}

// A small frame: its title on top, the card's illustration at hand-card scale, then its name and a footer
function quadro(titulo: string, carta: Pick<Card, "id"> | undefined, vazio: string, nome: string | undefined, rodape: string): string[] {
  const w = CARD_WIDTH - 2;
  const m = moldura(w);
  const rotulo = titulo.toUpperCase();
  const linhas = nome ? wrap(nome.toUpperCase(), w - 2) : [];
  while (linhas.length < 2) linhas.push("");
  return [
    m.borda(`╔═${rotulo}${"═".repeat(w - 1 - rotulo.length)}╗`),
    ...artePequena(carta, carta ? "sem ilustração" : vazio).map(m.dentro),
    m.borda(`╟${"─".repeat(w)}╢`),
    ...linhas.map((l) => m.linha([AMARELO, ` ${l}`])),
    m.linha([VERDE, rodape]),
    m.borda(`╚${"═".repeat(w)}╝`),
  ];
}

// One slot: its name on top, the item's illustration, then the item's name and bonus
function quadroDoEspaco(rotulo: string, item?: ItemCard): string[] {
  const bonus = item ? ` +${item.bonus}${item.slot === "duas_maos" ? ", duas mãos" : ""}` : "";
  return quadro(rotulo, item, "vazio", item?.name, bonus);
}

export interface Resumo {
  nome: string;
  nivel: number;
  poder: number;
  itens: number; // power from equipped items
  bonusClasse: number;
  classe?: ClassName;
  classeCodigo?: string; // the class card's code, for its art
  mao: number; // cards in hand
  fase: string;
  suaVez: boolean;
  maldicoes?: Maldicao[];
}

// The status summary, a frame the size of the slot frames
function quadroResumo(r: Resumo): string[] {
  const w = CARD_WIDTH - 2;
  const m = moldura(w);
  const campo = (cor: Cor, rotulo: string, valor: string) =>
    wrap(valor, w - 10).map((t, i) => m.linha([cor, i === 0 ? ` ${rotulo.padEnd(8)} ` : " ".repeat(10)], [CREME, t]));
  return [
    m.borda(`╔═RESUMO${"═".repeat(w - 7)}╗`),
    ...wrap(r.nome.toUpperCase(), w - 2).map((l) => m.linha([AMARELO, ` ${l}`])),
    m.linha(),
    ...campo(AMARELO, "Nível", String(r.nivel)),
    ...campo(VERDE, "Poder", String(r.poder)),
    ...campo(CINZA, "  itens", `+${r.itens}`),
    ...campo(CINZA, "  classe", `+${r.bonusClasse}`),
    m.linha(),
    ...campo(CREME, "Mão", `${r.mao} ${r.mao === 1 ? "carta" : "cartas"}`),
    ...campo(CREME, "Fase", r.fase),
    ...campo(CREME, "Sua vez", r.suaVez ? "sim" : "não"),
    ...(r.maldicoes ?? []).flatMap((mal) => [
      m.linha(),
      ...wrap(mal.nome.toUpperCase(), w - 2).map((l) => m.linha([VERMELHO, ` ${l}`])),
      m.linha([VERMELHO, ` Próximo combate: ${mal.combate}`]),
    ]),
    m.borda(`╚${"═".repeat(w)}╝`),
  ];
}

// The class card in a frame like the slots, with the class bonus under its name
function quadroClasse(r: Resumo): string[] {
  const carta = r.classeCodigo ? { id: r.classeCodigo } : undefined;
  return quadro("Classe", carta, "nenhuma", r.classe, r.classe ? ` bônus de classe +${r.bonusClasse}` : "");
}

// The status with pictures: the summary and the class on top, the 7 slot frames below
export function fichaDesenhada(equipados: ItemCard[], resumo: Resumo, colunas: number): string[] {
  return [
    ...layoutCards([quadroResumo(resumo), quadroClasse(resumo)], colunas),
    ...layoutCards(espacos(equipados).map(([rotulo, item]) => quadroDoEspaco(rotulo, item)), colunas),
  ];
}

// Game master lines (narration and next-step hints)
export function mestreLine(text: string): string {
  return colorize(`[MESTRE] ${text}`, "magenta");
}

// A d20 roll also draws both dice: the monster's, then the player's
export function eventLine(event: string, colunas = larguraDaSaida()): string {
  if (event.startsWith("Mestre: ")) return mestreLine(event.slice("Mestre: ".length));
  const linha = colorize(`[EVENTO] ${event}`, "cyan");
  const rolagem = lerD20(event);
  const doMonstro = rolagem && dado(rolagem.dadoMonstro);
  const doJogador = rolagem && dado(rolagem.dado);
  if (!rolagem || !doMonstro || !doJogador) return linha;
  return [
    linha,
    ...desenhoDosDados(
      [
        [`${rolagem.monstros}: ${rolagem.dadoMonstro}`, doMonstro],
        [`${rolagem.jogador}: ${rolagem.dado}`, doJogador],
      ],
      colunas
    ),
  ].join("\n");
}

// Side by side when both fit, else one under the other; each with its name below
function desenhoDosDados(lados: [string, string[]][], colunas: number): string[] {
  const espaco = "    ";
  const rotulo = (s: string) => (" ".repeat(Math.max(0, Math.floor((LARGURA_DADO - s.length) / 2))) + s).padEnd(LARGURA_DADO);
  const [[nomeA, a], [nomeB, b]] = lados;
  if (colunas >= LARGURA_DADO * 2 + espaco.length) {
    return [...a.map((l, i) => l + espaco + b[i]), colorize(rotulo(nomeA) + espaco + rotulo(nomeB), "bright")];
  }
  return [...a, colorize(rotulo(nomeA), "bright"), ...b, colorize(rotulo(nomeB), "bright")];
}

// Async output would land after the "> " prompt and leave the user typing on a line
// with no prompt: clear the line, print, then redraw the prompt with the typed input.
export function printAbovePrompt(
  rl: { prompt(preserveCursor?: boolean): void },
  out: NodeJS.WritableStream,
  print: () => void
): void {
  readline.clearLine(out, 0);
  readline.cursorTo(out, 0);
  print();
  rl.prompt(true);
}

export class Renderer {
  semArte = false; // the split screen is up: the hand and the fight's cards are on the table, not in the chat
  private followMode: "none" | "table" | "feed" = "none";
  private eventFeed: string[] = [];
  private lastState?: StateMessage;

  addEvent(event: string): void {
    this.eventFeed.push(event);
    if (this.eventFeed.length > 100) {
      this.eventFeed.shift();
    }

    if (this.followMode === "feed") {
      console.log(eventLine(event));
    }
  }

  updateState(state: StateMessage): void {
    this.lastState = state;

    if (this.followMode === "table") {
      this.renderTable(state);
    }
  }

  renderTable(state: StateMessage): void {
    console.log(colorize("\n=== Mesa ===", "bright"));
    console.log(`Fase: ${colorize(phaseName(state.phase), "yellow")}`);
    console.log(
      `Vez de: ${colorize(
        state.players.find((p) => p.id === state.active)?.name || "?",
        "green"
      )}`
    );
    console.log(`Revisão: ${state.rev}`);

    if (state.fight) {
      console.log(colorize("\n--- Combate ---", "red"));
      const monstros = state.fight.monstroExtra ? [state.fight.monster, state.fight.monstroExtra] : [state.fight.monster];
      if (this.semArte) console.log(`Monstro: ${monstros.map((m) => `${m.name} (Nível ${m.level})`).join(" e ")}`);
      else printCards(monstros);
      console.log(`Poder do atacante: ${state.fight.playerPower}`);
      console.log(`Poder do Monstro: ${poderDoMonstro(state.fight)}`);
      if (state.fight.helper) {
        console.log(`Ajudante: ${state.fight.helper} (Poder: ${state.fight.helperPower || 0})`);
      }
    }

    console.log();
  }

  renderPlayers(state: StateMessage): void {
    console.log(colorize("\n=== Jogadores ===", "bright"));

    for (const player of state.players) {
      const active = player.id === state.active ? colorize(" [ATIVO]", "green") : "";
      const classe = player.classe ? ` (${player.classe})` : "";
      console.log(
        `${player.name}${classe}${active}: Nív ${player.level}, Poder ${player.power}, Mão: ${player.handSize}`
      );

      if (player.equipped.length > 0) {
        console.log(`  Equipado: ${player.equipped.map((e) => `${e.name} (+${e.bonus})`).join(", ")}`);
      }
    }

    console.log();
  }

  // Each card is drawn with its hand number
  // The card just turned up at the Door, as everyone at the table sees it
  renderPorta(card: Card): void {
    if (this.semArte) return console.log(colorize(`Carta da Porta: ${card.name}`, "bright"));
    console.log(colorize("\nCarta da Porta:", "bright"));
    this.renderCartaGrande(card);
  }

  renderCartaGrande(card: Card): void {
    for (const line of cartaGrande(card)) console.log(line);
  }

  renderHand(hand: [number, Card][], title = "=== Sua mão ==="): void {
    console.log(colorize(`\n${title}`, "bright"));

    if (hand.length === 0) {
      console.log(colorize("(vazia)", "dim"));
    } else if (this.semArte) {
      console.log(hand.map(([n, card]) => `[${n}] ${card.name}`).join("  "));
    } else {
      printCards(hand.map(([, card]) => card), hand.map(([n]) => n));
    }

    console.log();
  }

  renderFeed(count: number = 10): void {
    console.log(colorize("\n=== Histórico de eventos ===", "bright"));

    const start = Math.max(0, this.eventFeed.length - count);
    const events = this.eventFeed.slice(start);

    if (events.length === 0) {
      console.log(colorize("(nenhum evento)", "dim"));
    } else {
      for (const event of events) {
        console.log(`  ${event}`);
      }
    }

    console.log();
  }

  renderAll(state: StateMessage, hand: [number, Card][], myId?: string): void {
    this.renderTable(state);
    this.renderPlayers(state);
    const me = state.players.find((p) => p.id === myId);
    if (me) {
      console.log(colorize("=== Sua ficha ===", "bright"));
      for (const line of renderFicha(me.equipped, me.classe)) console.log(`  ${line}`);
      console.log();
    }
    this.renderHand(hand);
  }

  setFollowMode(mode: "none" | "table" | "feed"): void {
    this.followMode = mode;
    console.log(colorize(`Modo de acompanhamento: ${mode}`, "cyan"));
  }

  getFollowMode(): string {
    return this.followMode;
  }
}

