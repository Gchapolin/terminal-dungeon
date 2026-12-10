import { describe, it, expect } from "vitest";
import { EventEmitter } from "events";
import { AJUDA_DO_MENU, MenuDeAcoes, linhasDoMenu, tecla, type Menu } from "./menu.js";
import type { Acao } from "./hand.js";

// eslint-disable-next-line no-control-regex -- matches terminal color and cursor codes
const semCor = (s: string) => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "");

const curse: Acao = {
  comando: "play 6 @jogador",
  detalhe: "maldição: Azar",
  escolhas: [{ comando: "play 6 @Bia" }, { comando: "play 6 @Caio" }],
};
const opcoes: Acao[] = [{ comando: "open", detalhe: "abre a Porta" }, { comando: "equip 1" }, curse];
const menu = (marcada = 0): Menu => ({ opcoes, marcada });

describe("tecla", () => {
  it("moves the mark with the arrows, wrapping at both ends", () => {
    expect(tecla(menu(0), { name: "down" })).toEqual({ menu: menu(1) });
    expect(tecla(menu(2), { name: "down" })).toEqual({ menu: menu(0) });
    expect(tecla(menu(0), { name: "up" })).toEqual({ menu: menu(2) });
  });

  it("picks the marked option with Enter, and any option by its number", () => {
    expect(tecla(menu(1), { name: "return" })).toEqual({ escolhida: opcoes[1] });
    expect(tecla(menu(0), { name: "2", sequence: "2" })).toEqual({ escolhida: opcoes[1] });
    expect(tecla(menu(0), { name: "9", sequence: "9" })).toEqual({ menu: menu(0) });
  });

  it("opens the second list of an option that has one", () => {
    expect(tecla(menu(2), { name: "return" })).toEqual({ menu: { opcoes: curse.escolhas, marcada: 0, escolhas: true } });
  });

  it("closes with Esc, and with a letter or Ctrl+C that then go on to the prompt", () => {
    expect(tecla(menu(), { name: "escape" })).toEqual({ fechar: true, repassar: false });
    expect(tecla(menu(), { name: "e", sequence: "e" })).toEqual({ fechar: true, repassar: true });
    expect(tecla(menu(), { name: "c", sequence: "\x03", ctrl: true })).toEqual({ fechar: true, repassar: true });
  });
});

describe("linhasDoMenu", () => {
  it("shows the help, then numbered options with the marked one pointed at", () => {
    const linhas = linhasDoMenu(menu(1), 80, 24).map(semCor);
    expect(linhas).toEqual([AJUDA_DO_MENU, "  1. open (abre a Porta)", "> 2. equip 1", "  3. play 6 @jogador (maldição: Azar)"]);
  });

  it("cuts every line to the terminal's width", () => {
    for (const linha of linhasDoMenu(menu(2), 20, 24).map(semCor)) expect(linha.length).toBeLessThan(20);
  });

  it("shows only the rows that fit, keeping the marked one in sight; numbers stop at 9", () => {
    const muitas: Menu = { opcoes: Array.from({ length: 12 }, (_, i) => ({ comando: `c${i}` })), marcada: 11 };
    const linhas = linhasDoMenu(muitas, 80, 6).map(semCor);
    expect(linhas).toHaveLength(5);
    expect(linhas[linhas.length - 1]).toBe(">    c11");
    expect(linhas[1]).toBe("  9. c8");
  });
});

describe("MenuDeAcoes", () => {
  function montar() {
    const input = new EventEmitter();
    const lidas: (string | undefined)[] = []; // what readline would get
    input.on("keypress", (s: string | undefined) => lidas.push(s));
    let escrito = "";
    const out = { write: (s: string) => ((escrito += s), true), columns: 80, rows: 24 };
    const fechou: (Acao | undefined)[] = [];
    const m = new MenuDeAcoes(input, out as unknown as ConstructorParameters<typeof MenuDeAcoes>[1], (a) =>
      fechou.push(a)
    );
    const aperta = (s: string | undefined, key: object) => input.emit("keypress", s, key);
    return { input, lidas, m, fechou, aperta, escrito: () => semCor(escrito) };
  }

  it("takes the keys from readline while open and gives them back with the action picked", () => {
    const { input, lidas, m, fechou, aperta, escrito } = montar();
    m.abrir(opcoes);
    expect(escrito()).toContain("> 1. open");
    aperta(undefined, { name: "down" });
    aperta("\r", { name: "return" });
    expect(lidas).toEqual([]);
    expect(fechou).toEqual([opcoes[1]]);
    expect(m.aberto()).toBe(false);
    aperta("x", { name: "x", sequence: "x" });
    expect(lidas).toEqual(["x"]);
    expect(input.listenerCount("keypress")).toBe(1);
  });

  it("closes on a letter and hands that letter to readline; Esc hands nothing", () => {
    const { lidas, m, fechou, aperta } = montar();
    m.abrir(opcoes);
    aperta("c", { name: "c", sequence: "c" });
    expect(fechou).toEqual([undefined]);
    expect(lidas).toEqual(["c"]);
    m.abrir(opcoes);
    aperta(undefined, { name: "escape" });
    expect(fechou).toEqual([undefined, undefined]);
    expect(lidas).toEqual(["c"]);
  });

  it("goes into the second list and picks from it by number", () => {
    const { m, fechou, aperta, escrito } = montar();
    m.abrir(opcoes);
    aperta("3", { name: "3", sequence: "3" });
    expect(escrito()).toContain("> 1. play 6 @Bia");
    aperta("2", { name: "2", sequence: "2" });
    expect(fechou).toEqual([curse.escolhas![1]]);
  });

  it("ignores the \\n of a \\r\\n Enter that arrives right after opening", () => {
    const { m, fechou, aperta } = montar();
    m.abrir(opcoes);
    aperta("\n", { name: "enter" });
    expect(m.aberto()).toBe(true);
    expect(fechou).toEqual([]);
  });

  it("prints server output above and makes the list again, keeping the same option marked", () => {
    const { m, fechou, aperta, escrito } = montar();
    m.abrir(opcoes);
    aperta(undefined, { name: "down" });
    const novas: Acao[] = [{ comando: "hand" }, { comando: "status" }, { comando: "equip 1" }];
    let impresso = false;
    m.imprimirPorCima(() => (impresso = true), () => novas);
    expect(impresso).toBe(true);
    expect(escrito()).toContain("> 3. equip 1");
    aperta("\r", { name: "return" });
    expect(fechou).toEqual([novas[2]]);
  });

  it("does not open with nothing to list", () => {
    const { m } = montar();
    m.abrir([]);
    expect(m.aberto()).toBe(false);
  });

  it("draws on the panel it is given (the split screen's chat) instead of the terminal", () => {
    let escrito = "";
    const out = { write: (s: string) => ((escrito += s), true), columns: 80, rows: 24 };
    const mostradas: string[][] = [];
    let escondido = 0;
    const painel = { largura: () => 30, altura: () => 6, mostrar: (l: string[]) => mostradas.push(l), esconder: () => escondido++ };
    const input = new EventEmitter();
    const m = new MenuDeAcoes(input, out as unknown as ConstructorParameters<typeof MenuDeAcoes>[1], () => {}, () => painel);
    m.abrir(opcoes);
    input.emit("keypress", "\x1b", { name: "escape" });
    expect(escrito).toBe("");
    expect(semCor(mostradas[0].join("\n"))).toContain("> 1. open");
    expect(escondido).toBe(1);
  });
});
