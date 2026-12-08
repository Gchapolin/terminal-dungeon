import { describe, it, expect } from "vitest";
import { loadDecksFromDir } from "./deck-loader.js";

const portas = () => [...loadDecksFromDir("./decks/doors", "doors").values()].flatMap((d) => d.cards);
const tesouros = () => [...loadDecksFromDir("./decks/treasures", "treasures").values()].flatMap((d) => d.cards);

describe("decks", () => {
  // The game finds cards by id, so two different cards with the same id get mixed up
  // when a room uses the base deck and an expansion together
  it.each(["doors", "treasures"] as const)("every %s card has its own id across all decks", (kind) => {
    const ids = [...loadDecksFromDir(`./decks/${kind}`, kind).values()].flatMap((d) => d.cards.map((c) => c.id));
    const repetidos = ids.filter((id, i) => ids.indexOf(id) !== i);
    expect(repetidos).toEqual([]);
  });

  // cartas.md and the art files (decks/arte) name a card by its code, copies included
  it("cada codigo e de uma carta so, em todos os baralhos", () => {
    const nomes = new Map<string, Set<string>>();
    for (const c of [...portas(), ...tesouros()]) {
      const codigo = c.id.replace(/-\d+$/, "");
      nomes.set(codigo, (nomes.get(codigo) ?? new Set()).add(c.name));
    }
    expect([...nomes].filter(([, n]) => n.size > 1).map(([c, n]) => `${c}: ${[...n].join(", ")}`)).toEqual([]);
  });

  it("todo item dos baralhos reais tem slot", () => {
    const itens = tesouros().filter((c) => c.type === "item");
    expect(itens.length).toBeGreaterThan(0);
    expect(itens.filter((c: any) => !c.slot)).toEqual([]);
  });

  it("cada item esta no espaco certo", () => {
    const esperado: Record<string, string> = {
      "Elmo de Ferro": "cabeca", "Elmo Encantado": "cabeca", "Coroa dos Reis": "cabeca",
      "Armadura de Couro": "corpo", "Cota de Malha": "corpo", "Armadura de Placas": "corpo",
      "Botas da Velocidade": "pes", "Botas do Chute": "pes", "Botas da Levitação": "pes",
      "Adaga": "mao", "Espada Curta": "mao", "Varinha de Faíscas": "mao", "Escudo de Madeira": "mao",
      "Escudo de Aço": "mao", "Escudo de Cristal": "mao", "Escudo de Torre": "mao",
      "Espada Longa": "duas_maos", "Machado de Batalha": "duas_maos", "Espada Lendária": "duas_maos",
      "Mata-Dragões": "duas_maos", "Cajado do Relâmpago": "duas_maos", "Cajado do Arquimago": "duas_maos",
      "Anel da Força": "acessorio", "Anel do Poder": "acessorio", "Capa": "acessorio",
      "Manto Encantado": "acessorio", "Manoplas da Força": "acessorio", "Amuleto Lendário": "acessorio",
      "Amuleto da Invencibilidade": "acessorio",
    };
    for (const c of tesouros() as any[]) {
      if (c.type !== "item") continue;
      const base = c.name.replace(/ \+\d+$/, "");
      expect(esperado[base], base).toBeDefined();
      expect(c.slot, base).toBe(esperado[base]);
    }
  });

  it("tem as 10 classes", () => {
    expect(portas().filter((c) => c.type === "class").map((c) => c.name).sort()).toEqual(
      ["Bardo", "Bruxo", "Caçador", "Cavaleiro", "Clérigo", "Guerreiro", "Ladrão", "Mago", "Patrulheiro", "Xamã"].sort());
  });

  it("as classes tem ids C001 a C010 e texto de habilidade", () => {
    const cls = portas().filter((c) => c.type === "class") as any[];
    expect(cls.map((c) => c.id).sort()).toEqual(Array.from({ length: 10 }, (_, i) => `C${String(i + 1).padStart(3, "0")}`));
    for (const c of cls) expect(c.text.length).toBeGreaterThan(20);
  });

  it("tem os 6 monstros novos de 15 a 20", () => {
    const novos = portas().filter((c: any) => /^D60[1-6]$/.test(c.id)) as any[];
    expect(novos.map((m) => [m.level, m.reward, m.treasures])).toEqual([
      [15, "+2 Níveis", 4], [16, "+2 Níveis", 4], [17, "+2 Níveis", 4],
      [18, "+3 Níveis", 5], [19, "+3 Níveis", 5], [20, "+3 Níveis", 5]]);
    expect(novos.map((m) => m.name)).toEqual(["Hidra de Três Cabeças", "Gigante das Colinas", "Basilisco Míope",
      "Dragão de Fogo Adulto", "Titã de Ferro", "Devorador de Masmorras"]);
    for (const m of novos) { expect(m.tier).toBe(3); expect(m.text).toBeTruthy(); expect(m.penalty).toBeTruthy(); }
  });

  it("marca os 9 mortos-vivos", () => {
    expect([...new Set(portas().filter((c: any) => c.tags?.includes("morto-vivo")).map((c) => c.name))].sort()).toEqual(
      ["Carniçal", "Cavaleiro da Morte", "Cria de Vampiro", "Esqueleto", "Esqueleto Guerreiro", "Lich", "Rei Lich", "Vampiro", "Zumbi"]);
  });

  it("armas de duas mãos com o bônus novo e nome coerente", () => {
    const esperado: Record<string, number> = { "Espada Longa": 7, "Machado de Batalha": 8, "Espada Lendária": 10,
      "Mata-Dragões": 11, "Cajado do Relâmpago": 7, "Cajado do Arquimago": 9 };
    const vistos = new Set<string>();
    for (const c of tesouros() as any[]) {
      if (c.type !== "item") continue;
      const base = c.name.replace(/ \+\d+$/, "");
      if (base in esperado) { expect(c.bonus).toBe(esperado[base]); vistos.add(base); }
      const n = /\+(\d+)$/.exec(c.name);
      if (n) expect(Number(n[1])).toBe(c.bonus);
    }
    expect([...vistos].sort()).toEqual(Object.keys(esperado).sort());
  });

  it("Perdeu a Classe tem efeito mecânico", () => {
    expect((portas().find((c) => c.name === "Perdeu a Classe") as any).loseClass).toBe(true);
  });
});
