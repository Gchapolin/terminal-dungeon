import { describe, it, expect } from "vitest";
import { narrar, NARRACAO_DAS_CARTAS } from "./mestre.js";
import type { Momento, DadosNarracao } from "./mestre.js";
import { loadDecksFromDir } from "../shared/deck-loader.js";

// A card id that is not in NARRACAO_DAS_CARTAS, so door moments use their templates.
const semLinha = { id: "X999", name: "Gosma de Teste" };

// The fields each moment needs; typing it as Record<Momento, ...> makes the list exhaustive.
const DADOS: Record<Momento, DadosNarracao> = {
  porta_monstro: { jogador: "Ana", carta: semLinha },
  porta_maldicao: { jogador: "Ana", carta: semLinha },
  porta_evento: { jogador: "Ana", carta: semLinha },
  porta_vazia: { jogador: "Ana" },
  provocar_vence: { jogador: "Ana", carta: semLinha, poder: 9, nivelMonstro: 4 },
  provocar_arriscado: { jogador: "Ana", carta: semLinha, poder: 3, nivelMonstro: 8 },
  vitoria: { jogador: "Ana", carta: semLinha, niveis: 2 },
  derrota: { jogador: "Ana", carta: semLinha },
  fuga_ok: { jogador: "Ana" },
  fuga_falhou: { jogador: "Ana" },
  renascer: { jogador: "Ana", quantidade: 3 },
  saque: { jogador: "Ana" },
  maldicao_lancada: { jogador: "Ana", carta: semLinha, alvo: "Bia" },
  evento_da_mao: { jogador: "Ana", carta: semLinha },
  subir_nivel: { jogador: "Ana" },
  doacao: { jogador: "Ana", quantidade: 3, alvo: "Bia" },
  descarte_excesso: { jogador: "Ana", quantidade: 2 },
  fim_turno: { jogador: "Ana", proximo: "Bia" },
  vitoria_jogo: { jogador: "Ana" },
  classe_jogada: { jogador: "Ana", classe: "Mago" },
  classe_trocada: { jogador: "Ana", classe: "Mago", classeAntiga: "Ladrão" },
  itens_fora_da_classe: { jogador: "Ana", classe: "Clérigo", quantidade: 1 },
  classe_perdida: { jogador: "Ana", classe: "Mago" },
  habilidade: { jogador: "Ana", classe: "Mago" },
  janela: { jogador: "Ana", carta: semLinha, poder: 9, nivelMonstro: 4, segundos: 20 },
  atrapalhou: { jogador: "Ana", alvo: "Bia", poder: 5 },
  monstro_extra: { jogador: "Ana", alvo: "Bia", carta: semLinha },
  ajudou: { jogador: "Ana", alvo: "Bia" },
  empate_d20: { jogador: "Ana", carta: semLinha, dado: 14, dadoMonstro: 9 },
  derrota_niveis: { jogador: "Ana", carta: semLinha, niveis: 2 },
  morte: { jogador: "Ana", carta: semLinha },
  descarte_escolha: { jogador: "Ana", quantidade: 2 },
};

// What every variation of a moment must tell the player.
const DEVE_DIZER: Partial<Record<Momento, RegExp[]>> = {
  provocar_vence: [/atacar/, /fight/],
  provocar_arriscado: [/play <n>/, /mod <n>/, /flee/],
  vitoria: [/2 níveis/, /\bend\b/, /5 cartas/, /menor nível/],
  derrota: [/flee/, /d20/, /play <n>/, /diferen[cç]a/],
  fuga_falhou: [/itens equipados/, /1 nível/, /próximo turno/],
  renascer: [/3 cartas/],
  janela: [/atrapalhar/, /passo/],
  monstro_extra: [/Gosma de Teste/, /Bia/],
  atrapalhou: [/\+5\b/],
  derrota_niveis: [/2 níveis/],
  classe_trocada: [/Mago/, /Ladrão/],
  itens_fora_da_classe: [/Clérigo/, /1 carta/, /mão/],
  descarte_escolha: [/2 cartas/],
  saque: [/Porta/],
  porta_vazia: [/Porta/],
  doacao: [/3 cartas/],
  descarte_excesso: [/2 cartas/],
};

const momentos = Object.keys(DADOS) as Momento[];
const sorteios = [0, 0.25, 0.5, 0.75, 0.999, 1];
const fixo = (n: number) => () => n;
const variacoes = (m: Momento) => sorteios.map((s) => narrar(m, DADOS[m], fixo(s)));

// Cartas de classe nao tem fala propria na Porta: os textos das classes ficaram para depois (desenho, secao 8)
const cartasDePorta = [...loadDecksFromDir("./decks/doors", "doors").values()]
  .flatMap((d) => d.cards)
  .filter((c) => c.type !== "class");
const momentoDaCarta = (tipo: string): Momento =>
  tipo === "monster" ? "porta_monstro" : tipo === "curse" ? "porta_maldicao" : "porta_evento";

function linhaValida(linha: string) {
  expect(linha.startsWith("Mestre: "), linha).toBe(true);
  expect(linha.length, linha).toBeLessThanOrEqual(200);
  expect(linha, linha).not.toMatch(/[{}@\r\n]/);
  expect(linha, linha).not.toMatch(/\p{Extended_Pictographic}/u);
}

describe("narrar", () => {
  it.each(momentos)("%s gives a valid line that uses every field it is given", (m) => {
    const d = DADOS[m];
    const esperado = [d.jogador, d.carta?.name, d.alvo, d.proximo, d.poder, d.nivelMonstro, d.niveis, d.quantidade, d.classe, d.classeAntiga, d.dado, d.dadoMonstro, d.segundos];
    for (const linha of variacoes(m)) {
      linhaValida(linha);
      for (const valor of esperado) if (valor !== undefined) expect(linha).toContain(String(valor));
    }
  });

  it.each(momentos)("%s has 2 to 4 variations", (m) => {
    const distintas = new Set(Array.from({ length: 100 }, (_, i) => narrar(m, DADOS[m], fixo(i / 100))));
    expect(distintas.size).toBeGreaterThanOrEqual(2);
    expect(distintas.size).toBeLessThanOrEqual(4);
  });

  it.each(Object.keys(DEVE_DIZER) as Momento[])("%s tells the player what matters", (m) => {
    for (const linha of variacoes(m)) for (const re of DEVE_DIZER[m]!) expect(linha).toMatch(re);
  });

  it("picks the same variation for the same aleatorio", () => {
    for (const m of momentos) {
      expect(narrar(m, DADOS[m], fixo(0.4))).toBe(narrar(m, DADOS[m], fixo(0.4)));
    }
  });

  it("says 1 nível and 1 carta in the singular", () => {
    expect(narrar("vitoria", { ...DADOS.vitoria, niveis: 1 }, fixo(0))).toContain("1 nível");
    expect(narrar("descarte_excesso", { ...DADOS.descarte_excesso, quantidade: 1 }, fixo(0))).toContain("1 carta ");
  });

  it("stays one line of at most 200 characters whatever the name", () => {
    linhaValida(narrar("fim_turno", { jogador: "A".repeat(300), proximo: "Bia" }, fixo(0)));
    linhaValida(narrar("fim_turno", { jogador: "Ana\r\nBia", proximo: "Cid" }, fixo(0)));
  });
});

describe("NARRACAO_DAS_CARTAS", () => {
  it("uses the own line of the legendary dragon", () => {
    const linha = narrar("porta_monstro", { jogador: "Ana", carta: { id: "D604", name: "Dragão de Fogo Adulto" } }, fixo(0));
    expect(linha).toBe(`Mestre: ${NARRACAO_DAS_CARTAS.D604.replaceAll("{jogador}", "Ana")}`);
    for (const id of ["D601", "D602", "D603", "D604", "D605", "D606"]) expect(NARRACAO_DAS_CARTAS[id]).toBeDefined();
  });

  it("has a line for every card of the door decks", () => {
    expect(cartasDePorta.length).toBeGreaterThan(0);
    const faltando = cartasDePorta.filter((c) => !Object.hasOwn(NARRACAO_DAS_CARTAS, c.id)).map((c) => c.id);
    expect(faltando).toEqual([]);
  });

  it("every line names the player and has no emoji", () => {
    for (const [id, linha] of Object.entries(NARRACAO_DAS_CARTAS)) {
      expect(linha, id).toContain("{jogador}");
      expect(linha, id).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it("the card line replaces the template when the door opens", () => {
    for (const c of cartasDePorta) {
      const linha = narrar(momentoDaCarta(c.type), { jogador: "Ana", carta: { id: c.id, name: c.name } }, fixo(0));
      linhaValida(linha);
      expect(linha, c.id).toContain("Ana");
      expect(linha, c.id).toContain(c.name);
      expect(linha).toBe(`Mestre: ${NARRACAO_DAS_CARTAS[c.id].replaceAll("{jogador}", "Ana")}`);
    }
  });

  it("is only used when a door opens", () => {
    const carta = { id: "D001-1", name: "Goblin Mirrado" };
    const linha = narrar("vitoria", { jogador: "Ana", carta, niveis: 1 }, fixo(0));
    expect(linha).not.toBe(`Mestre: ${NARRACAO_DAS_CARTAS["D001-1"].replaceAll("{jogador}", "Ana")}`);
    expect(linha).toContain("end");
  });
});
