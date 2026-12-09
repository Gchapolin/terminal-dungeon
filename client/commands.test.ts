import { describe, it, expect, vi } from "vitest";
import { CommandHandler, antesDeEntrar, completar, conexaoDoAmbiente, pedirSenhaDeNovo } from "./commands.js";
import { Renderer } from "./render.js";
import type { GameClient } from "./net.js";
import type { Card, CurseCard, GamePhase, InstantCard, ItemCard, MonsterCard, StateMessage } from "../shared/types.js";

const item = (id: string): ItemCard => ({ id, tier: 1, type: "item", name: `Adaga ${id}`, bonus: 1, text: "Afiada.", slot: "mao" });
const [a, b, c, d] = ["a", "b", "c", "d"].map(item);
const goblin: MonsterCard = { id: "m", tier: 1, type: "monster", name: "Goblin", level: 1, treasures: 1, reward: "+1 Nível", text: "Fracote." };
const potion: InstantCard = { id: "x", tier: 1, type: "inst", name: "Poção", effect: "+2 em combate.", bonus: 2 };
const curse: CurseCard = { id: "C1", tier: 1, type: "curse", name: "Azar", effect: "Perca 1 Nível.", levels: -1 };

function st(active: string, phase: GamePhase, hand: Card[], rev = 1): StateMessage {
  return {
    t: "STATE",
    rev,
    phase,
    active,
    players: [
      { id: "p1", name: "Ana", level: 3, power: 3, handSize: hand.length, equipped: [], isDead: false },
      { id: "p2", name: "Bia", level: 2, power: 2, handSize: 0, equipped: [], isDead: false },
    ],
    turnOrder: ["p1", "p2"],
    currentTurnIndex: active === "p1" ? 0 : 1,
    yourHand: hand,
  };
}

function setup() {
  const send = vi.fn();
  const handler = new CommandHandler({ send } as unknown as GameClient, new Renderer());
  handler.setMyId("p1");
  return { handler, send };
}

// Everything printed with console.log while fn runs
function printed(fn: () => void): string {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    fn();
    return log.mock.calls.flat().join("\n");
  } finally {
    log.mockRestore();
  }
}

const count = (text: string, part: string) => text.split(part).length - 1;

describe("stable card numbers", () => {
  it("keeps a card's number after another card leaves the hand", () => {
    const { handler, send } = setup();
    printed(() => {
      handler.setHand([a, b, c]);
      handler.setState(st("p2", "OPEN_DOOR", [a, b, c]));
      handler.setState(st("p2", "OPEN_DOOR", [a, c], 2));
      handler.execute("equip 2");
    });
    expect(send).toHaveBeenCalledWith({ t: "ACTION", kind: "EQUIP", cardId: "c" });

    send.mockClear();
    expect(printed(() => handler.execute("equip 1"))).toContain("não encontrada");
    expect(send).not.toHaveBeenCalled();
  });

  it("gives a new card the next number and still accepts a card id", () => {
    const { handler, send } = setup();
    printed(() => {
      handler.setHand([a, b, c]);
      handler.setState(st("p2", "OPEN_DOOR", [a, c, d]));
      handler.execute("discard 3");
      handler.execute("discard b");
    });
    expect(send).toHaveBeenCalledWith({ t: "ACTION", kind: "DISCARD", cardIds: ["d"] });
    expect(send).toHaveBeenCalledTimes(1);
    printed(() => handler.execute("discard a"));
    expect(send).toHaveBeenLastCalledWith({ t: "ACTION", kind: "DISCARD", cardIds: ["a"] });
  });

  it("renumbers the hand 0..n-1 when my turn starts", () => {
    const { handler, send } = setup();
    printed(() => {
      handler.setHand([a, b, c]);
      handler.setState(st("p2", "OPEN_DOOR", [a, c]));
      handler.setState(st("p1", "OPEN_DOOR", [a, c], 2));
      handler.execute("equip 1");
    });
    expect(send).toHaveBeenCalledWith({ t: "ACTION", kind: "EQUIP", cardId: "c" });
  });

  it("resolves provoke, mod and play through the same numbers", () => {
    const { handler, send } = setup();
    printed(() => {
      handler.setHand([a, goblin, potion]);
      handler.setState(st("p2", "OPEN_DOOR", [a, goblin, potion]));
      handler.setState(st("p2", "OPEN_DOOR", [goblin, potion], 2));
      handler.execute("provoke 1");
      handler.execute("mod 2");
      handler.execute("play 2");
    });
    expect(send.mock.calls.map(([m]) => `${m.kind}:${m.cardId}`)).toEqual(["PROVOKE:m", "MOD:x", "PLAY:x"]);
  });

  it("shows the same numbers in hand and view hand", () => {
    const { handler } = setup();
    printed(() => {
      handler.setHand([a, b, c]);
      handler.setState(st("p2", "OPEN_DOOR", [a, c]));
    });
    for (const cmd of ["hand", "view hand", "view all"]) {
      const out = printed(() => handler.execute(cmd));
      expect(out, cmd).toContain("[2]");
      expect(out, cmd).not.toContain("[1]");
    }
  });
});

describe("automatic hand display", () => {
  it("shows the hand when my turn starts", () => {
    const { handler } = setup();
    handler.setHand([a]);
    const out = printed(() => handler.setState(st("p1", "OPEN_DOOR", [a])));
    expect(out).toContain("Sua vez! Sua mão:");
    expect(out).toContain("[0]");
  });

  it("does not announce the first hand of the game as new cards", () => {
    const { handler } = setup();
    expect(printed(() => handler.setState(st("p2", "OPEN_DOOR", [a, b])))).toBe("");
    const other = setup().handler;
    other.setHand([a, b]);
    expect(printed(() => other.setState(st("p2", "OPEN_DOOR", [a, b])))).toBe("");
  });

  it("lists the new cards by name, then the hand", () => {
    const { handler } = setup();
    handler.setHand([a]);
    printed(() => handler.setState(st("p2", "OPEN_DOOR", [a])));
    const out = printed(() => handler.setState(st("p2", "LOOT", [a, goblin], 2)));
    expect(out).toContain("Cartas novas: Goblin.");
    expect(out.indexOf("Goblin.")).toBeLessThan(out.indexOf("[1]"));
    expect(out).toContain("Sua mão:");
  });

  it("shows the hand as it ended when my turn ends", () => {
    const { handler } = setup();
    handler.setHand([a, b, c, d]);
    printed(() => handler.setState(st("p1", "END_TURN", [a, b, c, d])));
    const out = printed(() => handler.setState(st("p2", "OPEN_DOOR", [c, d], 2)));
    expect(out).toContain("Seu turno acabou.");
    expect(out).toContain("[2]");
    expect(out).not.toContain("[0]");
  });

  it("prints the hand only once when several reasons apply", () => {
    const { handler } = setup();
    handler.setHand([a]);
    printed(() => handler.setState(st("p2", "END_TURN", [a])));
    const out = printed(() => handler.setState(st("p1", "OPEN_DOOR", [a, goblin], 2)));
    expect(out).toContain("Sua vez!");
    expect(out).toContain("Cartas novas: Goblin.");
    expect(count(out, "Sua mão:")).toBe(1);
  });

  it("stays quiet on a state that changes nothing for me", () => {
    const { handler } = setup();
    handler.setHand([a]);
    printed(() => handler.setState(st("p2", "OPEN_DOOR", [a])));
    expect(printed(() => handler.setState(st("p2", "FIGHT", [a], 2)))).toBe("");
  });
});

describe("Mestre hints", () => {
  it("prints a hint when my turn starts and when my phase changes, not on every state", () => {
    const { handler } = setup();
    handler.setHand([a]);
    const start = printed(() => handler.setState(st("p1", "OPEN_DOOR", [a])));
    expect(start).toContain("[MESTRE] ");
    expect(start).toContain("open");
    expect(start.indexOf("[MESTRE]")).toBeGreaterThan(start.indexOf("Sua mão:"));

    expect(printed(() => handler.setState(st("p1", "OPEN_DOOR", [a], 2)))).not.toContain("[MESTRE]");
    expect(printed(() => handler.setState(st("p1", "OPTIONAL_TROUBLE", [a], 3)))).toContain("[MESTRE] ");
  });

  it("gives no hint on another player's turn", () => {
    const { handler } = setup();
    handler.setHand([a]);
    expect(printed(() => handler.setState(st("p2", "OPEN_DOOR", [a])))).not.toContain("[MESTRE]");
    expect(printed(() => handler.setState(st("p2", "FIGHT", [a], 2)))).not.toContain("[MESTRE]");
  });
});

describe("play with a target", () => {
  it("sends the curse target without the @", () => {
    const { handler, send } = setup();
    handler.setHand([curse]);
    printed(() => handler.execute("play 0 @Bia"));
    expect(send).toHaveBeenCalledWith({ t: "ACTION", kind: "PLAY", cardId: "C1", target: "Bia" });
  });

  it("explains how to cast a curse played without a target and sends nothing", () => {
    const { handler, send } = setup();
    handler.setHand([curse]);
    const out = printed(() => handler.execute("play 0"));
    expect(out).toContain("play 0 @");
    expect(send).not.toHaveBeenCalled();
  });

  it("plays other cards without a target", () => {
    const { handler, send } = setup();
    handler.setHand([potion]);
    printed(() => handler.execute("play 0"));
    expect(send).toHaveBeenCalledWith({ t: "ACTION", kind: "PLAY", cardId: "x" });
  });
});

describe("descricao", () => {
  it("describes a hand card under every alias", () => {
    const { handler } = setup();
    handler.setHand([goblin]);
    printed(() => handler.setState(st("p2", "OPEN_DOOR", [goblin])));
    for (const cmd of ["descricao 0", "descrição 0", "desc 0", "show 0", "DESC m"]) {
      const out = printed(() => handler.execute(cmd));
      expect(out, cmd).toContain("GOBLIN");
      expect(out, cmd).toContain("Tipo: Monstro");
      expect(out, cmd).toContain("Como usar");
      expect(out, cmd).toContain("provoke 0");
    }
  });

  it("says so when the card is not in the hand", () => {
    const { handler } = setup();
    expect(printed(() => handler.execute("descricao 4"))).toContain("não encontrada");
    expect(printed(() => handler.execute("descricao"))).toContain("Uso: descricao");
  });
});

describe("rules and help", () => {
  it("covers every rule a new player needs", () => {
    const out = printed(() => setup().handler.execute("rules"));
    for (const part of [
      "Nível 15",
      "Abrir a Porta",
      "Combate",
      "Procurar Encrenca",
      "Saquear",
      "Encerrar o Turno",
      "Poder = Nível",
      "mod <n>",
      "1 modificador por Monstro",
      "fuga é d20 contra o d20 do Monstro",
      "Ao pegar ou trocar de classe",
      "empate",
      "Nível 1",
      "3 cartas de Tesouro",
      "CLASSES",
      "FICHA DE EQUIPAMENTO",
      "janela",
      "d20",
      "atrapalhar <n>",
      "monstro da mão",
      "1 monstro extra por luta",
      "passo",
      "hab",
      "Cavaleiro",
      "discard <n> [n...]",
      "resolve sozinho",
      "+2 Níveis",
      "1 por turno",
      "play <n> @nome",
      "menor nível",
      "descartado",
      "descricao <n>",
    ]) {
      expect(out, part).toContain(part);
    }
    for (const line of out.split("\n")) expect(line.length, line).toBeLessThanOrEqual(72);
  });

  it("lists descricao in help", () => {
    expect(printed(() => setup().handler.execute("help"))).toContain("descricao");
  });
});

describe("class commands", () => {
  const sent = (cmds: string[]) => {
    const { handler, send } = setup();
    printed(() => {
      handler.setHand([a, b, c]);
      handler.setState(st("p2", "OPEN_DOOR", [a, b, c]));
      for (const cmd of cmds) handler.execute(cmd);
    });
    return send.mock.calls.map(([m]) => m);
  };

  it("hab sends the numbered cards and an optional target without the @", () => {
    expect(sent(["hab 0 2"])).toEqual([{ t: "ACTION", kind: "HAB", cardIds: ["a", "c"] }]);
    expect(sent(["hab 1 @Bia"])).toEqual([{ t: "ACTION", kind: "HAB", cardIds: ["b"], target: "Bia" }]);
    expect(sent(["hab"])).toEqual([{ t: "ACTION", kind: "HAB", cardIds: [] }]);
    expect(sent(["hab fundo"])).toEqual([{ t: "ACTION", kind: "HAB", target: "fundo" }]);
  });

  it("hab does not send when a card is not in the hand", () => {
    const { handler, send } = setup();
    handler.setHand([a]);
    expect(printed(() => handler.execute("hab 0 9"))).toContain("não encontrada");
    expect(send).not.toHaveBeenCalled();
  });

  it("atrapalhar, passo and discard with several cards send the table's messages", () => {
    expect(sent(["atrapalhar 1"])).toEqual([{ t: "ACTION", kind: "ATRAPALHAR", cardId: "b" }]);
    expect(sent(["passo"])).toEqual([{ t: "ACTION", kind: "PASSO" }]);
    expect(sent(["discard 0 2"])).toEqual([{ t: "ACTION", kind: "DISCARD", cardIds: ["a", "c"] }]);
  });

  it("atrapalhar and discard without a card print the usage", () => {
    const { handler, send } = setup();
    expect(printed(() => handler.execute("atrapalhar"))).toContain("Uso: atrapalhar <número da carta>");
    expect(printed(() => handler.execute("discard"))).toContain("Uso: discard");
    expect(send).not.toHaveBeenCalled();
  });

  it("status and view all show the class, the sheet and the class bonus", () => {
    const { handler } = setup();
    const staff = { ...item("s"), name: "Cajado do Relâmpago +7", bonus: 7, slot: "duas_maos" as const };
    const s = st("p1", "OPEN_DOOR", []);
    s.players[0] = { ...s.players[0], power: 11, classe: "Mago", equipped: [staff] };
    printed(() => handler.setState(s));
    // eslint-disable-next-line no-control-regex -- strips terminal color codes
    const status = printed(() => handler.execute("status")).replace(/\x1b\[[0-9;]*m/g, "");
    expect(status).toContain("RESUMO");
    expect(status).toContain("CLASSE");
    expect(status).toContain("MAGO");
    expect(status).toMatch(/classe\s+\+1/);
    expect(status).toContain("CABEÇA");
    expect(status).toContain("vazio");
    expect(status).toContain("CAJADO DO RELÂMPAGO");
    const all = printed(() => handler.execute("view all"));
    expect(all).toContain("Mago");
    expect(all).toContain("Cabeça: (vazio)");
    expect(all).toContain("Cajado do Relâmpago +7");
  });

  it("status shows a curse waiting for the next fight", () => {
    const { handler } = setup();
    const s = st("p1", "OPEN_DOOR", []);
    s.players[0] = { ...s.players[0], maldicoes: [{ nome: "Maldição da Tumba", combate: -3 }] };
    printed(() => handler.setState(s));
    const out = printed(() => handler.execute("status"));
    expect(out).toContain("MALDIÇÃO DA TUMBA");
    expect(out).toContain("Próximo combate: -3");
  });

  it("lists the new commands in help", () => {
    const out = printed(() => setup().handler.execute("help"));
    for (const part of ["hab", "atrapalhar", "passo", "monstro da sua mão", "unequip <nome>"]) expect(out).toContain(part);
  });
});

describe("antes de entrar numa sala", () => {
  it("comando de jogo explica que falta entrar na sala", () => {
    const msg = antesDeEntrar("hand");
    expect(msg).toContain("hand");
    expect(msg).toMatch(/dentro de uma sala/);
    expect(msg).toContain("join");
    expect(msg).toContain("connect");
    expect(msg).not.toMatch(/desconhecido/i);
  });

  it("comando que nao existe continua desconhecido", () => {
    expect(antesDeEntrar("xyzzy")).toMatch(/Comando desconhecido: xyzzy/);
  });
});

describe("comandos em ingles ou portugues", () => {
  const sent = (cmds: string[]) => {
    const { handler, send } = setup();
    printed(() => {
      handler.setHand([a, b, c]);
      handler.setState(st("p1", "OPEN_DOOR", [a, b, c]));
      for (const cmd of cmds) handler.execute(cmd);
    });
    return send.mock.calls.map(([m]) => m);
  };

  it("o apelido envia a mesma acao que o nome canonico", () => {
    const pares = [
      ["abrir", "open"], ["lutar", "fight"], ["fugir", "flee"], ["fim", "end"], ["encerrar", "end"],
      ["saquear", "loot"], ["aceitar", "accept"], ["recusar", "decline"], ["subir", "levelup"],
      ["equipar 1", "equip 1"], ["provocar 0", "provoke 0"], ["descartar 0 2", "discard 0 2"],
      ["hinder 1", "atrapalhar 1"], ["pass", "passo"], ["ability 0", "hab 0"], ["ABRIR", "open"],
    ];
    for (const [apelido, canonico] of pares) {
      expect(sent([apelido]), apelido).toEqual(sent([canonico]));
      expect(sent([apelido]), apelido).not.toEqual([]);
    }
  });

  it("ajudar (assist) envia o pedido de ajuda no combate, com a oferta se houver", () => {
    expect(sent(["ajudar 1 tesouro"])).toEqual([{ t: "ACTION", kind: "HELP", offer: "1 tesouro" }]);
    expect(sent(["assist"])).toEqual([{ t: "ACTION", kind: "HELP" }]);
  });

  it("help e ajuda listam os dois nomes de cada comando", () => {
    for (const cmd of ["help", "ajuda"]) {
      const out = printed(() => setup().handler.execute(cmd));
      for (const part of ["open (abrir)", "fight (lutar)", "end (fim, encerrar)", "atrapalhar (hinder)", "ajudar"]) {
        expect(out, `${cmd}: ${part}`).toContain(part);
      }
    }
    expect(printed(() => setup().handler.execute("help abrir"))).toContain("Ajuda de open (abrir)");
  });

  it("comando desconhecido sugere pelo apelido tambem", () => {
    expect(printed(() => setup().handler.execute("lutr"))).toContain("'lutar'");
  });

  it("antes de entrar, o apelido de um comando de jogo pede para entrar na sala", () => {
    expect(antesDeEntrar("mao")).toMatch(/dentro de uma sala/);
  });
});

describe("completar com Tab", () => {
  it("completa a primeira palavra com nomes e apelidos", () => {
    expect(completar("abr")).toEqual([["abrir"], "abr"]);
    const [eq] = completar("equ");
    expect(eq).toEqual(expect.arrayContaining(["equip", "equipar"]));
    expect(eq.every((n) => n.startsWith("equ"))).toBe(true);
  });

  it("com a linha vazia ou sem casamento, mostra todos os comandos", () => {
    const [todos] = completar("");
    expect(todos).toEqual(expect.arrayContaining(["open", "abrir", "connect", "ajudar", "hinder"]));
    expect(completar("xyz")[0]).toEqual(todos);
  });

  it("nao completa os argumentos", () => {
    expect(completar("equip 1")).toEqual([[], "equip 1"]);
  });
});

describe("unequip por nome", () => {
  const peca = (id: string, name: string): ItemCard => ({ id, tier: 1, type: "item", name, bonus: 1, text: "", slot: "acessorio" });
  const manto = peca("T302-1", "Manto Encantado");
  const elmo = peca("T7", "Elmo de Ferro");

  function run(equipped: ItemCard[], cmd: string) {
    const { handler, send } = setup();
    const out = printed(() => {
      const state = st("p1", "OPEN_DOOR", []);
      state.players[0].equipped = equipped;
      handler.setState(state);
      handler.execute(cmd);
    });
    return { out, sent: send.mock.calls.map(([m]) => m) };
  }

  it("acha o item equipado por parte do nome, sem ligar para maiusculas e acentos", () => {
    for (const cmd of ["unequip manto", "unequip MANTO encantado", "unequip Mânto"]) {
      expect(run([elmo, manto], cmd).sent, cmd).toEqual([{ t: "ACTION", kind: "UNEQUIP", cardId: "T302-1" }]);
    }
  });

  it("continua aceitando o codigo da carta", () => {
    expect(run([elmo, manto], "unequip T7").sent).toEqual([{ t: "ACTION", kind: "UNEQUIP", cardId: "T7" }]);
  });

  it("sem item com esse nome, mostra o que esta equipado e nao envia nada", () => {
    const r = run([elmo, manto], "unequip espada");
    expect(r.sent).toEqual([]);
    expect(r.out).toContain("Elmo de Ferro");
    expect(r.out).toContain("Manto Encantado");
  });

  it("com dois itens diferentes no nome, pede mais do nome; com dois iguais, tira o primeiro", () => {
    const r = run([elmo, peca("T9", "Elmo Dourado")], "unequip elmo");
    expect(r.sent).toEqual([]);
    expect(r.out).toContain("Elmo Dourado");
    expect(run([manto, peca("T302-2", "Manto Encantado")], "unequip manto").sent).toEqual([
      { t: "ACTION", kind: "UNEQUIP", cardId: "T302-1" },
    ]);
  });

  it("sem argumento mostra o uso com o nome do item", () => {
    expect(run([manto], "unequip").out).toContain("Uso: unequip <nome do item>");
  });
});

describe("sala online", () => {
  it("start e iniciar pedem ao servidor para comecar a partida", () => {
    for (const cmd of ["start", "iniciar"]) {
      const { handler, send } = setup();
      printed(() => handler.execute(cmd));
      expect(send, cmd).toHaveBeenCalledWith({ t: "START" });
    }
  });

  it("le do ambiente onde conectar sozinho; a senha da sala fica com quem joga", () => {
    expect(conexaoDoAmbiente({ TD_CONECTAR: "127.0.0.1:4002" })).toEqual({ ip: "127.0.0.1", porta: "4002" });
    expect(conexaoDoAmbiente({})).toBeUndefined();
    expect(conexaoDoAmbiente({ TD_CONECTAR: "127.0.0.1" })).toBeUndefined();
  });

  it("na sala do navegador, senha errada pede de novo em vez de largar o jogador", () => {
    expect(pedirSenhaDeNovo("Senha incorreta", true)).toBe(true);
    expect(pedirSenhaDeNovo("Senha incorreta", false)).toBe(false);
    expect(pedirSenhaDeNovo("A sala está cheia", true)).toBe(false);
  });
});
