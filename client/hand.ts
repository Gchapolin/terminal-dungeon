// ============================================================================
// HAND - stable card numbers, and what each card and phase lets the player do
// ============================================================================

import { DEFAULT_HAND_LIMIT, JANELA_MS } from "../shared/types.js";
import { CLASSES, ROTULO_ESPACO, classesCompativeis, podeEquipar } from "../shared/classes.js";
import type { Card, FightState, InstantCard, StateMessage } from "../shared/types.js";
import { poderDoMonstro } from "../shared/utils.js";

export type HandEntry = [number, Card];

// A card keeps its number while it stays in the hand
export class NumberedHand {
  private cards: Card[] = [];
  private numbers = new Map<string, number>();

  // Replaces the hand. New cards get the next number after the highest in use.
  // Returns the cards that were not in the hand before.
  set(cards: Card[]): Card[] {
    const kept = new Map<string, number>();
    for (const card of cards) {
      const n = this.numbers.get(card.id);
      if (n !== undefined) kept.set(card.id, n);
    }
    const added = cards.filter((card) => !kept.has(card.id));
    let next = Math.max(-1, ...kept.values()) + 1;
    for (const card of added) kept.set(card.id, next++);
    this.cards = cards;
    this.numbers = kept;
    return added;
  }

  // 0..n-1 in hand order
  renumber(): void {
    this.numbers = new Map(this.cards.map((card, i) => [card.id, i]));
  }

  entries(): HandEntry[] {
    return this.cards
      .map((card): HandEntry => [this.numbers.get(card.id) ?? 0, card])
      .sort((x, y) => x[0] - y[0]);
  }

  // By number, or by card id
  find(arg: string): HandEntry | undefined {
    const entries = this.entries();
    return /^\d+$/.test(arg)
      ? entries.find(([n]) => n === Number(arg))
      : entries.find(([, card]) => card.id === arg);
  }
}

// What the guide needs to know about the game
export interface Table {
  state: StateMessage;
  myId: string;
  hand: HandEntry[];
}

type PlayerView = StateMessage["players"][number];

const TYPE_NAMES: Record<Card["type"], string> = {
  monster: "Monstro",
  item: "Item",
  levelup: "Subir de nível",
  inst: "Instantâneo",
  event: "Evento",
  curse: "Maldição",
  class: "Classe",
};

// One thing the player can do now, as the menu lists it and the Mestre's hint names it.
// comando is what runs; with escolhas the menu shows a second list instead (who to curse,
// which card); with digitar the menu leaves that text on the prompt for the player to finish.
export interface Acao {
  comando: string;
  detalhe?: string;
  escolhas?: Acao[];
  digitar?: string;
}

export const textoDaAcao = (a: Acao) => (a.detalhe ? `${a.comando} (${a.detalhe})` : a.comando);

const FLEE: Acao = {
  comando: "flee",
  detalhe: "d20 contra o d20 do Monstro: escapa se tirar mais; se perder, você perde Níveis",
};
const LOOT: Acao = { comando: "loot", detalhe: "pega 1 carta de Porta" };
const END: Acao = { comando: "end", detalhe: "encerra o turno" };
const AJUDAR: Acao = { comando: "ajudar [oferta]", detalhe: "entrar na luta", digitar: "ajudar " };
const PASSO: Acao = { comando: "passo", detalhe: "deixar a luta seguir" };

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

function orList(items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ou ${items[items.length - 1]}`;
}

const me = (t: Table) => t.state.players.find((p) => p.id === t.myId);
const myPower = (t: Table) => me(t)?.power ?? 0;

function fightPowers(f: FightState): { mine: number; monster: number } {
  return { mine: f.playerPower + (f.helperPower ?? 0), monster: poderDoMonstro(f) };
}

const myTurnOutsideFight = (t: Table) =>
  t.state.active === t.myId && t.state.phase !== "FIGHT" && t.state.phase !== "LOBBY";

// Mirrors the server's checks for playing an instant; undefined means it can be played now
function instantBlock(card: InstantCard, t: Table): string | undefined {
  const f = t.state.fight;
  if (t.state.phase !== "FIGHT" || !f) return "só durante um combate";
  if (!card.bonus && !card.monster && !card.escape && !card.winUpTo) return "esta carta não tem efeito em combate";
  if ((card.escape || card.winUpTo) && f.attacker !== t.myId) return "só quem enfrenta o Monstro pode jogá-la";
  if (card.winUpTo && f.monster.level > card.winUpTo) return `só contra Monstros de Nível ${card.winUpTo} ou menor`;
  if (card.monster && f.modifierCount >= 1) return "este Monstro já recebeu 1 modificador";
  return undefined;
}

const instantCommand = (card: InstantCard) => (card.monster ? "mod" : "play");

function instantLabel(card: InstantCard): string {
  return [
    card.bonus && `+${card.bonus} para quem enfrenta o Monstro`,
    card.monster && `Monstro ${signed(card.monster)}`,
    card.escape && "você foge do combate",
    card.winUpTo && `você vence Monstros de Nível ${card.winUpTo} ou menor`,
  ]
    .filter((part): part is string => !!part)
    .join(", ");
}

// Who gets the cards over the hand limit: the lowest-level other player, ties going to
// the next in turn order. Undefined when I am already the lowest (or tied): they are discarded.
export function excessReceiver(state: StateMessage, myId: string): string | undefined {
  const me = state.players.find((p) => p.id === myId);
  const i = state.turnOrder.indexOf(myId);
  let lowest: PlayerView | undefined;
  for (const id of [...state.turnOrder.slice(i + 1), ...state.turnOrder.slice(0, i)]) {
    const p = state.players.find((player) => player.id === id);
    if (p && (!lowest || p.level < lowest.level)) lowest = p;
  }
  return me && lowest && lowest.level < me.level ? lowest.name : undefined;
}

function handLimitNote(t: Table): string {
  const excess = t.hand.length - DEFAULT_HAND_LIMIT;
  if (excess <= 0) return "";
  const to = excessReceiver(t.state, t.myId);
  const where = to
    ? `${plural(excess, "vai", "vão")} para ${to} (menor nível)`
    : `${plural(excess, "será descartada", "serão descartadas")} (você já é o de menor nível)`;
  return (
    ` Você tem ${t.hand.length} cartas (limite ${DEFAULT_HAND_LIMIT}): ` +
    `ao encerrar, ${excess} ${plural(excess, "carta", "cartas")} ${where}. ` +
    "Para escolher o que sai, use ou descarte (discard <n>) antes."
  );
}

// Card name, type, text and a "Como usar" section for the card and the current situation
export function describeCard(card: Card, n: number, t?: Table): string[] {
  const lines = [card.name];
  const use: string[] = [];
  let now: string | undefined;

  switch (card.type) {
    case "monster": {
      lines.push(`Tipo: ${TYPE_NAMES.monster} (Nível ${card.level})`, card.text);
      lines.push(`Se vencer: ${card.reward} e ${card.treasures} ${plural(card.treasures, "tesouro", "tesouros")}.`);
      if (card.penalty) lines.push(`Penalidade: ${card.penalty}`);
      use.push(
        `provoke ${n} na fase Procurar Encrenca do seu turno: você luta contra ele.`,
        "Se o seu Poder já vence, o combate se resolve sozinho.",
        `atrapalhar ${n} na luta de outro jogador: ele entra na luta e soma o Nível ao Monstro (1 por luta).`
      );
      if (t) {
        const power = myPower(t);
        use.push(
          power >= card.level
            ? `Seu Poder agora: ${power}. Contra Nível ${card.level}, ${power > card.level ? "você vence" : "empata e o d20 decide (você vence)"}.`
            : `Seu Poder agora: ${power}. Contra Nível ${card.level}, você ainda não vence (faltam ${card.level - power}).`
        );
        now =
          t.state.active === t.myId && t.state.phase === "OPTIONAL_TROUBLE"
            ? "Sim."
            : "Não: só na fase Procurar Encrenca do seu turno.";
      }
      break;
    }
    case "item": {
      lines.push(`Tipo: ${TYPE_NAMES.item} (+${card.bonus})`, card.text);
      lines.push(`Espaço: ${ROTULO_ESPACO[card.slot]}`);
      const suits = classesCompativeis(card);
      lines.push(`Combina com: ${suits.length ? suits.join(", ") : "nenhuma classe"} (+1 de bônus de classe, até +3)`);
      use.push(
        `equip ${n}: soma +${card.bonus} ao seu Poder enquanto estiver equipado.`,
        "Pode equipar a qualquer momento. Se o espaço estiver cheio, o item mais fraco volta para a mão."
      );
      const classe = t && me(t)?.classe;
      if (classe && !podeEquipar(card, classe)) {
        use.push(`Sua classe (${classe}) não usa esta arma ou escudo.`);
        now = "Não: sua classe não pode equipá-la.";
      } else now = "Sim.";
      break;
    }
    case "class": {
      lines.push(`Tipo: ${TYPE_NAMES.class}`, `Habilidade: ${CLASSES[card.name].habilidade}`);
      lines.push(`Itens compatíveis: ${CLASSES[card.name].compativeis.join(", ")}`);
      use.push(
        `play ${n} no seu turno, fora de combate: a classe entra em jogo.`,
        "Uma classe por jogador: jogar outra troca. Ao pegar ou trocar, armas e escudos incompatíveis voltam para a mão.",
        "hab [n...]: usa a habilidade; os números são as cartas a descartar, quando ela pede."
      );
      if (t) now = myTurnOutsideFight(t) ? "Sim." : "Não: só no seu turno, fora de combate.";
      break;
    }
    case "levelup": {
      const levels = card.levels ?? 1;
      lines.push(`Tipo: ${TYPE_NAMES.levelup}`, card.effect);
      use.push(
        `levelup (sem número): usa uma carta de subir de nível e você ganha ${levels} ${plural(levels, "Nível", "Níveis")}.`,
        "Só pode usar 1 por turno."
      );
      now = "Sim, se ainda não usou uma neste turno.";
      break;
    }
    case "inst": {
      lines.push(`Tipo: ${TYPE_NAMES.inst}`, card.effect);
      const label = instantLabel(card);
      if (label) use.push(`${instantCommand(card)} ${n} durante um combate: ${label}.`);
      else use.push("Esta carta não tem efeito em combate.");
      if (card.monster) use.push("Máximo 1 modificador por Monstro.");
      if (card.escape || card.winUpTo) use.push("Só quem enfrenta o Monstro pode jogá-la.");
      if (t) {
        const block = instantBlock(card, t);
        now = block ? `Não: ${block}.` : "Sim.";
      }
      break;
    }
    case "event":
      lines.push(`Tipo: ${TYPE_NAMES.event}`, card.effect);
      use.push(`play ${n} no seu turno, fora de combate. O efeito vale para você.`);
      if (t) now = myTurnOutsideFight(t) ? "Sim." : "Não: só no seu turno, fora de combate.";
      break;
    case "curse": {
      const other = t?.state.players.find((p) => p.id !== t.myId)?.name ?? "nome";
      lines.push(`Tipo: ${TYPE_NAMES.curse}`, card.effect);
      use.push(
        `play ${n} @jogador: lança a maldição em qualquer jogador, a qualquer momento.`,
        `Exemplo: play ${n} @${other}`
      );
      now = "Sim.";
      break;
    }
  }

  if (card.type !== "monster" && card.type !== "item" && card.text) lines.push(card.text);
  lines.push("Como usar:", ...use.map((line) => `  ${line}`));
  if (now) lines.push(`Pode usar agora? ${now}`);
  return lines;
}

// ---------------------------------------------------------------------------
// What I can do now. Each list mirrors the server's checks, like instantBlock.
// ---------------------------------------------------------------------------

const cartas = <T extends Card["type"]>(t: Table, type: T) =>
  t.hand.filter((e): e is [number, Extract<Card, { type: T }>] => e[1].type === type);

// One option per card in my hand: `comando n`, with the card's name
const daMao = (t: Table, comando: string): Acao[] =>
  t.hand.map(([n, card]) => ({ comando: `${comando} ${n}`, detalhe: card.name }));

function equipaveis(t: Table): Acao[] {
  const classe = me(t)?.classe;
  return cartas(t, "item")
    .filter(([, card]) => !classe || podeEquipar(card, classe))
    .map(([n, card]) => ({
      comando: `equip ${n}`,
      detalhe: card.name.includes(`+${card.bonus}`) ? card.name : `${card.name}, +${card.bonus}`,
    }));
}

const subirDeNivel = (t: Table): Acao[] =>
  cartas(t, "levelup").length ? [{ comando: "levelup", detalhe: "sobe de Nível, 1 por turno" }] : [];

// Events and classes: my turn, outside a fight
const doMeuTurno = (t: Table): Acao[] =>
  myTurnOutsideFight(t)
    ? [
        ...cartas(t, "event").map(([n, card]) => ({ comando: `play ${n}`, detalhe: `evento: ${card.name}` })),
        ...cartas(t, "class").map(([n, card]) => ({ comando: `play ${n}`, detalhe: `classe ${card.name}` })),
      ]
    : [];

const instantes = (t: Table): Acao[] =>
  cartas(t, "inst")
    .filter(([, card]) => !instantBlock(card, t))
    .map(([n, card]) => ({ comando: `${instantCommand(card)} ${n}`, detalhe: instantLabel(card) }));

// Monsters from my hand that my Power beats now
function provocaveis(t: Table): Acao[] {
  const power = myPower(t);
  return cartas(t, "monster")
    .filter(([, card]) => card.level <= power)
    .map(([n, card]) => ({ comando: `provoke ${n}`, detalhe: `${card.name}, Nível ${card.level}: você vence` }));
}

// Someone else's fight: a bonus card for the Monster, or a monster from my hand (1 extra per fight)
function atrapalhar(t: Table, f: FightState): Acao[] {
  const bonus = cartas(t, "inst")
    .filter(([, card]) => !!card.bonus)
    .map(([n, card]) => ({ comando: `atrapalhar ${n}`, detalhe: `+${card.bonus} para o Monstro` }));
  const monstros = f.monstroExtra
    ? []
    : cartas(t, "monster").map(([n, card]) => ({
        comando: `atrapalhar ${n}`,
        detalhe: `${card.name}, Nível ${card.level}, entra na luta`,
      }));
  return [...bonus, ...monstros];
}

// My fight: someone offered help and I have not answered yet
function pedidoDeAjuda(t: Table, f: FightState): Acao[] {
  if (!f.helper || f.helperPower !== undefined) return [];
  const quem = t.state.players.find((p) => p.id === f.helper)?.name ?? "outro jogador";
  const pede = f.helperOffer && f.helperOffer !== "ajuda" ? `, pede: ${f.helperOffer}` : "";
  return [
    { comando: "accept", detalhe: `${quem} entra na luta${pede}` },
    { comando: "decline", detalhe: `recusa a ajuda de ${quem}` },
  ];
}

function maldicoes(t: Table): Acao[] {
  const outros = t.state.players.filter((p) => p.id !== t.myId);
  if (!outros.length) return [];
  return cartas(t, "curse").map(([n, card]) => ({
    comando: `play ${n} @jogador`,
    detalhe: `maldição: ${card.name}`,
    escolhas: outros.map((p) => ({ comando: `play ${n} @${p.name}`, detalhe: `Nível ${p.level}` })),
  }));
}

// Mirrors the server's escolherHabilidade: my class ability, when it can be used now
function habilidade(t: Table): Acao[] {
  const eu = me(t);
  const f = t.state.fight;
  if (!eu?.classe) return [];
  const proprio = !!f && f.attacker === t.myId;
  const minhaVez = t.state.active === t.myId;
  const umaCarta = (efeito: string): Acao[] =>
    t.hand.length ? [{ comando: "hab <n>", detalhe: `${efeito}; descarta 1 carta`, escolhas: daMao(t, "hab") }] : [];
  const digitar = (efeito: string, uso: string): Acao[] => [{ comando: uso, detalhe: efeito, digitar: "hab " }];
  switch (eu.classe) {
    case "Guerreiro":
      return proprio ? digitar("Fúria: +1 por carta descartada, de 1 a 3", "hab <n...>") : [];
    case "Ladrão":
      if (f) return proprio ? [] : umaCarta(`Golpe pelas costas: -2 para quem luta`);
      return minhaVez ? digitar("Furto: d6 de 4 a 6 pega um item de +3 ou menos", "hab <n> @jogador") : [];
    case "Bardo":
      return f ? umaCarta("Inspirar: +2 para quem luta") : [];
    case "Patrulheiro":
      return minhaVez && t.state.phase === "OPEN_DOOR"
        ? [
            { comando: "hab", detalhe: "Rastrear: espia a carta do topo da Porta" },
            { comando: "hab fundo", detalhe: "manda a carta rastreada para o fundo" },
          ]
        : [];
    case "Mago":
      return proprio && t.hand.length >= 3 ? [{ comando: "hab", detalhe: "Banir: descarta a mão inteira e bane o Monstro" }] : [];
    case "Bruxo":
      return proprio && eu.level >= 2 ? [{ comando: "hab", detalhe: "Pacto: +4 neste combate, custa 1 Nível" }] : [];
    case "Clérigo":
      return proprio && f.monster.tags?.includes("morto-vivo")
        ? digitar("Expulsar mortos-vivos: +3 por carta descartada, de 1 a 3", "hab <n...>")
        : [];
    default:
      return [];
  }
}

// Always there, for everyone: looking and talking
function sempre(t: Table): Acao[] {
  return [
    { comando: "hand", detalhe: "ver a sua mão" },
    ...(t.hand.length
      ? [{ comando: "descricao <n>", detalhe: "explica uma carta da mão", escolhas: daMao(t, "descricao") }]
      : []),
    { comando: "status", detalhe: "Nível, Poder, classe e itens" },
    { comando: "chat <mensagem>", detalhe: "fala com a mesa", digitar: "chat " },
  ];
}

// Everything I can do now, the phase's own moves first: what the action menu lists
export function acoes(t: Table): Acao[] {
  const { phase, fight: f } = t.state;
  if (phase === "LOBBY" || me(t)?.isDead) return sempre(t);

  const lista: Acao[] = [];
  if (t.state.active === t.myId) {
    if (phase === "OPEN_DOOR") lista.push({ comando: "open", detalhe: "abre a Porta" });
    if (phase === "FIGHT" && f) {
      const { mine, monster } = fightPowers(f);
      lista.push(...pedidoDeAjuda(t, f), { comando: "fight", detalhe: `Poder ${mine} contra o Monstro ${monster}` });
      lista.push(...instantes(t), FLEE);
    }
    if (phase === "OPTIONAL_TROUBLE") lista.push(...provocaveis(t), LOOT, END);
    if (phase === "LOOT") lista.push(LOOT, END);
    if (phase === "END_TURN") lista.push(END);
    // The hand limit counts at the end of the turn: from Procurar Encrenca on, as handLimitNote says
    if (t.hand.length > DEFAULT_HAND_LIMIT && phase !== "OPEN_DOOR" && phase !== "FIGHT") {
      lista.push({
        comando: "discard <n>",
        detalhe: `${t.hand.length} cartas, o limite é ${DEFAULT_HAND_LIMIT}`,
        escolhas: daMao(t, "discard"),
      });
    }
  } else if (phase === "FIGHT" && f) {
    lista.push(...atrapalhar(t, f), ...instantes(t));
    if (!f.helper) lista.push(AJUDAR);
    if (!f.passaram.includes(t.myId) && ajudanteAceito(f) !== t.myId) lista.push(PASSO);
  }
  lista.push(...doMeuTurno(t), ...habilidade(t), ...equipaveis(t), ...subirDeNivel(t), ...maldicoes(t), ...sempre(t));
  return lista;
}

// helperPower is only set once the attacker accepts: from then on the helper is on the fighter's side
// and the window no longer waits for them (as the server's janela)
const ajudanteAceito = (f: FightState) => (f.helperPower !== undefined ? f.helper : undefined);

// Someone else is fighting: I can hinder with a bonus card or a monster, help, use an ability, or pass
function bystanderHint(t: Table, f: FightState): string | undefined {
  if (me(t)?.isDead) return undefined;
  const { mine, monster } = fightPowers(f);
  const who = t.state.players.find((p) => p.id === f.attacker)?.name ?? "outro jogador";
  if (ajudanteAceito(f) === t.myId) {
    const bonus = instantes(t).map(textoDaAcao);
    return (
      `Você ajuda ${who}: Poder ${mine} contra o Monstro ${monster}.` +
      `${bonus.length ? ` Ainda pode ${orList(bonus)}.` : ""} ${who} luta quando a janela fechar.`
    );
  }
  const options = [...atrapalhar(t, f), ...instantes(t), AJUDAR, ...habilidade(t), PASSO].map(textoDaAcao);
  return (
    `Combate de ${who}: Poder ${mine} contra o Monstro ${monster}. ` +
    `Você pode ${orList(options)}. ` +
    `Quando todos passarem, ${who} pode lutar; a janela fecha em até ${JANELA_MS / 1000} s.`
  );
}

// One line on what the active player can do in the current phase, with real card numbers
export function nextStepHint(t: Table): string | undefined {
  const f0 = t.state.fight;
  if (t.state.active !== t.myId) return t.state.phase === "FIGHT" && f0 ? bystanderHint(t, f0) : undefined;

  switch (t.state.phase) {
    case "OPEN_DOOR": {
      const extras = [...equipaveis(t), ...subirDeNivel(t), ...doMeuTurno(t)].map(textoDaAcao);
      return `Abrir a Porta: digite open.${extras.length ? ` Também pode: ${extras.join(", ")}.` : ""}`;
    }
    case "FIGHT": {
      const f = t.state.fight;
      if (!f) return `Combate: fight ou ${textoDaAcao(FLEE)}.`;
      const { mine, monster } = fightPowers(f);
      const waiting = t.state.players.some(
        (p) => p.id !== t.myId && p.id !== ajudanteAceito(f) && !p.isDead && !f.passaram.includes(p.id)
      );
      const wait = waiting
        ? ` Aguarde os outros jogadores passarem (a janela fecha em até ${JANELA_MS / 1000} s sem mudança).`
        : "";
      if (mine > monster) return `Combate: seu Poder ${mine} vence o Monstro (${monster}). Digite fight.${wait}`;
      if (mine === monster) return `Combate: empate (${mine} a ${monster}): o d20 decide. Digite fight.${wait}`;
      return (
        `Combate: seu Poder ${mine} perde para o Monstro (${monster}). ` +
        `Opções: ${orList([...instantes(t), FLEE].map(textoDaAcao))}. Quando seu Poder vencer, fight.${wait}`
      );
    }
    case "OPTIONAL_TROUBLE":
      return `Procurar Encrenca: ${orList([...provocaveis(t), LOOT, END].map(textoDaAcao))}.${handLimitNote(t)}`;
    case "LOOT":
      return `Saquear a Sala: ${textoDaAcao(LOOT)} ou ${textoDaAcao(END)}.${handLimitNote(t)}`;
    case "END_TURN":
      return `Encerrar o Turno: digite end.${handLimitNote(t)}`;
    default:
      return undefined;
  }
}
