// ============================================================================
// ART - card illustrations (decks/arte/<deck>/<code>_<name>.ans) and d20 faces (decks/dados)
// ============================================================================
// The .ans files draw with "▀" half blocks in 24-bit color: the text color is the
// top pixel and the background is the bottom one. Only the colors are read back,
// so nothing else in a file reaches the terminal.

import * as fs from "fs";
import * as path from "path";
import type { Card } from "../shared/types.js";

export type Cor = [number, number, number];
export type Pixels = Cor[][]; // rows of pixels, two per text line
type Pixel = Cor | undefined; // undefined: the terminal's own background

export const PASTA_ARTE = "./decks/arte";
export const LARGURA_ARTE = 46; // columns inside the card border, 1 of padding on each side
export const PASTA_DADOS = "./decks/dados";
export const LARGURA_DADO = 44;
const FUNDO: Cor = [30, 24, 22];

// code -> file, one index per folder
const indices = new Map<string, Map<string, string>>();
function indice(pasta: string): Map<string, string> {
  let mapa = indices.get(pasta);
  if (mapa) return mapa;
  mapa = new Map();
  if (fs.existsSync(pasta)) {
    for (const baralho of fs.readdirSync(pasta, { withFileTypes: true })) {
      if (!baralho.isDirectory()) continue;
      for (const nome of fs.readdirSync(path.join(pasta, baralho.name))) {
        if (nome.endsWith(".ans")) mapa.set(nome.split("_")[0], path.join(pasta, baralho.name, nome));
      }
    }
  }
  indices.set(pasta, mapa);
  return mapa;
}

// One text line of half blocks -> two rows of pixels
function pixelsDaLinha(linha: string): [Pixel[], Pixel[]] {
  let frente: Pixel;
  let fundo: Pixel;
  const cima: Pixel[] = [];
  const baixo: Pixel[] = [];
  // eslint-disable-next-line no-control-regex -- reads terminal escape codes
  for (const m of linha.matchAll(/\x1b\[([0-9;]*)m|\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|.)|([^\x00-\x1f])/gu)) {
    if (m[1] !== undefined) {
      const p = m[1].split(";").map(Number);
      for (let i = 0; i < p.length; i++) {
        if ((p[i] === 38 || p[i] === 48) && p[i + 1] === 2) {
          const cor = p.slice(i + 2, i + 5) as Cor;
          if (p[i] === 38) frente = cor;
          else fundo = cor;
          i += 4;
        } else if (p[i] === 0) frente = fundo = undefined;
      }
    } else if (m[2] !== undefined) {
      cima.push(m[2] === "▀" || m[2] === "█" ? frente : fundo);
      baixo.push(m[2] === "▄" || m[2] === "█" ? frente : fundo);
    }
  }
  return [cima, baixo];
}

const cache = new Map<string, Pixels>();

// The illustration: the lines between the header (╠) and the first thin rule (╟), inside the ║ borders
export function ilustracao(card: Pick<Card, "id">, pasta = PASTA_ARTE): Pixels | undefined {
  const arquivo = indice(pasta).get(card.id.replace(/-\d+$/, "")); // copies: D001-2 uses D001
  if (!arquivo) return undefined;
  const pronto = cache.get(arquivo);
  if (pronto) return pronto;
  const linhas = fs.readFileSync(arquivo, "utf8").split("\n");
  const ini = linhas.findIndex((l) => l.includes("╠")) + 1;
  const fim = linhas.findIndex((l, i) => i > ini && l.includes("╟"));
  if (ini === 0 || fim < 0) return undefined;
  const px = linhas
    .slice(ini, fim)
    .flatMap((l) => pixelsDaLinha(l.slice(l.indexOf("║") + 1, l.lastIndexOf("║"))))
    .map((row) => Array.from({ length: LARGURA_ARTE }, (_, x) => row[x] ?? FUNDO)); // a malformed line cannot break the card
  cache.set(arquivo, px);
  return px;
}

// Half the size: each 2x2 block becomes its average color
export function metade(px: Pixels): Pixels {
  const media = (cs: Cor[]): Cor => [0, 1, 2].map((i) => Math.round(cs.reduce((s, c) => s + c[i], 0) / cs.length)) as Cor;
  const out: Pixels = [];
  for (let y = 0; y + 1 < px.length; y += 2) {
    const linha: Cor[] = [];
    for (let x = 0; x + 1 < px[y].length; x += 2) linha.push(media([px[y][x], px[y][x + 1], px[y + 1][x], px[y + 1][x + 1]]));
    out.push(linha);
  }
  return out;
}

const fg = (c: Cor) => `\x1b[38;2;${c.join(";")}m`;
const bg = (c: Cor) => `\x1b[48;2;${c.join(";")}m`;

// Two stacked pixels as one character; a missing one shows the terminal's background
function celula(cima: Pixel, baixo: Pixel): string {
  if (cima && baixo) return `${fg(cima)}${bg(baixo)}▀`;
  if (cima) return `\x1b[0m${fg(cima)}▀`;
  if (baixo) return `\x1b[0m${fg(baixo)}▄`;
  return "\x1b[0m ";
}

// Pixels -> text lines of half blocks, each ending with a color reset
export function linhasDaArte(px: Pixel[][]): string[] {
  const out: string[] = [];
  for (let y = 0; y + 1 < px.length; y += 2) out.push(px[y].map((c, x) => celula(c, px[y + 1][x])).join("") + "\x1b[0m");
  return out;
}

const faces = new Map<string, string[] | undefined>();

// The d20 face for a roll, from decks/dados/d20_NN.ans
export function dado(n: number, pasta = PASTA_DADOS): string[] | undefined {
  const arquivo = path.join(pasta, `d20_${String(n).padStart(2, "0")}.ans`);
  if (!faces.has(arquivo)) {
    const px = fs.existsSync(arquivo)
      ? fs.readFileSync(arquivo, "utf8").split("\n").map(pixelsDaLinha).filter(([cima]) => cima.length > 0).flat()
      : undefined;
    faces.set(arquivo, px && linhasDaArte(px));
  }
  return faces.get(arquivo);
}
