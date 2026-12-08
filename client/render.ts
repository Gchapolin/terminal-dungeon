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
  Slot,
} from "../shared/types.js";
import { ROTULO_ESPACO, bonusDeClasse } from "../shared/classes.js";
import { colorize, colors, poderDoMonstro } from "../shared/utils.js";

// ============================================================================
// CARD FRAMES - fixed-width boxes, laid out side by side
// ============================================================================

type Color = keyof typeof colors;

export const CARD_WIDTH = 24;
const TEXT_WIDTH = CARD_WIDTH - 4; // border plus one space on each side

// ponytail: one small art per card type; per-card art (e.g. game-icons.net) can replace it
const ART: Record<Card["type"], string[]> = {
  monster: [" /\\___/\\", "( o   o )", " \\  ^  /"],
  item: ["    /|", "o==[ |======-", "    \\|"],
  curse: [" .-\"\"\"-.", "( x   x )", " `-...-'"],
  event: ["  \\ | /", " -- * --", "  / | \\"],
  inst: ["   _/", "  /_", "   /"],
  levelup: ["  ^", " /|\\", "  |"],
  class: [" _/\\_", "|_[]_|", "  ||"],
};

// ponytail: item art picked by a word in the name; move to an `art` field in the decks if this list grows
const ITEM_ART: [RegExp, string[]][] = [
  [/armadura|cota/i, [" /\\___/\\", " | |_| |", " \\_____/"]],
  [/escudo/i, [" |~~~~~|", " |  +  |", "  \\___/"]],
  [/elmo/i, ["  .---.", " /_____\\", " |_| |_|"]],
  [/coroa/i, [" /\\ /\\ /\\", " | <> <> |", " |_______|"]],
  [/botas/i, ["  |  |", "  |  |__", "  |_____)"]],
  [/anel/i, ["  .<>.", " (    )", "  `--'"]],
  [/amuleto/i, [" \\    /", "  \\  /", "  (<>)"]],
  [/capa|manto/i, ["   ___", "  /   \\", " /_____\\"]],
  [/manopla/i, ["  _|||_", " |     |", " |_____|"]],
  [/varinha|cajado/i, ["      *", "    //", "  //"]],
];

function artFor(card: Card): string[] {
  if (card.type === "item") {
    for (const [pattern, art] of ITEM_ART) if (pattern.test(card.name)) return art;
  }
  return ART[card.type];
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
    : "O jogo começou! Digite 'view all' para ver a mesa e a sua mão, ou 'help' para ver os comandos.";
}

const BORDER: Record<Card["type"], Color> = {
  monster: "red",
  curse: "magenta",
  event: "cyan",
  item: "yellow",
  inst: "blue",
  levelup: "green",
  class: "white",
};

function cardDetails(card: Card): { typeLine: string; body: string[] } {
  switch (card.type) {
    case "monster": {
      const loot = card.treasures === 1 ? "1 tesouro" : `${card.treasures} tesouros`;
      const body = [card.text, `Vence: ${card.reward} e ${loot}`];
      if (card.penalty) body.push(`Perde: ${card.penalty}`);
      return { typeLine: `Monstro, Nível ${card.level}`, body };
    }
    case "item":
      return { typeLine: `Item, +${card.bonus}`, body: [card.text] };
    case "curse":
      return { typeLine: "Maldição", body: [card.effect] };
    case "event":
      return { typeLine: "Evento", body: [card.effect] };
    case "inst":
      return { typeLine: "Instantâneo", body: [card.effect] };
    case "levelup":
      return { typeLine: "Subir de nível", body: [card.effect] };
    case "class":
      return { typeLine: "Classe", body: [card.text] };
  }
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

// Plain lines (no color codes), each exactly CARD_WIDTH wide
export function cardBox(card: Card, index?: number): string[] {
  const row = (text = "") => `│ ${text.padEnd(TEXT_WIDTH)} │`;
  const label = index === undefined ? "" : `[${index}]`;
  const { typeLine, body } = cardDetails(card);
  const art = artFor(card);
  const artIndent = " ".repeat(Math.floor((TEXT_WIDTH - Math.max(...art.map((l) => l.length))) / 2));
  return [
    `╭─${label}${"─".repeat(CARD_WIDTH - 3 - label.length)}╮`,
    ...wrap(card.name, TEXT_WIDTH).map(row),
    row(),
    ...art.map((l) => row(artIndent + l)),
    row(),
    ...[typeLine, ...body].flatMap((t) => wrap(t, TEXT_WIDTH)).map(row),
    `╰${"─".repeat(CARD_WIDTH - 2)}╯`,
  ];
}

function paintBorder(lines: string[], color: Color): string[] {
  const last = lines.length - 1;
  return lines.map((l, i) =>
    i === 0 || i === last
      ? colorize(l, color)
      : colorize(l[0], color) + l.slice(1, -1) + colorize(l[l.length - 1], color)
  );
}

// Rows of cards that fit the terminal width; shorter cards are padded to the row's height
export function layoutCards(boxes: string[][], columns: number, borderColors?: Color[]): string[] {
  const perRow = Math.max(1, Math.floor((columns + 1) / (CARD_WIDTH + 1)));
  const blank = `│${" ".repeat(CARD_WIDTH - 2)}│`;
  const lines: string[] = [];
  for (let start = 0; start < boxes.length; start += perRow) {
    const row = boxes.slice(start, start + perRow);
    const height = Math.max(...row.map((b) => b.length));
    const padded = row.map((b, i) => {
      const box = [...b.slice(0, -1), ...Array<string>(height - b.length).fill(blank), b[b.length - 1]];
      return borderColors ? paintBorder(box, borderColors[start + i]) : box;
    });
    for (let y = 0; y < height; y++) lines.push(padded.map((b) => b[y]).join(" "));
  }
  return lines;
}

function printCards(cards: Card[], numbers?: number[]): void {
  const boxes = cards.map((c, i) => cardBox(c, numbers?.[i]));
  const lines = layoutCards(boxes, process.stdout.columns || 80, cards.map((c) => BORDER[c.type]));
  for (const line of lines) console.log(line);
}

// The equipment sheet: one class line, then head, body, feet, 2 hands, 2 accessories.
// A two-handed item shows on both hand lines.
export function renderFicha(equipados: ItemCard[], classe?: ClassName): string[] {
  const bySlot = (slot: Slot) => equipados.filter((i) => i.slot === slot);
  const hands = bySlot("duas_maos").length > 0 ? [bySlot("duas_maos")[0], bySlot("duas_maos")[0]] : bySlot("mao").slice(0, 2);
  const row = (slot: Slot, item?: ItemCard, extra = "") =>
    `${ROTULO_ESPACO[slot === "duas_maos" ? "mao" : slot]}: ${item ? `${item.name}${extra}` : "(vazio)"}`;
  const bonus = bonusDeClasse(equipados, classe);
  return [
    classe ? `Classe: ${classe} (bônus de classe +${bonus}, itens compatíveis)` : "Classe: nenhuma",
    row("cabeca", bySlot("cabeca")[0]),
    row("corpo", bySlot("corpo")[0]),
    row("pes", bySlot("pes")[0]),
    row("mao", hands[0], hands[0]?.slot === "duas_maos" ? " (duas mãos)" : ""),
    row("mao", hands[1], hands[1]?.slot === "duas_maos" ? " (duas mãos)" : ""),
    row("acessorio", bySlot("acessorio")[0]),
    row("acessorio", bySlot("acessorio")[1]),
  ];
}

// Game master lines (narration and next-step hints)
export function mestreLine(text: string): string {
  return colorize(`[MESTRE] ${text}`, "magenta");
}

export function eventLine(event: string): string {
  return event.startsWith("Mestre: ")
    ? mestreLine(event.slice("Mestre: ".length))
    : colorize(`[EVENTO] ${event}`, "cyan");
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
      printCards(state.fight.monstroExtra ? [state.fight.monster, state.fight.monstroExtra] : [state.fight.monster]);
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
  renderHand(hand: [number, Card][], title = "=== Sua mão ==="): void {
    console.log(colorize(`\n${title}`, "bright"));

    if (hand.length === 0) {
      console.log(colorize("(vazia)", "dim"));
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

