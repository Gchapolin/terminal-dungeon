import { describe, it, expect, vi, afterEach } from "vitest";
import { generateLobbyId, generateLobbyCode, generateSessionToken, lerD20, linhaD20, poderDoMonstro } from "./utils.js";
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

describe("linha do d20", () => {
  it("escreve a disputa com um ou dois monstros", () => {
    expect(linhaD20("Fuga", ["Lich"], 15, "Ferguis", 7)).toBe("Fuga no d20: Lich tirou 15 e @Ferguis tirou 7.");
    expect(linhaD20("Empate", ["Lich", "Goblin Mirrado"], 3, "Bia", 9)).toBe(
      "Empate no d20: Lich e Goblin Mirrado tiraram 3 e @Bia tirou 9."
    );
  });

  it("le de volta o que escreveu", () => {
    expect(lerD20(linhaD20("Fuga", ["Lich"], 15, "Ferguis", 7))).toEqual({ monstros: "Lich", dadoMonstro: 15, jogador: "Ferguis", dado: 7 });
    expect(lerD20(linhaD20("Empate", ["Lich", "Goblin Mirrado"], 3, "Bia", 9))).toEqual({
      monstros: "Lich e Goblin Mirrado", dadoMonstro: 3, jogador: "Bia", dado: 9,
    });
  });

  it("nao confunde outras linhas com rolagem", () => {
    expect(lerD20("@Ana abriu uma Porta.")).toBeUndefined();
    expect(lerD20("Mestre: Fuga no d20: rolou mal.")).toBeUndefined();
  });
});
