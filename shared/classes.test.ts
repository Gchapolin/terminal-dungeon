import { describe, it, expect } from "vitest";
import {
  CLASSES, nomeBase, compativel, podeEquipar, classesCompativeis,
  bonusDeClasse, encaixar, incompativeisNasMaos, valorDaCarta,
} from "./classes.js";
import type { ItemCard, Slot, Card } from "./types.js";

function it_(nome: string, slot: Slot, bonus: number): ItemCard {
  return { id: nome, tier: 1, type: "item", name: nome, bonus, text: "", slot } as unknown as ItemCard;
}
const nomes = (l: ItemCard[]) => l.map((i) => i.name).sort();

describe("classes", () => {
  it("tem as 10 classes com habilidade e lista", () => {
    expect(Object.keys(CLASSES)).toHaveLength(10);
    for (const c of Object.values(CLASSES)) {
      expect(c.habilidade.length).toBeGreaterThan(0);
      expect(c.compativeis.length).toBeGreaterThan(0);
    }
    expect(CLASSES.Clérigo.compativeis).toHaveLength(7);
  });

  it("nomeBase tira o bonus do fim", () => {
    expect(nomeBase("Espada Longa +7")).toBe("Espada Longa");
    expect(nomeBase("Capa")).toBe("Capa");
  });
});

describe("encaixar", () => {
  it("segundo elmo devolve o primeiro", () => {
    const a = it_("Elmo de Ferro", "cabeca", 1);
    const b = it_("Elmo Encantado", "cabeca", 2);
    const r = encaixar([a], b);
    expect(r.equipados).toEqual([b]);
    expect(r.devolvidos).toEqual([a]);
  });
  it("o item novo sempre entra, mesmo mais fraco", () => {
    const a = it_("Elmo de Ferro", "cabeca", 3);
    const b = it_("Elmo Encantado", "cabeca", 1);
    expect(encaixar([a], b)).toEqual({ equipados: [b], devolvidos: [a] });
  });
  it("terceiro item de mao devolve o mais fraco", () => {
    const a = it_("Adaga", "mao", 1);
    const b = it_("Espada Curta", "mao", 3);
    const c = it_("Escudo de Aço", "mao", 2);
    const r = encaixar([a, b], c);
    expect(nomes(r.equipados)).toEqual(["Escudo de Aço", "Espada Curta"]);
    expect(r.devolvidos).toEqual([a]);
  });
  it("duas maos devolve os dois itens de mao", () => {
    const a = it_("Adaga", "mao", 1);
    const b = it_("Espada Curta", "mao", 3);
    const d = it_("Espada Longa +7", "duas_maos", 7);
    const r = encaixar([a, b], d);
    expect(r.equipados).toEqual([d]);
    expect(nomes(r.devolvidos)).toEqual(["Adaga", "Espada Curta"]);
  });
  it("item de mao devolve o de duas maos", () => {
    const d = it_("Espada Longa +7", "duas_maos", 7);
    const a = it_("Adaga", "mao", 1);
    expect(encaixar([d], a)).toEqual({ equipados: [a], devolvidos: [d] });
  });
  it("um item de mao cabe ao lado de outro", () => {
    const a = it_("Adaga", "mao", 1);
    const b = it_("Espada Curta", "mao", 3);
    expect(encaixar([a], b).devolvidos).toEqual([]);
  });
  it("terceiro acessorio devolve o mais fraco", () => {
    const a = it_("Capa", "acessorio", 1);
    const b = it_("Anel do Poder", "acessorio", 3);
    const c = it_("Anel da Força", "acessorio", 2);
    const r = encaixar([a, b], c);
    expect(r.devolvidos).toEqual([a]);
    expect(nomes(r.equipados)).toEqual(["Anel da Força", "Anel do Poder"]);
  });
  it("nao muda o array de entrada", () => {
    const a = it_("Elmo de Ferro", "cabeca", 1);
    const lista = [a];
    encaixar(lista, it_("Elmo Encantado", "cabeca", 2));
    expect(lista).toEqual([a]);
  });
});

describe("compatibilidade", () => {
  const espada = it_("Espada Curta +3", "mao", 3);
  it("podeEquipar", () => {
    expect(podeEquipar(espada, "Mago")).toBe(false);
    expect(podeEquipar(it_("Cajado do Relâmpago", "duas_maos", 7), "Mago")).toBe(true);
    expect(podeEquipar(it_("Elmo de Ferro +1", "cabeca", 1), "Mago")).toBe(true);
    expect(podeEquipar(espada, undefined)).toBe(true);
  });
  it("compativel", () => {
    expect(compativel(espada, "Guerreiro")).toBe(true);
    expect(compativel(espada, "Mago")).toBe(false);
    expect(compativel(espada, undefined)).toBe(false);
  });
  it("classesCompativeis", () => {
    expect(classesCompativeis(it_("Capa +1", "acessorio", 1))).toEqual(
      expect.arrayContaining(["Ladrão", "Bardo", "Patrulheiro", "Xamã"]),
    );
  });
  it("bonusDeClasse", () => {
    const esc = it_("Escudo de Madeira", "mao", 2);
    expect(bonusDeClasse([espada, esc], "Guerreiro")).toBe(2);
    expect(bonusDeClasse([espada, esc, it_("Espada Longa", "duas_maos", 7), it_("Mata-Dragões", "duas_maos", 8)], "Guerreiro")).toBe(3);
    expect(bonusDeClasse([espada, esc], undefined)).toBe(0);
  });
  it("incompativeisNasMaos", () => {
    const elmo = it_("Elmo de Ferro", "cabeca", 1);
    expect(incompativeisNasMaos([espada, elmo], "Mago")).toEqual([espada]);
    expect(incompativeisNasMaos([espada, elmo], undefined)).toEqual([]);
  });
});

describe("valorDaCarta", () => {
  it("ordena item inutil < monstro < evento < item < classe < subir de nivel", () => {
    const inutil = valorDaCarta(it_("Espada Curta", "mao", 3), "Mago");
    const monstro = valorDaCarta({ type: "monster" } as Card, "Mago");
    const evento = valorDaCarta({ type: "event" } as Card, "Mago");
    const item = valorDaCarta(it_("Elmo de Ferro", "cabeca", 1), "Mago");
    const classe = valorDaCarta({ type: "class" } as Card, "Mago");
    const nivel = valorDaCarta({ type: "levelup" } as Card, "Mago");
    expect(inutil).toBe(0);
    expect([inutil, monstro, evento, item, classe, nivel]).toEqual([0, 1, 2, 11, 30, 40]);
  });
  it("instantaneas", () => {
    expect(valorDaCarta({ type: "inst", bonus: 4 } as Card)).toBe(14);
    expect(valorDaCarta({ type: "inst", monster: -3 } as Card)).toBe(13);
    expect(valorDaCarta({ type: "inst", escape: true } as Card)).toBe(15);
  });
});
