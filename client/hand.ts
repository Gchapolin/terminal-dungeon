// ============================================================================
// HAND - stable card numbers, and what each card and phase lets the player do
// ============================================================================

import { DEFAULT_HAND_LIMIT, JANELA_MS } from "../shared/types.js";
import { CLASSES, ROTULO_ESPACO, classesCompativeis, podeEquipar } from "../shared/classes.js";
import type { Card, FightState, InstantCard, MonsterCard, StateMessage } from "../shared/types.js";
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

const FLEE = "flee (d20 contra o d20 do Monstro: escapa se tirar mais; se perder, você perde Níveis)";
const LOOT = "loot (pega 1 carta de Porta)";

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

// Someone else is fighting: I can hinder with a bonus card or a monster, help, use an ability, or pass
function bystanderHint(t: Table, f: FightState): string | undefined {
  if (me(t)?.isDead) return undefined;
  const { mine, monster } = fightPowers(f);
  const who = t.state.players.find((p) => p.id === f.attacker)?.name ?? "outro jogador";
  const hinder = t.hand
    .filter((e): e is [number, InstantCard] => e[1].type === "inst" && !!e[1].bonus)
    .map(([n, card]) => `atrapalhar ${n} (+${card.bonus} para o Monstro)`);
  if (!f.monstroExtra) {
    hinder.push(
      ...t.hand
        .filter((e): e is [number, MonsterCard] => e[1].type === "monster")
        .map(([n, card]) => `atrapalhar ${n} (${card.name}, Nível ${card.level}, entra na luta)`)
    );
  }
  return (
    `Combate de ${who}: Poder ${mine} contra o Monstro ${monster}. ` +
    `Você pode ${orList([...hinder, "ajudar [oferta] (entrar na luta)", "hab (habilidade de classe)", "passo (deixar a luta seguir)"])}. ` +
    `Quando todos passarem, ${who} pode lutar; a janela fecha em até ${JANELA_MS / 1000} s.`
  );
}

// One line on what the active player can do in the current phase, with real card numbers
export function nextStepHint(t: Table): string | undefined {
  const f0 = t.state.fight;
  if (t.state.active !== t.myId) return t.state.phase === "FIGHT" && f0 ? bystanderHint(t, f0) : undefined;
  const cards = <T extends Card["type"]>(type: T) =>
    t.hand.filter((e): e is [number, Extract<Card, { type: T }>] => e[1].type === type);

  switch (t.state.phase) {
    case "OPEN_DOOR": {
      const extras = [
        ...cards("item").map(([n, card]) => `equip ${n} (+${card.bonus})`),
        ...(cards("levelup").length ? ["levelup"] : []),
        ...cards("event").map(([n]) => `play ${n} (evento)`),
      ];
      return `Abrir a Porta: digite open.${extras.length ? ` Também pode: ${extras.join(", ")}.` : ""}`;
    }
    case "FIGHT": {
      const f = t.state.fight;
      if (!f) return `Combate: fight ou ${FLEE}.`;
      const { mine, monster } = fightPowers(f);
      const waiting = t.state.players.some((p) => p.id !== t.myId && !p.isDead && !f.passaram.includes(p.id));
      const wait = waiting
        ? ` Aguarde os outros jogadores passarem (a janela fecha em até ${JANELA_MS / 1000} s sem mudança).`
        : "";
      if (mine > monster) return `Combate: seu Poder ${mine} vence o Monstro (${monster}). Digite fight.${wait}`;
      if (mine === monster) return `Combate: empate (${mine} a ${monster}): o d20 decide. Digite fight.${wait}`;
      const options = cards("inst")
        .filter(([, card]) => !instantBlock(card, t))
        .map(([n, card]) => `${instantCommand(card)} ${n} (${instantLabel(card)})`);
      return (
        `Combate: seu Poder ${mine} perde para o Monstro (${monster}). ` +
        `Opções: ${orList([...options, FLEE])}. Quando seu Poder vencer, fight.${wait}`
      );
    }
    case "OPTIONAL_TROUBLE": {
      const power = myPower(t);
      const provoke = cards("monster")
        .filter(([, card]) => card.level <= power)
        .map(([n, card]) => `provoke ${n} (${card.name}, Nível ${card.level}: você vence)`);
      return `Procurar Encrenca: ${orList([...provoke, LOOT, "end"])}.${handLimitNote(t)}`;
    }
    case "LOOT":
      return `Saquear a Sala: ${LOOT} ou end.${handLimitNote(t)}`;
    case "END_TURN":
      return `Encerrar o Turno: digite end.${handLimitNote(t)}`;
    default:
      return undefined;
  }
}
