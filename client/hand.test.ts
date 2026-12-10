import { describe, it, expect } from "vitest";
import { NumberedHand, acoes, describeCard, nextStepHint, excessReceiver, type HandEntry, type Table } from "./hand.js";
import type { Card, ClassCard, ClassName, CurseCard, EventCard, FightState, InstantCard, ItemCard, LevelUpCard, MonsterCard, StateMessage } from "../shared/types.js";

const item = (id: string, bonus = 2): ItemCard => ({ id, tier: 1, type: "item", name: `Adaga ${id}`, bonus, text: "Afiada.", slot: "mao" });
const monster = (id: string, level: number): MonsterCard => ({
  id,
  tier: 1,
  type: "monster",
  name: `Goblin ${id}`,
  level,
  treasures: 1,
  reward: "+1 Nível",
  text: "Fracote.",
});
const inst = (id: string, fields: Partial<InstantCard>): InstantCard => ({
  id,
  tier: 1,
  type: "inst",
  name: `Poção ${id}`,
  effect: "Use em combate.",
  ...fields,
});
const levelup: LevelUpCard = { id: "L1", tier: 1, type: "levelup", name: "Suborno", effect: "Suba 1 Nível." };
const event: EventCard = { id: "E1", tier: 1, type: "event", name: "Festa", effect: "Ganhe 1 Nível.", levels: 1 };
const curse: CurseCard = { id: "C1", tier: 1, type: "curse", name: "Azar", effect: "Perca 1 Nível.", levels: -1 };

function state(fields: Partial<StateMessage> = {}): StateMessage {
  return {
    t: "STATE",
    rev: 1,
    phase: "OPEN_DOOR",
    active: "p1",
    players: [
      { id: "p1", name: "Ana", level: 3, power: 5, handSize: 0, equipped: [], isDead: false },
      { id: "p2", name: "Bia", level: 2, power: 2, handSize: 0, equipped: [], isDead: false },
      { id: "p3", name: "Caio", level: 2, power: 2, handSize: 0, equipped: [], isDead: false },
    ],
    turnOrder: ["p1", "p2", "p3"],
    currentTurnIndex: 0,
    ...fields,
  };
}

const table = (hand: HandEntry[], fields: Partial<StateMessage> = {}): Table => ({ state: state(fields), myId: "p1", hand });

const numbers = (hand: NumberedHand) => hand.entries().map(([n, c]) => `${n}:${c.id}`);

describe("NumberedHand", () => {
  const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => item(id));

  it("numbers the first hand 0..n-1 in order", () => {
    const hand = new NumberedHand();
    hand.set([a, b, c]);
    expect(numbers(hand)).toEqual(["0:a", "1:b", "2:c"]);
  });

  it("keeps a card's number when another card leaves the hand", () => {
    const hand = new NumberedHand();
    hand.set([a, b, c]);
    hand.set([a, c]);
    expect(numbers(hand)).toEqual(["0:a", "2:c"]);
    expect(hand.find("2")?.[1]).toBe(c);
    expect(hand.find("1")).toBeUndefined();
  });

  it("gives a new card the next number after the highest in use", () => {
    const hand = new NumberedHand();
    hand.set([a, b, c]);
    hand.set([b, c, d]);
    expect(numbers(hand)).toEqual(["1:b", "2:c", "3:d"]);
    hand.set([b]);
    hand.set([b, a]);
    expect(numbers(hand)).toEqual(["1:b", "2:a"]);
  });

  it("starts again at 0 when the hand was empty", () => {
    const hand = new NumberedHand();
    hand.set([a, b]);
    hand.set([]);
    hand.set([c]);
    expect(numbers(hand)).toEqual(["0:c"]);
  });

  it("returns the cards that were not in the hand before", () => {
    const hand = new NumberedHand();
    expect(hand.set([a, b])).toEqual([a, b]);
    expect(hand.set([b, c, d])).toEqual([c, d]);
    expect(hand.set([b, c, d])).toEqual([]);
  });

  it("renumbers 0..n-1 in hand order", () => {
    const hand = new NumberedHand();
    hand.set([a, b, c]);
    hand.set([c, d]);
    hand.renumber();
    expect(numbers(hand)).toEqual(["0:c", "1:d"]);
  });

  it("finds a card by its id as well as by its number", () => {
    const hand = new NumberedHand();
    hand.set([a, b]);
    expect(hand.find("b")).toEqual([1, b]);
    expect(hand.find("x")).toBeUndefined();
  });
});

describe("describeCard", () => {
  const text = (card: Card, n: number, t?: Table) => describeCard(card, n, t).join("\n");

  it("starts with the name and the type in Portuguese", () => {
    const lines = describeCard(monster("m", 2), 3);
    expect(lines[0]).toBe("Goblin m");
    expect(lines.join("\n")).toContain("Tipo: Monstro");
  });

  it("explains provoke for a monster and says whether I win it now", () => {
    const out = text(monster("m", 4), 3, table([], { phase: "OPTIONAL_TROUBLE" }));
    expect(out).toContain("provoke 3");
    expect(out).toContain("atrapalhar 3");
    expect(out).toContain("Procurar Encrenca");
    expect(out).toContain("Seu Poder agora: 5");
    expect(out).toContain("você vence");
    expect(out).toContain("Pode usar agora? Sim");

    const strong = text(monster("m", 8), 3, table([], { phase: "OPEN_DOOR" }));
    expect(strong).toContain("ainda não vence");
    expect(strong).toContain("Pode usar agora? Não");
  });

  it("explains equip for an item: bonus, any time, slot limit", () => {
    const out = text(item("i", 2), 1, table([]));
    expect(out).toContain("Tipo: Item");
    expect(out).toContain("equip 1");
    expect(out).toContain("+2");
    expect(out).toContain("a qualquer momento");
    expect(out).toContain("item mais fraco volta");
  });

  it("explains levelup without a number and the 1 per turn limit", () => {
    const out = text(levelup, 0, table([]));
    expect(out).toContain("Tipo: Subir de nível");
    expect(out).toContain("levelup");
    expect(out).not.toContain("levelup 0");
    expect(out).toContain("1 por turno");
  });

  it("uses play for a bonus instant and mod for a monster modifier", () => {
    const fight = { phase: "FIGHT" as const, fight: { monster: monster("m", 3), attacker: "p1", modifiers: 0, modifierCount: 0, playerPower: 5, monsterPower: 3, monsterBonus: 0, ultimaMudanca: 0, passaram: [], provocado: false } };
    const bonus = text(inst("x", { bonus: 3 }), 2, table([], fight));
    expect(bonus).toContain("Tipo: Instantâneo");
    expect(bonus).toContain("play 2");
    expect(bonus).toContain("+3");
    expect(bonus).toContain("Pode usar agora? Sim");

    const mod = text(inst("y", { monster: -2 }), 4, table([], fight));
    expect(mod).toContain("mod 4");
    expect(mod).toContain("Monstro -2");
    expect(mod).toContain("1 modificador por Monstro");

    const used = { ...fight, fight: { ...fight.fight, modifierCount: 1 } };
    expect(text(inst("y", { monster: -2 }), 4, table([], used))).toContain("Pode usar agora? Não");
    expect(text(inst("x", { bonus: 3 }), 2, table([]))).toContain("Pode usar agora? Não");
  });

  it("explains escape and win-up-to instants", () => {
    expect(text(inst("e", { escape: true }), 1)).toContain("foge");
    expect(text(inst("w", { winUpTo: 4 }), 1)).toContain("Nível 4 ou menor");
  });

  it("explains playing an event on my turn outside a fight", () => {
    const out = text(event, 5, table([]));
    expect(out).toContain("Tipo: Evento");
    expect(out).toContain("play 5");
    expect(out).toContain("fora de combate");
    expect(out).toContain("vale para você");
    expect(out).toContain("Pode usar agora? Sim");
    expect(text(event, 5, table([], { active: "p2" }))).toContain("Pode usar agora? Não");
  });

  it("explains casting a curse on any player with play <n> @nome", () => {
    const out = text(curse, 6, table([], { active: "p2" }));
    expect(out).toContain("Tipo: Maldição");
    expect(out).toContain("play 6 @");
    expect(out).toContain("play 6 @Bia");
    expect(out).toContain("qualquer jogador");
    expect(out).toContain("a qualquer momento");
    expect(out).toContain("Pode usar agora? Sim");
  });
});

describe("nextStepHint", () => {
  it("says nothing when it is not my turn", () => {
    expect(nextStepHint(table([], { active: "p2" }))).toBeUndefined();
  });

  it("asks to open the door and lists items, level-up and events I can use", () => {
    const hint = nextStepHint(table([[1, item("i")], [3, levelup], [4, event], [5, monster("m", 1)]]))!;
    expect(hint).toContain("open");
    expect(hint).toContain("equip 1");
    expect(hint).toContain("levelup");
    expect(hint).toContain("play 4");
    expect(hint).not.toContain("5");
  });

  it("says fight when my power already wins", () => {
    const hint = nextStepHint(
      table([], { phase: "FIGHT", fight: { monster: monster("m", 4), attacker: "p1", modifiers: 0, modifierCount: 0, playerPower: 5, monsterPower: 4, monsterBonus: 0, ultimaMudanca: 0, passaram: [], provocado: false } })
    )!;
    expect(hint).toContain("fight");
    expect(hint).not.toContain("flee");
  });

  it("lists instants, modifiers and flee when I am losing", () => {
    const hand: HandEntry[] = [[2, inst("x", { bonus: 3 })], [3, inst("y", { monster: -2 })], [6, inst("w", { winUpTo: 2 })]];
    const hint = nextStepHint(
      table(hand, { phase: "FIGHT", fight: { monster: monster("m", 7), attacker: "p1", modifiers: 1, modifierCount: 0, playerPower: 5, monsterPower: 7, monsterBonus: 0, ultimaMudanca: 0, passaram: [], provocado: false } })
    )!;
    expect(hint).toContain("5");
    expect(hint).toContain("8");
    expect(hint).toContain("play 2");
    expect(hint).toContain("mod 3");
    expect(hint).not.toContain("play 6");
    expect(hint).toContain("flee");
    expect(hint).toContain("d20 contra o d20 do Monstro");
    expect(hint).not.toContain("5 ou 6");
    expect(hint).toContain("fight");
  });

  it("lists only the monsters I beat now for provoke, then loot and end", () => {
    const hint = nextStepHint(table([[4, monster("a", 5)], [7, monster("b", 6)]], { phase: "OPTIONAL_TROUBLE" }))!;
    expect(hint).toContain("provoke 4");
    expect(hint).not.toContain("provoke 7");
    expect(hint).toContain("loot");
    expect(hint).toContain("end");
  });

  it("offers loot and end while looting", () => {
    const hint = nextStepHint(table([], { phase: "LOOT" }))!;
    expect(hint).toContain("loot");
    expect(hint).toContain("end");
  });

  it("says how many cards leave at the end of the turn and to whom", () => {
    const seven: HandEntry[] = [0, 1, 2, 3, 4, 5, 6].map((n) => [n, item(`i${n}`)]);
    const hint = nextStepHint(table(seven, { phase: "END_TURN" }))!;
    expect(hint).toContain("end");
    expect(hint).toContain("2 cartas vão para Bia");

    const lowest = state({ phase: "END_TURN" });
    lowest.players[0] = { ...lowest.players[0], level: 1 };
    expect(nextStepHint({ state: lowest, myId: "p1", hand: seven })).toContain("2 cartas serão descartadas");
    expect(nextStepHint(table(seven.slice(0, 5), { phase: "END_TURN" }))).not.toContain("descart");
  });
});

describe("excessReceiver", () => {
  it("picks the lowest-level other player, ties going to the next in turn order", () => {
    expect(excessReceiver(state(), "p1")).toBe("Bia");
    const s = state();
    s.players[2] = { ...s.players[2], level: 5 };
    s.players[0] = { ...s.players[0], level: 2 };
    // Ana and Bia tie at level 2; after Caio (p3) the turn order goes to Ana first
    expect(excessReceiver(s, "p3")).toBe("Ana");
  });

  it("is nobody when I am already the lowest level or tied", () => {
    const s = state();
    s.players[0] = { ...s.players[0], level: 2 };
    expect(excessReceiver(s, "p1")).toBeUndefined();
  });
});

describe("classes and slots in describeCard", () => {
  const text = (card: Card, n: number, t?: Table) => describeCard(card, n, t).join("\n");
  const classCard: ClassCard = { id: "K1", tier: 1, type: "class", name: "Mago", text: "Estudou demais." };
  const piece = (name: string, slot: ItemCard["slot"]): ItemCard => ({ id: name, tier: 1, type: "item", name, bonus: 1, text: "x", slot });

  it("shows a class card's ability, compatible items and how to play it", () => {
    const out = text(classCard, 2, table([]));
    expect(out).toContain("Tipo: Classe");
    expect(out).toContain("Banir");
    expect(out).toContain("Cajado do Relâmpago");
    expect(out).toContain("play 2");
    expect(out).toContain("Pode usar agora? Sim");
    expect(text(classCard, 2, table([], { phase: "FIGHT" }))).toContain("Pode usar agora? Não");
  });

  it("shows an item's slot and the classes it suits", () => {
    const out = text(piece("Capa +1", "acessorio"), 1);
    expect(out).toContain("Espaço: Acessório");
    for (const name of ["Ladrão", "Bardo", "Patrulheiro", "Xamã"]) expect(out).toContain(name);
    expect(text(piece("Cajado do Relâmpago +7", "duas_maos"), 1)).toContain("Espaço: Duas mãos");
  });

  it("says when my class cannot equip a weapon", () => {
    const t = table([]);
    t.state.players[0] = { ...t.state.players[0], classe: "Mago" };
    const out = text(piece("Espada Curta +3", "mao"), 4, t);
    expect(out).toContain("Pode usar agora? Não");
    expect(text(piece("Elmo de Ferro +1", "cabeca"), 4, t)).toContain("Pode usar agora? Sim");
  });
});

describe("nextStepHint in someone else's fight", () => {
  const fight = (passaram: string[]) => ({
    monster: monster("m", 7),
    attacker: "p2",
    modifiers: 0,
    modifierCount: 0,
    playerPower: 5,
    monsterPower: 7,
    monsterBonus: 0,
    ultimaMudanca: 0,
    passaram,
    provocado: false,
  });

  it("tells a bystander to atrapalhar or passo, with the numbers of the bonus cards", () => {
    const hand: HandEntry[] = [[2, inst("x", { bonus: 3 })], [3, inst("y", { monster: -2 })]];
    const hint = nextStepHint(table(hand, { phase: "FIGHT", active: "p2", fight: fight([]) }))!;
    expect(hint).toContain("atrapalhar 2");
    expect(hint).not.toContain("atrapalhar 3");
    expect(hint).toContain("passo");
    expect(hint).toContain("ajudar [oferta]");
    expect(hint).not.toContain("help (ajudar)");
  });

  it("offers a monster from the hand to join the fight while it has no extra monster", () => {
    const hand: HandEntry[] = [[4, monster("o", 2)]];
    const hint = nextStepHint(table(hand, { phase: "FIGHT", active: "p2", fight: fight([]) }))!;
    expect(hint).toContain("atrapalhar 4");
    expect(hint).toContain("entra na luta");
    const cheia = { ...fight([]), monstroExtra: monster("z", 1) };
    expect(nextStepHint(table(hand, { phase: "FIGHT", active: "p2", fight: cheia }))).not.toContain("atrapalhar 4");
  });

  it("counts hinder bonuses and the extra monster in the monster's power", () => {
    const f = { ...fight([]), monsterBonus: 2, monstroExtra: monster("z", 3) };
    expect(nextStepHint(table([], { phase: "FIGHT", active: "p2", fight: f }))).toContain("contra o Monstro 12");
  });

  it("names who fights instead of saying 'ele'", () => {
    const hint = nextStepHint(table([], { phase: "FIGHT", active: "p2", fight: fight([]) }))!;
    expect(hint).toContain("Bia pode lutar");
    expect(hint).not.toContain("ele pode lutar");
  });

  it("is still silent for a bystander outside a fight", () => {
    expect(nextStepHint(table([], { phase: "OPEN_DOOR", active: "p2" }))).toBeUndefined();
  });

  it("tells the attacker to wait while someone has not passed", () => {
    const waiting = nextStepHint(table([], { phase: "FIGHT", fight: { ...fight(["p3"]), attacker: "p1" } }))!;
    expect(waiting).toContain("Aguarde");
    expect(waiting).toContain("20 s");
    const done = nextStepHint(table([], { phase: "FIGHT", fight: { ...fight(["p2", "p3"]), attacker: "p1" } }))!;
    expect(done).not.toContain("Aguarde");
  });
});

describe("acoes: the action menu's list", () => {
  const cmds = (t: Table) => acoes(t).map((a) => a.comando);
  const fight = (fields: Partial<FightState> = {}): FightState => ({
    monster: monster("m", 7),
    attacker: "p2",
    modifiers: 0,
    modifierCount: 0,
    playerPower: 5,
    monsterPower: 7,
    monsterBonus: 0,
    ultimaMudanca: 0,
    passaram: [],
    provocado: false,
    ...fields,
  });
  const comClasse = (t: Table, classe: ClassName, level = 3): Table => {
    t.state.players[0] = { ...t.state.players[0], classe, level };
    return t;
  };
  const hand: HandEntry[] = [[1, item("i")], [3, levelup], [4, event], [6, curse]];

  it("puts open first on my turn, then my cards, then looking and talking", () => {
    const list = cmds(table(hand));
    expect(list[0]).toBe("open");
    expect(list).toEqual(expect.arrayContaining(["equip 1", "levelup", "play 4", "play 6 @jogador"]));
    const equip = (t: Table) => acoes(t).find((a) => a.comando === "equip 1")?.detalhe;
    expect(equip(table(hand))).toBe("Adaga i, +2");
    expect(equip(table([[1, { ...item("i", 1), name: "Elmo +1" }]]))).toBe("Elmo +1");
    expect(list.slice(-4)).toEqual(["hand", "descricao <n>", "status", "chat <mensagem>"]);
    expect(list).not.toContain("passo");
  });

  it("asks who to curse, and leaves chat on the prompt to finish", () => {
    const all = acoes(table(hand));
    const maldicao = all.find((a) => a.comando === "play 6 @jogador")!;
    expect(maldicao.escolhas?.map((a) => a.comando)).toEqual(["play 6 @Bia", "play 6 @Caio"]);
    expect(all.find((a) => a.comando === "descricao <n>")?.escolhas?.map((a) => a.comando)).toEqual([
      "descricao 1",
      "descricao 3",
      "descricao 4",
      "descricao 6",
    ]);
    expect(all.find((a) => a.comando === "chat <mensagem>")?.digitar).toBe("chat ");
  });

  it("gives a player waiting outside a fight what works any time, and none of the turn's moves", () => {
    const list = cmds(table(hand, { active: "p2" }));
    expect(list).toEqual(expect.arrayContaining(["equip 1", "levelup", "play 6 @jogador", "hand", "status"]));
    for (const c of ["open", "play 4", "loot", "end", "passo"]) expect(list).not.toContain(c);
  });

  it("lists the turn's moves in each phase", () => {
    const monstros: HandEntry[] = [[4, monster("a", 5)], [7, monster("b", 6)]];
    expect(cmds(table(monstros, { phase: "OPTIONAL_TROUBLE" })).slice(0, 3)).toEqual(["provoke 4", "loot", "end"]);
    expect(cmds(table([], { phase: "LOOT" })).slice(0, 2)).toEqual(["loot", "end"]);
    expect(cmds(table([], { phase: "END_TURN" }))[0]).toBe("end");
    expect(cmds(table([], { phase: "LOBBY" }))).toEqual(["hand", "status", "chat <mensagem>"]);
  });

  it("offers discard, card by card, when my hand is over the limit", () => {
    const seven: HandEntry[] = Array.from({ length: 7 }, (_, n) => [n, item(`x${n}`)]);
    const discard = acoes(table(seven, { phase: "END_TURN" })).find((a) => a.comando === "discard <n>")!;
    expect(discard.escolhas).toHaveLength(7);
    expect(cmds(table(seven.slice(0, 5), { phase: "END_TURN" }))).not.toContain("discard <n>");
    expect(cmds(table(seven))).not.toContain("discard <n>");
  });

  it("leaves out items my class cannot equip", () => {
    const espada: ItemCard = { ...item("e", 3), name: "Espada Curta +3" };
    expect(cmds(comClasse(table([[2, espada]]), "Mago"))).not.toContain("equip 2");
    expect(cmds(table([[2, espada]]))).toContain("equip 2");
  });

  it("in someone else's fight: atrapalhar, a bonus for the fighter, ajudar and passo", () => {
    const cards: HandEntry[] = [[2, inst("x", { bonus: 3 })], [5, monster("o", 2)]];
    const all = acoes(table(cards, { phase: "FIGHT", active: "p2", fight: fight() }));
    const list = all.map((a) => a.comando);
    expect(list).toEqual(expect.arrayContaining(["atrapalhar 2", "atrapalhar 5", "play 2", "ajudar [oferta]", "passo"]));
    expect(all.find((a) => a.comando === "ajudar [oferta]")?.digitar).toBe("ajudar ");
    expect(list).not.toContain("fight");

    const depois = cmds(table(cards, { phase: "FIGHT", active: "p2", fight: fight({ passaram: ["p1"], helper: "p3" }) }));
    expect(depois).not.toContain("passo");
    expect(depois).not.toContain("ajudar [oferta]");
  });

  it("the accepted helper has no passo, and the fighter does not wait for them", () => {
    const ajudo = table([], { phase: "FIGHT", active: "p2", fight: fight({ helper: "p1", helperPower: 3 }) });
    expect(cmds(ajudo)).not.toContain("passo");
    expect(nextStepHint(ajudo)).toContain("Você ajuda Bia");
    const meu = fight({ attacker: "p1", helper: "p2", helperPower: 2, passaram: ["p3"] });
    expect(nextStepHint(table([], { phase: "FIGHT", fight: meu }))).not.toContain("Aguarde");
  });

  it("in my fight: answer a help offer first, then fight, instants and flee", () => {
    const meu = { attacker: "p1", helper: "p3", helperOffer: "o tesouro" };
    const all = acoes(table([[2, inst("x", { bonus: 3 })]], { phase: "FIGHT", fight: fight(meu) }));
    expect(all.slice(0, 5).map((a) => a.comando)).toEqual(["accept", "decline", "fight", "play 2", "flee"]);
    expect(all[0].detalhe).toBe("Caio entra na luta, pede: o tesouro");
    expect(all[2].detalhe).toBe("Poder 5 contra o Monstro 7");
    const aceito = cmds(table([], { phase: "FIGHT", fight: fight({ ...meu, helperPower: 2 }) }));
    expect(aceito[0]).toBe("fight");
  });

  it("offers the class ability only where the server takes it", () => {
    const cards: HandEntry[] = [[1, item("i")], [2, item("j")]];
    const deOutro = { phase: "FIGHT" as const, active: "p2", fight: fight() };
    const meu = { phase: "FIGHT" as const, fight: fight({ attacker: "p1" }) };

    const golpe = acoes(comClasse(table(cards, deOutro), "Ladrão")).find((a) => a.comando === "hab <n>")!;
    expect(golpe.detalhe).toContain("Golpe pelas costas");
    expect(golpe.escolhas?.map((a) => a.comando)).toEqual(["hab 1", "hab 2"]);
    expect(cmds(comClasse(table(cards, meu), "Ladrão"))).not.toContain("hab <n>");

    const furia = acoes(comClasse(table(cards, meu), "Guerreiro")).find((a) => a.digitar === "hab ");
    expect(furia?.comando).toBe("hab <n...>");
    expect(cmds(comClasse(table(cards, deOutro), "Guerreiro")).some((c) => c.startsWith("hab"))).toBe(false);

    expect(cmds(comClasse(table(cards, deOutro), "Bardo"))).toContain("hab <n>");
    expect(cmds(comClasse(table(cards, meu), "Bruxo", 2))).toContain("hab");
    expect(cmds(comClasse(table(cards, meu), "Bruxo", 1))).not.toContain("hab");
    expect(cmds(comClasse(table(cards), "Patrulheiro"))).toEqual(expect.arrayContaining(["hab", "hab fundo"]));
  });

  it("names the ability in a bystander's hint only when the class has one there", () => {
    const deOutro = { phase: "FIGHT" as const, active: "p2", fight: fight() };
    expect(nextStepHint(table([[1, item("i")]], deOutro))).not.toContain("hab");
    expect(nextStepHint(comClasse(table([[1, item("i")]], deOutro), "Ladrão"))).toContain("Golpe pelas costas");
  });

  it("leaves a dead player only looking and talking", () => {
    const t = table(hand);
    t.state.players[0] = { ...t.state.players[0], isDead: true };
    expect(cmds(t)).toEqual(["hand", "descricao <n>", "status", "chat <mensagem>"]);
  });
});
