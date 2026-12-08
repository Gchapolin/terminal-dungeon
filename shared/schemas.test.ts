import { describe, it, expect, expectTypeOf } from "vitest";
import type { z } from "zod";
import { ClientMessageSchema, DoorsDeckSchema, TreasuresDeckSchema, parseClientMessage } from "./schemas.js";
import type { ClientMessage } from "./types.js";

// Every message the real client sends (client/net.ts, client/commands.ts), plus the rest of ClientMessage.
const valid: ClientMessage[] = [
  { t: "JOIN", lobbyId: "L1", name: "Ana", proof: "a".repeat(64) },
  { t: "REJOIN", sessionToken: "tok" },
  { t: "PING" },
  { t: "CHAT", msg: "oi" },
  { t: "WHISPER", to: "@Bia", msg: "psiu" },
  { t: "RESYNC", sinceRev: 3 },
  { t: "ACTION", kind: "OPEN" },
  { t: "ACTION", kind: "PROVOKE", cardId: "M1" },
  { t: "ACTION", kind: "LOOT" },
  { t: "ACTION", kind: "END" },
  { t: "ACTION", kind: "FIGHT" },
  { t: "ACTION", kind: "FLEE" },
  { t: "ACTION", kind: "ACCEPT" },
  { t: "ACTION", kind: "DECLINE" },
  { t: "ACTION", kind: "MOD", cardId: "P1" },
  { t: "ACTION", kind: "PLAY", cardId: "P1" },
  { t: "ACTION", kind: "EQUIP", cardId: "I1" },
  { t: "ACTION", kind: "UNEQUIP", cardId: "I1" },
  { t: "ACTION", kind: "LEVELUP" },
  { t: "ACTION", kind: "DISCARD", cardId: "I1" },
  { t: "ACTION", kind: "HELP", target: "p2", offer: "1 tesouro", value: 2 },
];

const invalid: unknown[] = [
  { t: "WHISPER", msg: "sem destinatario" },
  { t: "WHISPER", to: 5, msg: "oi" },
  { t: "CHAT" },
  { t: "JOIN", lobbyId: "L1", password: "x" },
  { t: "JOIN", lobbyId: "L1", name: "Ana", password: "texto-puro" },
  { t: "JOIN", lobbyId: "L1", name: "Ana", proof: "nao-hex" },
  { t: "REJOIN" },
  { t: "RESYNC", sinceRev: "3" },
  { t: "ACTION" },
  { t: "ACTION", kind: "HACK" },
  { t: "ACTION", kind: "PLAY", cardId: 7 },
  { t: "ACTION", kind: "MOD", value: "10" },
  { t: "NOPE" },
  { msg: "sem t" },
  null,
  [],
  "PING",
];

describe("ClientMessageSchema", () => {
  it("accepts every message the client sends", () => {
    for (const m of valid) expect(ClientMessageSchema.safeParse(m).success, JSON.stringify(m)).toBe(true);
  });

  it("rejects malformed messages", () => {
    for (const m of invalid) expect(ClientMessageSchema.safeParse(m).success, JSON.stringify(m)).toBe(false);
  });

  it("stays in sync with the ClientMessage type (checked by tsc)", () => {
    expectTypeOf<ClientMessage>().toMatchTypeOf<z.input<typeof ClientMessageSchema>>();
  });
});

describe("parseClientMessage", () => {
  it("returns valid messages", () => {
    for (const m of valid) expect(parseClientMessage(JSON.stringify(m))).toEqual(m);
  });

  it("returns null for malformed messages and invalid JSON", () => {
    for (const m of invalid) expect(parseClientMessage(JSON.stringify(m))).toBeNull();
    expect(parseClientMessage("{nao e json")).toBeNull();
  });
});

describe("classes, slots e novas acoes", () => {
  it("aceita carta de classe com nome conhecido e recusa nome desconhecido", () => {
    const deck = (name: string) => ({ deck: { kind: "doors", id: "x", name: "x", version: 1, language: "pt",
      cards: [{ id: "C001", tier: 1, type: "class", name, text: "t" }] } });
    expect(DoorsDeckSchema.safeParse(deck("Guerreiro")).success).toBe(true);
    expect(DoorsDeckSchema.safeParse(deck("Paladino")).success).toBe(false);
  });
  it("item exige slot valido", () => {
    const deck = (extra: object) => ({ deck: { kind: "treasures", id: "x", name: "x", version: 1, language: "pt",
      cards: [{ id: "T1", tier: 1, type: "item", name: "Elmo", bonus: 1, text: "t", ...extra }] } });
    expect(TreasuresDeckSchema.safeParse(deck({ slot: "cabeca" })).success).toBe(true);
    expect(TreasuresDeckSchema.safeParse(deck({})).success).toBe(false);
    expect(TreasuresDeckSchema.safeParse(deck({ slot: "headgear" })).success).toBe(false);
  });
  it("ACTION aceita HAB, ATRAPALHAR, PASSO e cardIds", () => {
    for (const kind of ["HAB", "ATRAPALHAR", "PASSO"])
      expect(parseClientMessage(JSON.stringify({ t: "ACTION", kind, cardIds: ["a", "b"] }))).not.toBeNull();
  });
});
