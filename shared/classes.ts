// ============================================================================
// REGRAS PURAS DE CLASSE E EQUIPAMENTO (desenho 5.1 e 5.2)
// ============================================================================

import type { Card, ClassName, ItemCard, Slot } from "./types.js";

export const CLASSES: Record<ClassName, { tipo: string; habilidade: string; compativeis: string[] }> = {
  Guerreiro: {
    tipo: "Combatente",
    habilidade: "Fúria: descarta até 3 cartas, +1 de poder por carta. 1x por combate.",
    compativeis: ["Espada Curta", "Espada Longa", "Espada Lendária", "Mata-Dragões", "Escudo de Madeira", "Escudo de Aço"],
  },
  Cavaleiro: {
    tipo: "Combatente",
    habilidade: "Armadura de ofício: ao morrer, mantém até 2 itens equipados. Passiva.",
    compativeis: ["Armadura de Placas", "Cota de Malha", "Escudo de Torre", "Elmo de Ferro", "Espada Longa"],
  },
  Ladrão: {
    tipo: "Furtivo",
    habilidade:
      "Golpe pelas costas: descarta 1 carta, o atacante recebe -2. 1x por combate. " +
      "Furto: descarta 1 carta e rola d6; de 4 a 6 pega um item equipado de outro jogador com bônus +3 ou menor, " +
      "de 1 a 3 perde 1 Nível. 1x por turno.",
    compativeis: ["Adaga", "Capa", "Botas da Velocidade", "Anel do Poder"],
  },
  Bardo: {
    tipo: "Furtivo",
    habilidade: "Inspirar: descarta 1 carta, +2 para o lado que enfrenta o monstro. 1x por combate.",
    compativeis: ["Capa", "Anel do Poder", "Coroa dos Reis", "Espada Curta"],
  },
  Patrulheiro: {
    tipo: "Batedor",
    habilidade: "Rastrear: olha a carta do topo da Porta e pode mandá-la para o fundo. 1x por turno.",
    compativeis: ["Espada Curta", "Armadura de Couro", "Botas da Velocidade", "Capa"],
  },
  Caçador: {
    tipo: "Batedor",
    habilidade: "Presa escolhida: +3 nos combates que ele mesmo provocou com provoke. Passiva.",
    compativeis: ["Machado de Batalha", "Mata-Dragões", "Armadura de Couro", "Botas do Chute"],
  },
  Mago: {
    tipo: "Arcano",
    habilidade:
      "Banir: descarta a mão inteira (mínimo 3 cartas), o monstro vai embora; " +
      "recebe os Tesouros, mas não sobe de nível. 1x por turno.",
    compativeis: ["Varinha de Faíscas", "Cajado do Relâmpago", "Cajado do Arquimago", "Manto Encantado"],
  },
  Bruxo: {
    tipo: "Arcano",
    habilidade:
      "Pacto: perde 1 Nível (não pode no Nível 1) e ganha +4. 1x por combate. " +
      "Praga: maldição que tira Níveis, lançada por ele, tira 1 a mais.",
    compativeis: ["Amuleto Lendário", "Anel do Poder", "Manto Encantado", "Cajado do Relâmpago"],
  },
  Clérigo: {
    tipo: "Divino",
    habilidade: "Expulsar mortos-vivos: contra monstro morto-vivo, descarta até 3 cartas, +3 por carta. 1x por combate.",
    compativeis: [
      "Escudo de Madeira", "Escudo de Cristal", "Escudo de Aço", "Escudo de Torre",
      "Cota de Malha", "Elmo Encantado", "Amuleto da Invencibilidade",
    ],
  },
  Xamã: {
    tipo: "Divino",
    habilidade: "Ancestrais: +3 nos próprios combates enquanto for o jogador de menor Nível (empate conta). Passiva.",
    compativeis: ["Cajado do Relâmpago", "Amuleto Lendário", "Amuleto da Invencibilidade", "Capa"],
  },
};

export const ROTULO_ESPACO: Record<Slot, string> = {
  cabeca: "Cabeça",
  corpo: "Corpo",
  pes: "Pés",
  mao: "Mão",
  duas_maos: "Duas mãos",
  acessorio: "Acessório",
};

const MAX_BONUS_CLASSE = 3;

/** "Espada Longa +7" -> "Espada Longa" */
export function nomeBase(nome: string): string {
  return nome.replace(/\s*\+\d+\s*$/, "").trim();
}

/** O item está na lista da classe? Sem classe, nunca. */
export function compativel(item: ItemCard, classe?: ClassName): boolean {
  return classe !== undefined && CLASSES[classe].compativeis.includes(nomeBase(item.name));
}

/** A restrição vale só para mão e duas mãos; sem classe, tudo pode. */
export function podeEquipar(item: ItemCard, classe?: ClassName): boolean {
  if (classe === undefined) return true;
  if (item.slot !== "mao" && item.slot !== "duas_maos") return true;
  return compativel(item, classe);
}

export function classesCompativeis(item: ItemCard): ClassName[] {
  return (Object.keys(CLASSES) as ClassName[]).filter((c) => compativel(item, c));
}

export function bonusDeClasse(equipados: ItemCard[], classe?: ClassName): number {
  return Math.min(MAX_BONUS_CLASSE, equipados.filter((i) => compativel(i, classe)).length);
}

const LIMITE: Record<"cabeca" | "corpo" | "pes" | "acessorio", number> = {
  cabeca: 1, corpo: 1, pes: 1, acessorio: 2,
};

const maisFraco = (l: ItemCard[]): ItemCard => l.reduce((a, b) => (b.bonus < a.bonus ? b : a));

/** Equipa `item` e diz quais itens saem. Não muda a lista de entrada. */
export function encaixar(equipados: ItemCard[], item: ItemCard): { equipados: ItemCard[]; devolvidos: ItemCard[] } {
  const ehMao = (i: ItemCard) => i.slot === "mao" || i.slot === "duas_maos";
  let devolvidos: ItemCard[];

  if (item.slot === "duas_maos") {
    devolvidos = equipados.filter(ehMao);
  } else if (item.slot === "mao") {
    const duas = equipados.filter((i) => i.slot === "duas_maos");
    const maos = equipados.filter((i) => i.slot === "mao");
    devolvidos = duas.length > 0 ? duas : maos.length >= 2 ? [maisFraco(maos)] : [];
  } else {
    const mesmos = equipados.filter((i) => i.slot === item.slot);
    devolvidos = mesmos.length >= LIMITE[item.slot] ? [maisFraco(mesmos)] : [];
  }
  const ficam = equipados.filter((i) => !devolvidos.includes(i));
  return { equipados: [...ficam, item], devolvidos };
}

/** Armas e escudos equipados que a classe não pode usar. */
export function incompativeisNasMaos(equipados: ItemCard[], classe?: ClassName): ItemCard[] {
  return equipados.filter((i) => !podeEquipar(i, classe));
}

/** Quanto a carta vale para o descarte automático: maior = mais valiosa. */
export function valorDaCarta(carta: Card, classe?: ClassName): number {
  switch (carta.type) {
    case "item":
      return podeEquipar(carta, classe) ? 10 + carta.bonus : 0;
    case "monster":
    case "curse":
      return 1;
    case "event":
      return 2;
    case "inst":
      return carta.bonus !== undefined ? 10 + carta.bonus
        : carta.monster !== undefined ? 10 + Math.abs(carta.monster) : 15;
    case "class":
      return 30;
    case "levelup":
      return 40;
  }
}
