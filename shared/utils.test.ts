import { describe, it, expect, vi, afterEach } from "vitest";
import { generateLobbyId, generateLobbyCode, generateSessionToken, poderDoMonstro } from "./utils.js";
import type { FightState, MonsterCard } from "./types.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("identificadores aleatorios", () => {
  it("mantem os formatos de lobby ID e codigo", () => {
    for (let i = 0; i < 200; i++) {
      expect(generateLobbyId()).toMatch(/^[0-9a-f]{4}-[0-9a-f]{4}$/);
      expect(generateLobbyCode()).toMatch(/^[A-Z0-9]{4}$/);
    }
  });

  it("gera session token como UUID, diferente a cada chamada", () => {
    const tokens = new Set(Array.from({ length: 100 }, () => generateSessionToken()));
    expect(tokens.size).toBe(100);
    for (const token of tokens) expect(token).toMatch(UUID);
  });

  it("nao depende de Math.random", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const ids = new Set(Array.from({ length: 20 }, () => generateLobbyId()));
    const codes = new Set(Array.from({ length: 20 }, () => generateLobbyCode()));
    expect(ids.size).toBeGreaterThan(1);
    expect(codes.size).toBeGreaterThan(1);
  });
});

describe("calculatePower com classe", () => {
  it("soma nivel, itens e bonus de classe", async () => {
    const { calculatePower } = await import("./utils.js");
    const mk = (name: string, bonus: number) => ({ id: name, type: "item", name, bonus, slot: "mao" });
    const p = {
      level: 3,
      equipped: [mk("Espada Curta +3", 3), mk("Escudo de Madeira", 2)],
      classe: { type: "class", name: "Guerreiro" },
    };
    expect(calculatePower(p as never)).toBe(10);
    expect(calculatePower({ ...p, classe: undefined } as never)).toBe(8);
  });
});

describe("poderDoMonstro", () => {
  const f = { monsterPower: 7, modifiers: -2, monsterBonus: 3 } as FightState;
  it("soma nivel, modificador e bonus de quem atrapalhou", () => {
    expect(poderDoMonstro(f)).toBe(8);
  });
  it("soma o nivel do monstro extra", () => {
    expect(poderDoMonstro({ ...f, monstroExtra: { level: 4 } as MonsterCard })).toBe(12);
  });
});
