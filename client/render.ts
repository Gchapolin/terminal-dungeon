// ============================================================================
// CLIENT RENDERING - Format game state for CLI display
// ============================================================================

import type {
  StateMessage,
  GameState,
  Card,
  Player,
  GamePhase,
} from "../shared/types.js";
import { colorize, colors } from "../shared/utils.js";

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

function printCards(cards: Card[], indexed: boolean): void {
  const boxes = cards.map((c, i) => cardBox(c, indexed ? i : undefined));
  const lines = layoutCards(boxes, process.stdout.columns || 80, cards.map((c) => BORDER[c.type]));
  for (const line of lines) console.log(line);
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
      console.log(colorize(`[EVENTO] ${event}`, "cyan"));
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
      printCards([state.fight.monster], false);
      console.log(`Poder do atacante: ${state.fight.playerPower}`);
      console.log(`Poder do Monstro: ${state.fight.monsterPower + state.fight.modifiers}`);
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
      console.log(
        `${player.name}${active}: Nív ${player.level}, Poder ${player.power}, Mão: ${player.handSize}`
      );

      if (player.equipped.length > 0) {
        console.log(`  Equipado: ${player.equipped.map((e) => `${e.name} (+${e.bonus})`).join(", ")}`);
      }
    }

    console.log();
  }

  renderHand(hand: Card[]): void {
    console.log(colorize("\n=== Sua mão ===", "bright"));

    if (hand.length === 0) {
      console.log(colorize("(vazia)", "dim"));
    } else {
      printCards(hand, true);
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

  renderAll(state: StateMessage, hand: Card[]): void {
    this.renderTable(state);
    this.renderPlayers(state);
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

