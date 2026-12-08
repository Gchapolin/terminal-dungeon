import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { dado, ilustracao, linhasDaArte, metade } from "./arte.js";
import { loadDecksFromDir } from "../shared/deck-loader.js";
import type { Card, MonsterCard } from "../shared/types.js";

const goblin: MonsterCard = {
  id: "D001", tier: 1, type: "monster", name: "Goblin Mirrado", level: 2, treasures: 1, reward: "+1 Nível", text: "Um goblin.",
};
// eslint-disable-next-line no-control-regex -- matches terminal color codes
const SGR = /\x1b\[[0-9;]*m/g;

describe("ilustracao", () => {
  it("le a ilustracao da carta pelo codigo: 46 colunas e 48 linhas de pixels", () => {
    const px = ilustracao(goblin)!;
    expect(px).toHaveLength(48);
    for (const linha of px) expect(linha).toHaveLength(46);
  });

  it("copias da mesma carta usam a mesma arte", () => {
    expect(ilustracao({ ...goblin, id: "D001-2" })).toEqual(ilustracao(goblin));
  });

  it("carta sem arquivo nao tem ilustracao", () => {
    expect(ilustracao({ ...goblin, id: "X999" })).toBeUndefined();
  });

  it("todas as cartas dos baralhos tem ilustracao", () => {
    const cartas: Card[] = [
      ...loadDecksFromDir("./decks/doors", "doors").values(),
      ...loadDecksFromDir("./decks/treasures", "treasures").values(),
    ].flatMap((d) => d.cards);
    const sem = cartas.filter((c) => !ilustracao(c)).map((c) => `${c.id} ${c.name}`);
    expect(sem).toEqual([]);
  });

  it("do arquivo so as cores chegam ao terminal", () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "arte-"));
    fs.mkdirSync(path.join(pasta, "d"));
    const linha = `║\x1b[38;2;255;0;0m\x1b]0;titulo\x07\x1b[2J▀▀║`;
    fs.writeFileSync(path.join(pasta, "d", "Z001_teste.ans"), ["╔══╗", "╠══╣", linha, linha, "╟──╢"].join("\n"));
    const px = ilustracao({ ...goblin, id: "Z001" }, pasta)!;
    expect(px).toHaveLength(4);
    for (const l of linhasDaArte(px)) expect(l.replace(SGR, "")).toMatch(/^▀*$/);
  });
});

describe("metade", () => {
  it("junta cada 2x2 pixels na media das cores", () => {
    const px = [
      [[0, 0, 0], [100, 100, 100]],
      [[100, 100, 100], [200, 200, 200]],
    ] as [number, number, number][][];
    expect(metade(px)).toEqual([[[100, 100, 100]]]);
  });
});

describe("linhasDaArte", () => {
  it("cada linha de texto mostra 2 linhas de pixels com meio bloco", () => {
    const [linha] = linhasDaArte([[[1, 2, 3]], [[4, 5, 6]]]);
    expect(linha).toContain("\x1b[38;2;1;2;3m");
    expect(linha).toContain("\x1b[48;2;4;5;6m");
    expect(linha.replace(SGR, "")).toBe("▀");
  });
});

describe("dado", () => {
  it("desenha cada face do d20 com 44 colunas e 24 linhas", () => {
    for (let n = 1; n <= 20; n++) {
      const linhas = dado(n)!;
      expect(linhas, `d20 ${n}`).toHaveLength(24);
      for (const l of linhas) expect([...l.replace(SGR, "")].length, `d20 ${n}`).toBe(44);
    }
  });

  it("o fundo em volta do dado fica com a cor do terminal", () => {
    expect(dado(20)![0]).toContain("\x1b[0m ");
  });

  it("numero fora do d20 nao tem desenho", () => {
    expect(dado(0)).toBeUndefined();
    expect(dado(21)).toBeUndefined();
  });
});
