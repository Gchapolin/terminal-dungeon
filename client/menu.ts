// ============================================================================
// MENU - pick an action with the arrows or its number instead of typing it
// ============================================================================

import * as readline from "readline";
import type { EventEmitter } from "events";
import { textoDaAcao, type Acao } from "./hand.js";
import { colorize } from "../shared/utils.js";

export interface Menu {
  opcoes: Acao[];
  marcada: number;
  escolhas?: boolean; // a second list (who to curse, which card): it does not follow the game's state
}

// The key as readline's keypress event gives it
export interface Tecla {
  name?: string;
  sequence?: string;
  ctrl?: boolean;
  meta?: boolean;
}

// What a key does: the menu stays (moved, or a second list), an action is picked, or the menu closes.
// repassar: the key goes on to the prompt (a letter starts typing; Ctrl+C still quits)
export type Passo = { menu: Menu } | { escolhida: Acao } | { fechar: true; repassar: boolean };

export const AJUDA_DO_MENU = "Número ou setas e Enter: fazer. Esc ou uma letra: voltar a digitar.";

function escolher(acao: Acao): Passo {
  return acao.escolhas?.length ? { menu: { opcoes: acao.escolhas, marcada: 0, escolhas: true } } : { escolhida: acao };
}

export function tecla(menu: Menu, key: Tecla): Passo {
  const n = menu.opcoes.length;
  switch (key.name) {
    case "up":
      return { menu: { ...menu, marcada: (menu.marcada - 1 + n) % n } };
    case "down":
      return { menu: { ...menu, marcada: (menu.marcada + 1) % n } };
    case "return":
    case "enter":
      return escolher(menu.opcoes[menu.marcada]);
    case "escape":
      return { fechar: true, repassar: false };
  }
  // 1 to 9 pick at once: the phones' keyboards have no arrows
  if (!key.ctrl && !key.meta && /^[1-9]$/.test(key.sequence ?? "")) {
    const i = Number(key.sequence) - 1;
    return i < n ? escolher(menu.opcoes[i]) : { menu };
  }
  return { fechar: true, repassar: true };
}

// The help line and one line per option, each cut to the terminal's width (a wrapped line
// would break the erasing), showing only the rows that fit around the marked one
export function linhasDoMenu(menu: Menu, largura: number, altura: number): string[] {
  const corta = (s: string) => (s.length < largura ? s : `${s.slice(0, Math.max(0, largura - 4))}...`);
  const cabem = Math.max(3, altura - 2);
  const inicio = Math.max(0, Math.min(menu.marcada - Math.floor(cabem / 2), menu.opcoes.length - cabem));
  const linhas = menu.opcoes.slice(inicio, inicio + cabem).map((acao, k) => {
    const i = inicio + k;
    const marcada = i === menu.marcada;
    const linha = corta(`${marcada ? ">" : " "} ${i < 9 ? `${i + 1}.` : "  "} ${textoDaAcao(acao)}`);
    return marcada ? colorize(linha, "cyan") : linha;
  });
  return [colorize(corta(AJUDA_DO_MENU), "dim"), ...linhas];
}

type Ouvinte = (s: string | undefined, key: Tecla) => void;
type Saida = NodeJS.WritableStream & { columns?: number; rows?: number };

// Where the menu is drawn: its size, and how to show and erase its lines
export interface Painel {
  largura(): number;
  altura(): number;
  mostrar(linhas: string[]): void;
  esconder(): void;
}

// The plain terminal: right below the prompt's line, erased by moving the cursor back up
export function painelDoTerminal(out: Saida): Painel {
  let desenhadas = 0;
  return {
    largura: () => out.columns ?? 80,
    altura: () => out.rows ?? 24,
    mostrar(linhas) {
      out.write(`${linhas.join("\n")}\n`);
      desenhadas = linhas.length;
    },
    esconder() {
      readline.moveCursor(out, 0, -desenhadas);
      readline.cursorTo(out, 0);
      readline.clearScreenDown(out);
      desenhadas = 0;
    },
  };
}

// The menu on the terminal, below the prompt's line. readline reads the keys itself, so while
// the menu is open it stops hearing them: its keypress listeners are set aside and put back.
export class MenuDeAcoes {
  private menu?: Menu;
  private leitores: Ouvinte[] = [];
  private abertoEm = 0;
  private terminal: Painel;
  private painel: Painel; // the one picked when the menu opened

  // aoFechar: the menu is gone and readline hears the keys again; with the action picked, if any.
  // outroPainel: where to draw instead of the terminal, when it gives one (the split screen's chat)
  constructor(
    private input: EventEmitter,
    out: Saida,
    private aoFechar: (acao?: Acao) => void,
    private outroPainel: () => Painel | undefined = () => undefined
  ) {
    this.terminal = painelDoTerminal(out);
    this.painel = this.terminal;
  }

  aberto(): boolean {
    return !!this.menu;
  }

  abrir(opcoes: Acao[]): void {
    if (this.menu || !opcoes.length) return;
    this.menu = { opcoes, marcada: 0 };
    this.painel = this.outroPainel() ?? this.terminal;
    this.abertoEm = Date.now();
    this.leitores = this.input.listeners("keypress") as Ouvinte[];
    this.input.removeAllListeners("keypress");
    this.input.on("keypress", this.ouvir);
    this.desenhar();
  }

  // Server output while the menu is open: it goes above, and the list is made again from the new state
  imprimirPorCima(print: () => void, opcoes: () => Acao[]): void {
    if (!this.menu) return print();
    this.apagar();
    print();
    if (!this.menu.escolhas) {
      const novas = opcoes();
      if (!novas.length) return this.fechar();
      const antes = this.menu.opcoes[this.menu.marcada]?.comando;
      const i = novas.findIndex((a) => a.comando === antes);
      this.menu = { opcoes: novas, marcada: i >= 0 ? i : Math.min(this.menu.marcada, novas.length - 1) };
    }
    this.desenhar();
  }

  private ouvir = (s: string | undefined, key: Tecla = {}): void => {
    if (!this.menu) return;
    // ponytail: terminals that send \r\n would pick the first option with the \n of the Enter that opened the menu
    if (key.name === "enter" && Date.now() - this.abertoEm < 100) return;
    const passo = tecla(this.menu, { ...key, sequence: key.sequence ?? s });
    if ("menu" in passo) {
      this.apagar();
      this.menu = passo.menu;
      this.desenhar();
      return;
    }
    const leitores = this.leitores;
    this.fechar("escolhida" in passo ? passo.escolhida : undefined);
    if ("fechar" in passo && passo.repassar) for (const ler of leitores) ler.call(this.input, s, key);
  };

  private fechar(acao?: Acao): void {
    this.apagar();
    this.menu = undefined;
    this.input.removeListener("keypress", this.ouvir);
    for (const ler of this.leitores) this.input.on("keypress", ler);
    this.leitores = [];
    this.aoFechar(acao);
  }

  private desenhar(): void {
    this.painel.mostrar(linhasDoMenu(this.menu!, this.painel.largura(), this.painel.altura()));
  }

  private apagar(): void {
    this.painel.esconder();
  }
}
