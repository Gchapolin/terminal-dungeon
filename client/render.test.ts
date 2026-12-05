import { describe, it, expect, vi } from "vitest";
import { CARD_WIDTH, Renderer, cardBox, layoutCards, welcomeHint } from "./render.js";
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

// Text inside the border, as one string
function body(lines: string[]): string {
  return lines
    .slice(1, -1)
    .map((l) => l.slice(1, -1).trim())
    .filter(Boolean)
    .join(" ");
}

describe("cardBox", () => {
  it("draws every line with the same width", () => {
    for (const card of [goblin, longName, curse]) {
      for (const line of cardBox(card)) {
        expect(line.length).toBe(CARD_WIDTH);
      }
    }
  });

  it("shows the monster's level, reward and penalty", () => {
    const text = body(cardBox(goblin));
    expect(text).toContain("Goblin Mirrado");
    expect(text).toContain("Nível 2");
    expect(text).toContain("Vence: +1 Nível e 1 tesouro");
    expect(text).toContain("Perde: Descarte 1 carta.");
  });

  it("wraps a long name instead of cutting it", () => {
    expect(body(cardBox(longName))).toContain("Esconderijo Épico de Tesouros");
  });

  it("wraps a long effect without losing words", () => {
    expect(body(cardBox(curse))).toContain(curse.effect);
  });

  it("puts the hand index on the top border", () => {
    expect(cardBox(goblin, 3)[0]).toContain("[3]");
    expect(cardBox(goblin)[0]).not.toContain("[");
  });

  it("draws every card of the real decks at the same width", () => {
    const decks = [...loadDecksFromDir("decks/doors", "doors").values(), ...loadDecksFromDir("decks/treasures", "treasures").values()];
    const cards = decks.flatMap((d) => d.cards);
    expect(cards.length).toBeGreaterThan(0);
    for (const card of cards) {
      for (const line of cardBox(card, 9)) expect(line.length, `${card.id}: ${line}`).toBe(CARD_WIDTH);
    }
  });

  it("gives armor, shields, rings and the like their own art instead of the sword", () => {
    const item = (name: string): ItemCard => ({ id: "T", tier: 1, type: "item", name, bonus: 1, text: "x" });
    expect(body(cardBox(item("Espada Curta +3")))).toContain("o==[");
    for (const name of ["Armadura de Couro +1", "Escudo de Madeira +2", "Anel da Força +1", "Capa +1", "Botas da Velocidade +1"]) {
      expect(body(cardBox(item(name))), name).not.toContain("o==[");
    }
  });

  it("has no color codes, so widths stay measurable", () => {
    expect(cardBox(goblin).join("")).not.toContain("\x1b");
  });
});

describe("layoutCards", () => {
  const boxes = [goblin, longName, curse, goblin, longName].map((c, i) => cardBox(c, i));

  it("fits as many cards per row as the terminal width allows", () => {
    const lines = layoutCards(boxes, 80);
    // 80 columns hold 3 cards of 24 plus gaps: rows of 3 and 2
    const tops = lines.filter((l) => l.startsWith("╭"));
    expect(tops).toHaveLength(2);
    expect(tops[0].match(/╭/g)).toHaveLength(3);
    expect(tops[1].match(/╭/g)).toHaveLength(2);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(80);
  });

  it("pads shorter cards so a row's borders line up", () => {
    const lines = layoutCards([cardBox(goblin), cardBox(curse)], 80);
    const last = lines[lines.length - 1];
    expect(last.match(/╰/g)).toHaveLength(2);
  });

  it("still shows one card per row on a narrow terminal", () => {
    const lines = layoutCards(boxes.slice(0, 2), 10);
    expect(lines.filter((l) => l.startsWith("╭"))).toHaveLength(2);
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
    handler.setState(state);
    expect(printed(() => handler.execute("status"))).toContain("Fase: Abrir a Porta");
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
});
