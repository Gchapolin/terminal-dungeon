import { describe, it, expect, vi } from "vitest";
import { CommandHandler } from "./commands.js";
import { Renderer } from "./render.js";
import type { GameClient } from "./net.js";
import type { CurseCard, StateMessage } from "../shared/types.js";

const maldicao: CurseCard = { id: "C9", tier: 1, type: "curse", name: "Pedágio do Troll", effect: "Perca seu melhor item." };

function st(ultimaPorta?: StateMessage["ultimaPorta"], rev = 1): StateMessage {
  return {
    t: "STATE",
    rev,
    phase: "OPTIONAL_TROUBLE",
    active: "p2",
    players: [
      { id: "p1", name: "Ana", level: 1, power: 1, handSize: 0, equipped: [], isDead: false },
      { id: "p2", name: "Bia", level: 1, power: 1, handSize: 0, equipped: [], isDead: false },
    ],
    turnOrder: ["p1", "p2"],
    currentTurnIndex: 1,
    yourHand: [],
    ...(ultimaPorta ? { ultimaPorta } : {}),
  };
}

function printed(fn: () => void): string {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    fn();
    return log.mock.calls.flat().join("\n");
  } finally {
    log.mockRestore();
  }
}

function handler() {
  const h = new CommandHandler({ send: vi.fn() } as unknown as GameClient, new Renderer());
  h.setMyId("p1");
  return h;
}

describe("carta da Porta na tela", () => {
  it("desenha a carta quando alguem abre uma Porta, uma vez so", () => {
    const h = handler();
    printed(() => h.setState(st()));
    const out = printed(() => h.setState(st({ vez: 1, carta: maldicao }, 2)));
    expect(out).toContain("Carta da Porta");
    expect(out).toContain("PEDÁGIO DO TROLL");
    expect(out).toContain("EFEITO");
    expect(printed(() => h.setState(st({ vez: 1, carta: maldicao }, 3)))).not.toContain("PEDÁGIO DO TROLL");
  });

  it("nao repete a ultima Porta ao entrar no meio da partida", () => {
    const h = handler();
    expect(printed(() => h.setState(st({ vez: 4, carta: maldicao })))).not.toContain("Carta da Porta");
  });
});
