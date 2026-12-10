// ============================================================================
// TELA DIVIDIDA - on a big enough terminal: the table on the left (the round, the players, the
// fight with its cards, the piles and the hand, with the cards' art) and the chat on the right,
// where all the client's output goes. The prompt stays on the last row.
// A terminal only scrolls whole rows, not a column, so both columns are drawn by hand: only the
// last two rows scroll, where readline types.
// ============================================================================

import * as util from "util";
import type { Card, GamePhase, StateMessage } from "../shared/types.js";
import { DEFAULT_HAND_LIMIT, DEFAULT_MAX_LEVEL } from "../shared/types.js";
import { colorize, poderDoMonstro } from "../shared/utils.js";
import { CARD_WIDTH, cartaPequena, layoutCards } from "./render.js";
import type { Table } from "./hand.js";
import type { Painel } from "./menu.js";

type Cor = Parameters<typeof colorize>[1];
export type Pedaco = [string, (Cor | Cor[])?];

export const PARTE_DO_CHAT = 0.35; // share of the width for the chat, on the right
export const MENOR_TELA = { colunas: 120, linhas: 40 }; // below this the client prints as before
export const LINHAS_DOS_MONTES = 7; // its title bar and the piles, right above the hand
const ALTURA_MINIMA = 20; // the shortest card, and the height of an empty slot of the hand
const MENU_NO_CHAT = 12; // rows the action menu takes at the bottom of the chat

// The turn's track, as on a board: the current phase is lit
export const FASES: [GamePhase, string][] = [
  ["OPEN_DOOR", "Porta"],
  ["FIGHT", "Combate"],
  ["OPTIONAL_TROUBLE", "Encrenca"],
  ["LOOT", "Saque"],
  ["END_TURN", "Fim"],
];

// eslint-disable-next-line no-control-regex
export const visivel = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

// One line of colored pieces, cut to the width by its visible text (the colors take no room)
export function linha(pedacos: Pedaco[], largura: number): string {
  let resta = largura;
  let saida = "";
  for (const [texto, cor] of pedacos) {
    if (resta <= 0) break;
    const parte = texto.slice(0, resta);
    resta -= parte.length;
    saida += cor ? [cor].flat().reduce((s, c) => colorize(s, c), parte) : parte;
  }
  return saida;
}

// The visible columns [de, ate) of a colored line, its color codes kept (they take no room)
export function fatia(s: string, de: number, ate: number): string {
  let coluna = 0;
  let saida = "";
  // eslint-disable-next-line no-control-regex
  for (const parte of s.split(/(\x1b\[[0-9;]*m)/)) {
    if (parte.startsWith("\x1b[")) {
      saida += parte;
      continue;
    }
    saida += parte.slice(Math.max(0, de - coluna), Math.max(0, ate - coluna));
    coluna += parte.length;
  }
  return saida + "\x1b[0m";
}

const centrar = (t: string, w: number) => t.slice(0, w).padStart(Math.floor((w + Math.min(t.length, w)) / 2)).padEnd(w);

// A colored line broken to the width, at spaces when it can; the colors carry over
export function quebrar(l: string, largura: number): string[] {
  const texto = visivel(l);
  if (texto.length <= largura) return [l];
  const linhas: string[] = [];
  let inicio = 0;
  while (texto.length - inicio > largura) {
    const espaco = texto.lastIndexOf(" ", inicio + largura);
    const corte = espaco > inicio ? espaco : inicio + largura;
    linhas.push(fatia(l, inicio, corte));
    inicio = corte;
    while (texto[inicio] === " ") inicio++;
  }
  linhas.push(fatia(l, inicio, texto.length));
  return linhas;
}

// The chat column: the latest lines that fit, the newest at the bottom, blank rows above
export function colunaDoChat(mensagens: string[], largura: number, altura: number): string[] {
  const linhas = mensagens.flatMap((m) => quebrar(m, largura));
  const ultimas = altura > 0 ? linhas.slice(-altura) : [];
  return [...Array<string>(Math.max(0, altura - ultimas.length)).fill(""), ...ultimas];
}

// A frame as wide as the column, its title set in the top border: double for the round's plate,
// single for the arena
export function moldura(titulo: Pedaco[], dentro: Pedaco[][], largura: number, dupla: boolean): string[] {
  const [ce, h, cd, v, be, bd] = dupla ? "╔═╗║╚╝" : "┌─┐│└┘";
  const w = Math.max(0, largura - 2);
  const usado = titulo.reduce((n, [t]) => n + t.length, 0);
  const meio = (p: Pedaco[]) => {
    const l = linha(p, w - 2);
    return `${v} ${l}${" ".repeat(Math.max(0, w - 2 - visivel(l).length))} ${v}`;
  };
  return [linha([[ce + h], ...titulo, [h.repeat(Math.max(0, w - 1 - usado)) + cd]], largura), ...dentro.map(meio), be + h.repeat(w) + bd];
}

// The level track up to the max level, filled up to the player's level
export function trilhaDeNivel(nivel: number): Pedaco[] {
  const cheio = Math.max(0, Math.min(nivel, DEFAULT_MAX_LEVEL));
  return [["■".repeat(cheio), "yellow"], ["□".repeat(DEFAULT_MAX_LEVEL - cheio), "dim"]];
}

export interface Placar {
  lado: string;
  poder: number;
  monstro: number;
  contra: string;
}

// The fight as a tug of war: the heroes' share of the bar in green, the monster's in red
export function caboDeGuerra(c: Placar, largura: number): Pedaco[][] {
  const esquerda = `${c.lado} ${c.poder} `;
  const direita = ` ${c.monstro} ${c.contra}`;
  const barra = Math.max(6, largura - esquerda.length - direita.length);
  const herois = Math.round((barra * Math.max(0, c.poder)) / Math.max(1, Math.max(0, c.poder) + Math.max(0, c.monstro)));
  const dif = c.poder - c.monstro;
  const situacao: Pedaco =
    dif > 0 ? [`Vencendo por ${dif}.`, "green"] : dif === 0 ? ["Empate: o d20 decide.", "yellow"] : [`Perdendo por ${-dif}: falta +${1 - dif}.`, "red"];
  return [
    [[c.lado, "bright"], [` ${c.poder} `, "green"], ["█".repeat(herois), "green"], ["█".repeat(barra - herois), "red"], [` ${c.monstro} `, "red"], [c.contra, "bright"]],
    [situacao],
  ];
}

const nome = (s: StateMessage, id?: string) => s.players.find((p) => p.id === id)?.name ?? "?";

// The fight's score from the state: the fighter (and the accepted helper) against the monster side
export function placar(s: StateMessage): Placar | undefined {
  const f = s.fight;
  if (!f) return undefined;
  const ajudante = f.helperPower !== undefined && f.helper ? ` e ${nome(s, f.helper)}` : "";
  return {
    lado: nome(s, f.attacker) + ajudante,
    poder: f.playerPower + (f.helperPower ?? 0),
    monstro: poderDoMonstro(f),
    contra: f.monstroExtra ? `${f.monster.name} + ${f.monstroExtra.name}` : f.monster.name,
  };
}

// The cards on the table: the fight's monster and every card played into it; out of a fight, the
// Door card opened this turn
export function cartasNaMesa(s: StateMessage): { card: Card; quem: string }[] {
  const f = s.fight;
  if (f) return [{ card: f.monster, quem: f.provocado ? nome(s, f.attacker) : "porta" }, ...(f.jogadas ?? [])];
  return s.phase !== "OPEN_DOOR" && s.phase !== "LOBBY" && s.ultimaPorta ? [{ card: s.ultimaPorta.carta, quem: "porta" }] : [];
}

const TIPO_DA_CARTA: Record<Card["type"], string> = {
  monster: "MONSTRO",
  curse: "MALDIÇÃO",
  event: "EVENTO",
  class: "CLASSE",
  item: "ITEM",
  inst: "INSTANTÂNEO",
  levelup: "NÍVEL",
};

// A card in three short lines, as the discard pile shows its top card: name, type and the number
// that matters
function resumo(c: Card): [string, string, string] {
  const detalhe =
    c.type === "monster"
      ? `Nível ${c.level}`
      : c.type === "item"
        ? `+${c.bonus}`
        : c.type === "inst"
          ? c.bonus ? `+${c.bonus} na luta` : c.monster ? `${c.monster > 0 ? "+" : ""}${c.monster} no monstro` : ""
          : c.type === "levelup"
            ? `+${c.levels ?? 1} Nível`
            : "";
  return [c.name, TIPO_DA_CARTA[c.type], detalhe];
}

// A face-down pile: the card back with how many are left, and a second border as the stack's edge
function monteFechado(titulo: string, n: number, w: number): string[] {
  const dentro = w - 2;
  const topo = `╔${`═${titulo}${"═".repeat(w)}`.slice(0, dentro)}╗ `;
  if (!n) return [topo, `║${" ".repeat(dentro)}║ `, `║${centrar("acabou", dentro)}║ `, `║${" ".repeat(dentro)}║ `, `╚${"═".repeat(dentro)}╝ `, " ".repeat(w + 1)];
  return [
    topo,
    `║${"░".repeat(dentro)}║╗`,
    `║${centrar(`${n} cartas`, dentro)}║║`,
    `║${"░".repeat(dentro)}║║`,
    `╚${"═".repeat(dentro)}╝║`,
    ` ╚${"═".repeat(dentro)}╝`,
  ];
}

// A discard pile: its top card face up and how many it has
function monteAberto(titulo: string, n: number, topo: Card | undefined, w: number): string[] {
  const dentro = w - 2;
  const meio = (t: string) => `│${t.slice(0, dentro).padEnd(dentro)}│ `;
  return [
    `┌${`─${titulo}${"─".repeat(w)}`.slice(0, dentro)}┐ `,
    ...(topo ? resumo(topo).map(meio) : [meio(""), meio(centrar("vazio", dentro)), meio("")]),
    `└${"─".repeat(dentro)}┘ `,
    (n ? (n === 1 ? " 1 carta" : ` ${n} cartas`) : "").padEnd(w + 1),
  ];
}

// The piles in one row: Door and its discard, then Treasure and its discard
export function desenharMontes(m: NonNullable<StateMessage["montes"]>, largura: number): string[] {
  const w = Math.max(10, Math.min(20, Math.floor((largura - 4) / 4) - 1));
  const titulo = "── BARALHOS ";
  const pilhas: [string[], Cor | undefined][] = [
    [monteFechado(" PORTA ", m.porta, w), "cyan"],
    [monteAberto(" DESCARTE ", m.descartePorta, m.topoPorta, w), m.descartePorta ? undefined : "dim"],
    [monteFechado(" TESOURO ", m.tesouro, w), "yellow"],
    [monteAberto(" DESCARTE ", m.descarteTesouro, m.topoTesouro, w), m.descarteTesouro ? undefined : "dim"],
  ];
  return [
    linha([[titulo + "─".repeat(Math.max(0, largura - titulo.length)), "bright"]], largura),
    ...[0, 1, 2, 3, 4, 5].map((r) => linha(pilhas.flatMap(([p, cor], k): Pedaco[] => [[p[r], cor], [k === 1 ? "   " : " "]]), largura)),
  ];
}

// An empty slot of the hand, as tall as the cards beside it
function vazio(altura: number): string[] {
  const dentro = CARD_WIDTH - 2;
  const meio = (i: number) => `│${centrar(i === (altura >> 1) - 1 ? "vazio" : "", dentro)}│`;
  return [`┌${"─".repeat(dentro)}┐`, ...Array.from({ length: altura - 2 }, (_, i) => meio(i)), `└${"─".repeat(dentro)}┘`].map((l) =>
    colorize(l, "dim")
  );
}

// The hand as the game draws it: the cards with their art and their numbers, then empty slots up to
// the hand limit. When the column is too narrow they overlap like a fanned hand: each card shows its
// left edge, with its number, and the last one is whole. Cards past the limit get a red mark below.
export function desenharMao(mao: Table["hand"], largura: number): string[] {
  const acima = mao.length - DEFAULT_HAND_LIMIT;
  const titulo =
    acima > 0
      ? `── SUA MÃO (${mao.length} de ${DEFAULT_HAND_LIMIT}) ── ${acima} acima do limite: descarte no fim do turno `
      : `── SUA MÃO (${mao.length} de ${DEFAULT_HAND_LIMIT}) ── Enter na linha vazia abre as ações `;
  const cartas = mao.map(([n, c]) => cartaPequena(c, n));
  const altura = Math.max(ALTURA_MINIMA, ...cartas.map((c) => c.length));
  const caixas = [...cartas, ...Array.from({ length: Math.max(0, -acima) }, () => vazio(altura))];
  const passo = CARD_WIDTH + 1;
  const n = caixas.length;
  const cabe = n * passo - 1 <= largura;
  const k = cabe ? passo : Math.max(5, Math.floor((largura - CARD_WIDTH) / Math.max(1, n - 1)));
  const visiveis = (i: number) => (cabe || i === n - 1 ? passo : k); // columns of card i on screen
  const leque = (l: string) => fatia(caixas.map((_, i) => fatia(l, i * passo, i * passo + visiveis(i))).join(""), 0, largura);
  const marcas = caixas.map((_, i): Pedaco => [
    i >= DEFAULT_HAND_LIMIT && i < mao.length ? centrar("▲ acima do limite", visiveis(i) - 1) + " " : " ".repeat(visiveis(i)),
    "red",
  ]);
  return [
    linha([[titulo + "─".repeat(Math.max(0, largura - titulo.length)), acima > 0 ? "red" : "bright"]], largura),
    ...layoutCards(caixas, n * passo).map(leque), // one row: shorter cards padded to the tallest
    ...(acima > 0 ? [linha(marcas, largura)] : []),
  ];
}

// The top of the table: the round's plate with the turn's track, the players, the arena, and the
// cards on the table that fit in one row, the latest ones, with where each came from below
function desenharJogo(t: Table, largura: number, altura: number): string[] {
  const s = t.state;
  const c = placar(s);
  const ativo = nome(s, s.active);
  const nomes = Math.max(...s.players.map((j) => j.name.length));
  const classes = Math.max(10, ...s.players.map((j) => j.classe?.length ?? 0));
  const fases = FASES.flatMap(([fase, rotulo], i): Pedaco[] => [
    ...(i ? [[" › ", "dim"] as Pedaco] : []),
    fase === s.phase ? [`[${rotulo.toUpperCase()}]`, ["bright", "yellow"]] : [rotulo, "dim"],
  ]);
  const topo = [
    ...moldura(
      [[` RODADA ${s.rodada ?? 1} `, "bright"], [`═ turno ${s.currentTurnIndex + 1} de ${s.turnOrder.length} ═`, "dim"], [` vez de ${ativo} `, "green"]],
      [fases],
      largura,
      true
    ),
    "",
    ...s.players.map((j) => {
      const vez = j.id === s.active;
      return linha(
        [
          [vez ? " ► " : "   ", "green"],
          [j.name.padEnd(nomes), vez ? ["bright", "green"] : "bright"],
          [`  ${(j.isDead ? "morto" : j.classe ?? "sem classe").padEnd(classes)}`, j.isDead ? "red" : j.classe ? "cyan" : "dim"],
          [`  Nv ${String(j.level).padStart(2)} `],
          ...trilhaDeNivel(j.level),
          [`  Poder ${String(j.power).padStart(2)}  Mão ${j.handSize}${j.id === t.myId ? "  (você)" : ""}`],
        ],
        largura
      );
    }),
    "",
    ...(c
      ? moldura([[" ARENA ", ["bright", "red"]]], caboDeGuerra(c, largura - 4), largura, false)
      : moldura(
          [[" ARENA ", "dim"]],
          [[["A masmorra espera em silêncio.", "dim"]], [[s.phase === "OPEN_DOOR" ? `${ativo} abre a próxima porta.` : "Sem combate agora.", "dim"]]],
          largura,
          false
        )),
    "",
  ];
  const naMesa = cartasNaMesa(s).slice(-Math.max(1, Math.floor((largura + 1) / (CARD_WIDTH + 1))));
  const cartas = naMesa.length
    ? [
        ...layoutCards(naMesa.map((x) => cartaPequena(x.card)), largura).map((l) => fatia(l, 0, largura)),
        linha(naMesa.map((x): Pedaco => [centrar(x.quem === "porta" ? "da porta" : `de ${x.quem}`, CARD_WIDTH) + " ", "dim"]), largura),
      ]
    : [];
  // Short on room: the cards lose their lower lines but keep the bottom border and where they came from
  const sobra = altura - topo.length;
  const cabem = cartas.length > sobra && sobra >= 3 ? [...cartas.slice(0, sobra - 2), ...cartas.slice(-2)] : cartas;
  const todas = [...topo, ...cabem];
  return [...todas, ...Array<string>(Math.max(0, altura - todas.length)).fill("")].slice(0, Math.max(0, altura));
}

// The table column, exactly `altura` lines cut to the width: the game on top, then the piles and the
// hand, always at the bottom; a short column keeps the hand and drops from the top
export function desenharMesa(t: Table, largura: number, altura: number): string[] {
  const baixo = [...(t.state.montes ? desenharMontes(t.state.montes, largura) : []), ...desenharMao(t.hand, largura)];
  const fixo = altura > 0 ? baixo.slice(-altura) : [];
  return [...desenharJogo(t, largura, altura - fixo.length), ...fixo];
}

export const cabeNaTela = (colunas: number, linhas: number) => colunas >= MENOR_TELA.colunas && linhas >= MENOR_TELA.linhas;

type Saida = NodeJS.WritableStream & { columns?: number; rows?: number };

// The screen. It keeps everything console.log prints from the start, so the chat already has the
// lobby and the game's first events when it goes up. While it is up, console.log writes only to
// the chat column; each change is drawn once, on the next tick, and only the rows of a column that
// changed are written again.
export class Tela {
  private mensagens: string[] = [];
  private sobreposta?: string[]; // the action menu, over the bottom of the chat
  private ativa = false;
  private log = console.log; // the real one
  private antes: { esquerda: string[]; direita: string[] } = { esquerda: [], direita: [] };
  private agendada = false;

  constructor(
    private out: Saida,
    private mesa: () => Table | undefined,
    private aoMudar: () => void // the prompt is drawn again after the screen is set up
  ) {
    console.log = (...partes: unknown[]) => {
      this.guardar(util.format(...partes));
      if (this.ativa) this.agendar();
      else this.log(...partes);
    };
  }

  montada(): boolean {
    return this.ativa;
  }

  private medidas() {
    const colunas = this.out.columns || 80;
    const linhas = this.out.rows || 24;
    const chat = Math.floor(colunas * PARTE_DO_CHAT);
    return { colunas, linhas, chat, mesa: colunas - chat - 1, altura: linhas - 2 };
  }

  larguraDoChat(): number {
    return this.medidas().chat;
  }

  // On start and on every resize: only the last two rows scroll, the prompt on the last one
  montar(): void {
    this.ativa = true;
    const { linhas } = this.medidas();
    this.out.write(`\x1b[2J\x1b[${linhas - 1};${linhas}r\x1b[${linhas};1H`);
    this.antes = { esquerda: [], direita: [] };
    this.desenhar();
    this.aoMudar();
  }

  // Back to the plain terminal, with the chat's last lines printed so nothing is lost
  desmontar(): void {
    if (!this.ativa) return;
    this.ativa = false;
    this.sobreposta = undefined;
    this.out.write(`\x1b[r\x1b[2J\x1b[H`);
    for (const m of this.mensagens.slice(-(this.out.rows || 24))) this.log(m);
    this.aoMudar();
  }

  private guardar(texto: string): void {
    for (const l of texto.split("\n")) if (l || this.mensagens.at(-1)) this.mensagens.push(l); // no runs of blank lines
    this.mensagens.splice(0, Math.max(0, this.mensagens.length - 1000));
  }

  // Where the action menu is drawn while the screen is up: at the bottom of the chat
  painel(): Painel {
    return {
      largura: () => this.medidas().chat,
      altura: () => Math.min(MENU_NO_CHAT, this.medidas().altura),
      mostrar: (linhas) => {
        this.sobreposta = linhas;
        this.agendar();
      },
      esconder: () => {
        this.sobreposta = undefined;
        this.agendar();
      },
    };
  }

  agendar(): void {
    if (this.agendada) return;
    this.agendada = true;
    setImmediate(() => {
      this.agendada = false;
      this.desenhar();
    });
  }

  // Saves the cursor, writes the rows that changed in each column and the bar under them, puts the
  // cursor back
  desenhar(): void {
    const t = this.mesa();
    if (!this.ativa || !t) return;
    const { colunas, chat, mesa, altura } = this.medidas();
    const esquerda = desenharMesa(t, mesa, altura).map((l) => `${l}\x1b[0m${" ".repeat(Math.max(0, mesa - visivel(l).length))}${colorize("│", "dim")}`);
    const menu = this.sobreposta ? [colorize("─".repeat(chat), "dim"), ...this.sobreposta] : [];
    const direita = [...colunaDoChat(this.mensagens, chat, altura - menu.length), ...menu];
    let saida = "";
    for (let i = 0; i < altura; i++) {
      if (esquerda[i] !== this.antes.esquerda[i]) saida += `\x1b[${i + 1};1H${esquerda[i]}`;
      if (direita[i] !== this.antes.direita[i]) saida += `\x1b[${i + 1};${mesa + 2}H\x1b[0m\x1b[K${direita[i]}\x1b[0m`;
    }
    const barra = "─".repeat(mesa) + "┴" + "─".repeat(Math.max(0, colunas - mesa - 1));
    saida += `\x1b[${altura + 1};1H\x1b[2K${colorize(barra, "dim")}`;
    this.antes = { esquerda, direita };
    this.out.write(`\x1b7${saida}\x1b8`);
  }
}
