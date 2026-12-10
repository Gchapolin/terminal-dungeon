// ============================================================================
// GAME ENGINE - Server-authoritative FSM and rules
// ============================================================================

import type {
  GameState,
  GamePhase,
  Player,
  Card,
  MonsterCard,
  ItemCard,
  FightState,
  DoorCard,
  LobbyManifest,
  CardTier,
  CurseCard,
  EventCard,
  LevelUpCard,
  ClassCard,
} from "../shared/types.js";
import {
  DEFAULT_MAX_LEVEL,
  DEFAULT_HAND_LIMIT,
  JANELA_MS,
  CARTAS_AO_VOLTAR,
} from "../shared/types.js";
import { calculatePower, linhaD20, poderDoMonstro } from "../shared/utils.js";
import { valorDaCarta } from "../shared/classes.js";
import { narrar } from "./mestre.js";
import { encaixar, podeEquipar, incompativeisNasMaos } from "../shared/classes.js";
import { drawCardWithTier, drawCards, shuffle } from "../shared/deck-loader.js";
import type { LoadedDeck } from "../shared/deck-loader.js";

export interface GameAction {
  playerId: string;
  kind: string;
  cardId?: string;
  cardIds?: string[];
  target?: string;
  offer?: string;
  value?: number;
}

export interface GameResult {
  success: boolean;
  error?: string;
  events: string[];
  privateEvents?: string[];
  stateChanged: boolean;
}

export class Game {
  state: GameState;
  manifest: LobbyManifest;
  doorsDeck: LoadedDeck;
  treasuresDeck: LoadedDeck;
  eventLog: string[] = [];
  // Injected clock and combat window length; tests control both
  private readonly now: () => number;
  private readonly janelaMs: number;

  constructor(
    playerIds: string[],
    playerNames: Map<string, string>,
    doorsDeck: LoadedDeck,
    treasuresDeck: LoadedDeck,
    manifest?: Partial<LobbyManifest>,
    opts: { now?: () => number; janelaMs?: number } = {}
  ) {
    this.now = opts.now ?? Date.now;
    this.janelaMs = opts.janelaMs ?? JANELA_MS;
    this.doorsDeck = doorsDeck;
    this.treasuresDeck = treasuresDeck;

    // Initialize manifest
    this.manifest = {
      maxLevel: manifest?.maxLevel || DEFAULT_MAX_LEVEL,
      tiersEnabled: manifest?.tiersEnabled ?? true,
      tierWindows: manifest?.tierWindows || {
        "1": [1, 5],
        "2": [6, 10],
        "3": [11, 15],
      },
      tierWeights: manifest?.tierWeights || {
        "1": 0.6,
        "2": 0.3,
        "3": 0.1,
      },
    };

    // Create shuffled decks
    const doors = [...doorsDeck.cards];
    const treasures = [...treasuresDeck.cards];
    shuffle(doors);
    shuffle(treasures);

    // Initialize players
    const players: Record<string, Player> = {};
    for (const id of playerIds) {
      players[id] = {
        id,
        name: playerNames.get(id) || id,
        level: 1,
        hand: [],
        equipped: [],
        isDead: false,
        levelUpsThisTurn: 0,
        usosCombate: [],
        usosTurno: [],
      };
    }

    // Deal initial hands: 4 doors + 4 treasures each
    for (const id of playerIds) {
      const player = players[id];
      for (let i = 0; i < 4; i++) {
        const porta = doors.pop();
        if (porta) player.hand.push(porta);
      }
      player.hand.push(...drawCards(treasures, 4, player.level, treasuresDeck.cardsByTier));
    }

    this.state = {
      rev: 0,
      phase: "OPEN_DOOR",
      activePlayer: playerIds[0],
      players,
      turnOrder: [...playerIds],
      currentTurnIndex: 0,
      doorsDeck: doors,
      treasuresDeck: treasures,
      doorsDiscard: [],
      treasuresDiscard: [],
      maxLevel: this.manifest.maxLevel,
      foughtThisTurn: false,
      rodada: 1,
    };
  }

  /**
   * Process an action and return the result
   */
  processAction(action: GameAction): GameResult {
    const events: string[] = [];
    const player = this.state.players[action.playerId];

    if (!player) {
      return {
        success: false,
        error: "Jogador não encontrado.",
        events: [],
        stateChanged: false,
      };
    }

    if (this.state.phase === "LOBBY") {
      return this.fail("O jogo acabou.");
    }

    // Route to appropriate handler
    switch (action.kind) {
      case "OPEN":
        return this.handleOpen(action, events);
      case "PROVOKE":
        return this.handleProvoke(action, events);
      case "FIGHT":
        return this.handleFight(action, events);
      case "FLEE":
        return this.handleFlee(action, events);
      case "HELP":
        return this.handleHelp(action, events);
      case "ACCEPT":
        return this.handleAccept(action, events);
      case "DECLINE":
        return this.handleDecline(action, events);
      case "ATRAPALHAR":
        return this.handleAtrapalhar(action, events);
      case "PASSO":
        return this.handlePasso(action, events);
      case "MOD":
        return this.handleMod(action, events);
      case "PLAY":
        return this.handlePlay(action, events);
      case "EQUIP":
        return this.handleEquip(action, events);
      case "UNEQUIP":
        return this.handleUnequip(action, events);
      case "LEVELUP":
        return this.handleLevelUp(action, events);
      case "DISCARD":
        return this.handleDiscard(action, events);
      case "LOOT":
        return this.handleLoot(action, events);
      case "END":
        return this.handleEnd(action, events);
      case "HAB":
        return this.handleHab(action, events);
      default:
        return {
          success: false,
          error: "Ação desconhecida.",
          events: [],
          stateChanged: false,
        };
    }
  }

  private handleOpen(action: GameAction, events: string[]): GameResult {
    if (this.state.phase !== "OPEN_DOOR") {
      return {
        success: false,
        error: `Inválido nesta fase. Opções: ${this.getValidCommands().join(" | ")}`,
        events: [],
        stateChanged: false,
      };
    }

    if (action.playerId !== this.state.activePlayer) {
      return {
        success: false,
        error: "Não é a sua vez.",
        events: [],
        stateChanged: false,
      };
    }

    const player = this.state.players[action.playerId];
    const card = this.draw("doors", player.level);

    if (!card) return this.fail("Acabaram as cartas de Porta.");
    this.state.ultimaPorta = { vez: (this.state.ultimaPorta?.vez ?? 0) + 1, carta: card };

    const doorCard = card as DoorCard;

    if (doorCard.type === "class") {
      // Classe na Porta vai para a mão; não há combate
      player.hand.push(doorCard);
      events.push(`@you abriu uma Porta e encontrou a classe ${doorCard.name}. Ela vai para a sua mão.`);
      this.state.phase = "OPTIONAL_TROUBLE";
    } else if (doorCard.type === "monster") {
      const monster = doorCard as MonsterCard;
      events.push(
        `@you abriu uma Porta e encontrou ${monster.name} Nív ${monster.level} (${monster.treasures} tesouro(s)).`
      );
      events.push(narrar("porta_monstro", { jogador: player.name, carta: monster }));
      this.startFight(player, monster, events);
    } else {
      // curse or event: resolve immediately
      events.push(`@you abriu uma Porta: ${doorCard.name} - ${doorCard.effect}`);
      events.push(narrar(doorCard.type === "curse" ? "porta_maldicao" : "porta_evento", { jogador: player.name, carta: doorCard }));
      this.state.doorsDiscard.push(doorCard);
      this.state.phase = "OPTIONAL_TROUBLE";
      this.applyDoorEffect(player, doorCard, events);
    }

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private handleProvoke(action: GameAction, events: string[]): GameResult {
    if (action.playerId !== this.state.activePlayer) {
      return {
        success: false,
        error: "Não é a sua vez.",
        events: [],
        stateChanged: false,
      };
    }

    if (this.state.foughtThisTurn) {
      return {
        success: false,
        error: "Você já combateu neste turno.",
        events: [],
        stateChanged: false,
      };
    }

    if (this.state.phase !== "OPTIONAL_TROUBLE") {
      return this.fail(
        "Só é possível procurar encrenca na fase Procurar Encrenca, depois de abrir uma porta sem monstro."
      );
    }

    const player = this.state.players[action.playerId];
    const card = player.hand.find((c) => c.id === action.cardId);

    if (!card) {
      return {
        success: false,
        error: `A carta ${action.cardId} não está na sua mão.`,
        events: [],
        stateChanged: false,
      };
    }

    if (card.type !== "monster") {
      return {
        success: false,
        error: "Só é possível procurar encrenca com uma carta de Monstro.",
        events: [],
        stateChanged: false,
      };
    }

    const monster = card as MonsterCard;
    player.hand = player.hand.filter((c) => c.id !== action.cardId);

    events.push(
      `@you procurou encrenca com ${monster.name} Nív ${monster.level}!`
    );
    this.startFight(player, monster, events, true);
    const fight = this.state.fight!;
    // With the window open, startFight already narrated it; a winning fight resolves on the last PASSO
    if (!this.janela(fight).aberta) {
      const { jogador, monstro } = this.placar(fight);
      const wins = jogador > monstro;
      events.push(
        narrar(wins ? "provocar_vence" : "provocar_arriscado", {
          jogador: player.name,
          carta: monster,
          poder: jogador,
          nivelMonstro: monstro,
        })
      );
      if (wins) {
        this.winFight(events);
      }
    }
    this.state.rev++;

    return { success: true, events, stateChanged: true };
  }

  private handleFight(action: GameAction, events: string[]): GameResult {
    if (this.state.phase !== "FIGHT") {
      return {
        success: false,
        error: "Nenhum combate em andamento.",
        events: [],
        stateChanged: false,
      };
    }

    if (!this.state.fight) {
      return {
        success: false,
        error: "Não há estado de combate.",
        events: [],
        stateChanged: false,
      };
    }

    const fight = this.state.fight;
    const player = this.state.players[fight.attacker];

    if (action.playerId !== fight.attacker) {
      return this.fail("Só o atacante pode resolver o combate.");
    }

    const { aberta, restanteMs } = this.janela(fight);
    if (aberta) {
      return this.fail(`Aguarde: a janela fecha em ${Math.ceil(restanteMs / 1000)} s ou quando todos passarem.`);
    }
    const perdido = "Combate perdido. Use 'flee' para tentar fugir.";
    // Already lost with no change since: fighting again must not re-roll the d20
    if (fight.perdeu) {
      return this.fail(perdido);
    }

    const { jogador, monstro } = this.placar(fight);
    let vence = jogador > monstro;
    if (jogador === monstro) {
      const { dado, dadoMonstro } = this.disputaD20("Empate", fight, player, events);
      events.push(narrar("empate_d20", { jogador: player.name, carta: this.ladoDoMonstro(fight), dado, dadoMonstro }));
      vence = dado > dadoMonstro;
    }

    this.state.rev++;
    if (vence) {
      this.winFight(events);
      return { success: true, events, stateChanged: true };
    }
    fight.perdeu = true;
    events.push(`@${player.name} perdeu o combate contra ${this.ladoDoMonstro(fight).name}!`);
    events.push(narrar("derrota", { jogador: player.name, carta: this.ladoDoMonstro(fight) }));
    return { success: false, error: perdido, events, stateChanged: true };
  }

  private handleFlee(action: GameAction, events: string[]): GameResult {
    if (this.state.phase !== "FIGHT") {
      return {
        success: false,
        error: "Nenhum combate em andamento.",
        events: [],
        stateChanged: false,
      };
    }

    if (!this.state.fight) {
      return {
        success: false,
        error: "Não há estado de combate.",
        events: [],
        stateChanged: false,
      };
    }

    if (action.playerId !== this.state.fight.attacker) {
      return this.fail("Só o atacante pode fugir.");
    }

    // The attacker and an accepted helper each face the monster's d20 and pay by their own level
    const fight = this.state.fight;
    const fugitivos = [fight.attacker];
    if (fight.helper && fight.helperPower !== undefined) fugitivos.push(fight.helper);
    const { jogador, monstro } = this.placar(fight);
    const diferenca = Math.max(1, monstro - jogador);

    for (const id of fugitivos) {
      const p = this.state.players[id];
      const { dado, dadoMonstro } = this.disputaD20("Fuga", fight, p, events);
      if (dado > dadoMonstro) {
        events.push(`@${p.name} fugiu!`);
        events.push(narrar("fuga_ok", { jogador: p.name }));
      } else if (diferenca > p.level) {
        events.push(`A fuga de @${p.name} falhou!`);
        this.morrer(p, events);
      } else {
        events.push(`A fuga de @${p.name} falhou!`);
        if (p.level === 1) {
          events.push(`@${p.name} já está no Nível 1: não tem nível para perder e sai sem Tesouro.`);
        } else {
          const antes = p.level;
          this.changeLevel(p, -diferenca, events);
          events.push(
            narrar("derrota_niveis", { jogador: p.name, carta: this.ladoDoMonstro(fight), niveis: antes - p.level })
          );
        }
      }
    }
    this.leaveFight();

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private handleHelp(action: GameAction, events: string[]): GameResult {
    if (this.state.phase !== "FIGHT") {
      return {
        success: false,
        error: "Nenhum combate em andamento.",
        events: [],
        stateChanged: false,
      };
    }

    if (!this.state.fight) {
      return {
        success: false,
        error: "Não há estado de combate.",
        events: [],
        stateChanged: false,
      };
    }

    if (action.playerId === this.state.fight.attacker) {
      return {
        success: false,
        error: "Você não pode ajudar a si mesmo.",
        events: [],
        stateChanged: false,
      };
    }

    if (this.state.fight.helper) {
      return {
        success: false,
        error: "Alguém já está ajudando.",
        events: [],
        stateChanged: false,
      };
    }

    const helper = this.state.players[action.playerId];
    // Power only counts after 'accept'
    this.state.fight.helper = action.playerId;
    this.state.fight.helperOffer = action.offer || "ajuda";

    events.push(
      `@${helper.name} se oferece para ajudar. Proposta: ${this.state.fight.helperOffer}`
    );
    events.push(
      `@${this.state.players[this.state.fight.attacker].name} deve usar 'accept' ou 'decline'.`
    );

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private handleAccept(action: GameAction, events: string[]): GameResult {
    if (!this.state.fight || !this.state.fight.helper) {
      return {
        success: false,
        error: "Não há oferta de ajuda para aceitar.",
        events: [],
        stateChanged: false,
      };
    }

    if (action.playerId !== this.state.fight.attacker) {
      return {
        success: false,
        error: "Só o atacante pode aceitar ajuda.",
        events: [],
        stateChanged: false,
      };
    }

    const helper = this.state.players[this.state.fight.helper];
    this.state.fight.helperPower = calculatePower(helper);
    events.push(`@you aceitou a ajuda de @${helper.name}!`);
    events.push(
      narrar("ajudou", { jogador: helper.name, alvo: this.state.players[this.state.fight.attacker].name })
    );
    this.mudou(this.state.fight, events);

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private handleDecline(action: GameAction, events: string[]): GameResult {
    if (!this.state.fight || !this.state.fight.helper) {
      return {
        success: false,
        error: "Não há oferta de ajuda para recusar.",
        events: [],
        stateChanged: false,
      };
    }

    if (action.playerId !== this.state.fight.attacker) {
      return {
        success: false,
        error: "Só o atacante pode recusar ajuda.",
        events: [],
        stateChanged: false,
      };
    }

    const helper = this.state.players[this.state.fight.helper];
    events.push(`@you recusou a ajuda de @${helper.name}.`);

    this.state.fight.helper = undefined;
    this.state.fight.helperOffer = undefined;
    this.state.fight.helperPower = undefined;

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  // Another player plays a bonus instant for the monster; it does not count toward the 1-modifier limit.
  private handleAtrapalhar(action: GameAction, events: string[]): GameResult {
    const fight = this.state.fight;
    if (this.state.phase !== "FIGHT" || !fight) {
      return this.fail("Nenhum combate em andamento.");
    }
    if (action.playerId === fight.attacker) {
      return this.fail("Você não pode atrapalhar o próprio combate.");
    }
    const player = this.state.players[action.playerId];
    const card = player.hand.find((c) => c.id === action.cardId);
    if (!card) {
      return this.fail(`A carta ${action.cardId} não está na sua mão.`);
    }
    const atacante = this.state.players[fight.attacker];
    if (card.type === "monster") {
      if (fight.monstroExtra) return this.fail("Esta luta já tem um monstro extra (máximo 1 por luta).");
      fight.monstroExtra = card;
      (fight.jogadas ??= []).push({ card, quem: player.name });
      events.push(`@you colocou ${card.name} (Nível ${card.level}) na luta de @${atacante.name}.`);
      events.push(narrar("monstro_extra", { jogador: player.name, alvo: atacante.name, carta: card }));
    } else if (card.type === "inst" && card.bonus) {
      this.state.treasuresDiscard.push(card);
      fight.monsterBonus += card.bonus;
      (fight.jogadas ??= []).push({ card, quem: player.name });
      events.push(`@you atrapalhou @${atacante.name} com ${card.name}: +${card.bonus} para ${fight.monster.name}.`);
      events.push(narrar("atrapalhou", { jogador: player.name, alvo: atacante.name, poder: card.bonus }));
    } else {
      return this.fail("Para atrapalhar, use uma instantânea de bônus ou um monstro da mão: atrapalhar <n>.");
    }

    player.hand = player.hand.filter((c) => c.id !== card.id);
    this.mudou(fight, events);

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  // A provoked fight the attacker is winning resolves as soon as the window closes.
  private handlePasso(action: GameAction, events: string[]): GameResult {
    const fight = this.state.fight;
    if (this.state.phase !== "FIGHT" || !fight) {
      return this.fail("Nenhum combate em andamento.");
    }
    if (action.playerId === fight.attacker) {
      return this.fail("Quem luta não passa: use fight quando a janela fechar.");
    }
    if (!fight.passaram.includes(action.playerId)) fight.passaram.push(action.playerId);
    events.push("@you passou.");

    const { jogador, monstro } = this.placar(fight);
    if (fight.provocado && !this.janela(fight).aberta && jogador > monstro) {
      this.winFight(events);
    }

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  // A modifier is a card played on the monster; the value always comes from the card.
  private handleMod(action: GameAction, events: string[]): GameResult {
    const card = this.state.players[action.playerId].hand.find((c) => c.id === action.cardId);
    if (!card || card.type !== "inst" || !card.monster) {
      return this.fail("Modificadores precisam de uma carta que altere o Monstro: mod <carta>.");
    }
    return this.handlePlay(action, events);
  }

  private handlePlay(action: GameAction, events: string[]): GameResult {
    const player = this.state.players[action.playerId];
    const card = player.hand.find((c) => c.id === action.cardId);

    if (!card) {
      return this.fail(`A carta ${action.cardId} não está na sua mão.`);
    }
    switch (card.type) {
      case "item":
        return this.fail("Itens se equipam: use equip <n>.");
      case "levelup":
        return this.fail("Cartas de subir de nível se usam com levelup.");
      case "monster":
        return this.fail("Monstros na mão servem para procurar encrenca: provoke <n>.");
      case "event":
        return this.playEvent(action, player, card, events);
      case "curse":
        return this.playCurse(action, player, card, events);
      case "class":
        return this.playClass(action, player, card, events);
    }
    const fight = this.state.fight;
    if (this.state.phase !== "FIGHT" || !fight) {
      return this.fail("Cartas instantâneas só podem ser jogadas durante um combate.");
    }
    if (!card.bonus && !card.monster && !card.escape && !card.winUpTo) {
      return this.fail(`${card.name} não tem efeito em combate.`);
    }
    if ((card.escape || card.winUpTo) && action.playerId !== fight.attacker) {
      return this.fail("Só o atacante pode jogar esta carta.");
    }
    if (card.winUpTo && fight.monster.level > card.winUpTo) {
      return this.fail(`${card.name} só funciona contra Monstros de Nível ${card.winUpTo} ou menor.`);
    }
    if (card.monster && fight.modifierCount >= 1) {
      return this.fail("Limite de modificadores atingido (máx. 1 por Monstro).");
    }

    player.hand = player.hand.filter((c) => c.id !== card.id);
    this.state.treasuresDiscard.push(card);
    events.push(`@you jogou ${card.name}: ${card.effect}`);
    (fight.jogadas ??= []).push({ card, quem: player.name });

    if (card.bonus) {
      fight.playerPower += card.bonus; // always the fighting side
    }
    if (card.monster) {
      fight.modifiers += card.monster;
      fight.modifierCount++;
    }
    if (card.escape) {
      events.push("Escapou do combate!");
      this.leaveFight();
    } else if (card.winUpTo) {
      this.winFight(events);
    } else {
      this.mudou(fight, events);
    }

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private playEvent(action: GameAction, player: Player, card: EventCard, events: string[]): GameResult {
    if (action.playerId !== this.state.activePlayer) {
      return this.fail("Eventos só podem ser jogados no seu turno.");
    }
    if (this.state.phase === "FIGHT") {
      return this.fail("Eventos não podem ser jogados durante um combate.");
    }
    player.hand = player.hand.filter((c) => c.id !== card.id);
    this.state.doorsDiscard.push(card);
    events.push(`@you jogou ${card.name}: ${card.effect}`);
    events.push(narrar("evento_da_mao", { jogador: player.name, carta: card }));
    this.applyDoorEffect(player, card, events);
    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private playClass(action: GameAction, player: Player, card: ClassCard, events: string[]): GameResult {
    if (action.playerId !== this.state.activePlayer) {
      return this.fail("Classes só podem ser jogadas no seu turno.");
    }
    if (this.state.phase === "FIGHT") {
      return this.fail("Classes não podem ser jogadas durante um combate.");
    }
    player.hand = player.hand.filter((c) => c.id !== card.id);
    this.jogarClasse(player, card, events);
    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  // Taking or switching a class sends the weapons and shields it cannot use back to the hand
  private jogarClasse(player: Player, carta: ClassCard, events: string[]): void {
    const antiga = player.classe;
    player.classe = carta;
    if (antiga) {
      this.state.doorsDiscard.push(antiga);
      events.push(`@you trocou de ${antiga.name} para ${carta.name}.`);
      events.push(narrar("classe_trocada", { jogador: player.name, classe: carta.name, classeAntiga: antiga.name }));
    } else {
      events.push(`@you virou ${carta.name}.`);
      events.push(narrar("classe_jogada", { jogador: player.name, classe: carta.name }));
    }
    const fora = incompativeisNasMaos(player.equipped, carta.name);
    if (fora.length) {
      player.equipped = player.equipped.filter((i) => !fora.includes(i));
      player.hand.push(...fora);
      events.push(`Voltaram para a mão: ${fora.map((i) => i.name).join(", ")}.`);
      events.push(narrar("itens_fora_da_classe", { jogador: player.name, classe: carta.name, quantidade: fora.length }));
    }
  }

  private perderClasse(player: Player, events: string[]): void {
    const antiga = player.classe;
    if (!antiga) return;
    player.classe = undefined;
    this.state.doorsDiscard.push(antiga);
    events.push(`@${player.name} perdeu a classe ${antiga.name}.`);
    events.push(narrar("classe_perdida", { jogador: player.name, classe: antiga.name }));
  }

  // Any player may curse anyone (themselves included) at any time.
  private playCurse(action: GameAction, player: Player, card: CurseCard, events: string[]): GameResult {
    const name = action.target?.replace(/^@/, "").toLowerCase();
    const target = Object.values(this.state.players).find((p) => p.name.toLowerCase() === name);
    if (!target) {
      return this.fail("Diga em quem lançar a maldição: play <n> @jogador.");
    }
    player.hand = player.hand.filter((c) => c.id !== card.id);
    this.state.doorsDiscard.push(card);
    events.push(`@you lançou ${card.name} em @${target.name}: ${card.effect}`);
    events.push(narrar("maldicao_lancada", { jogador: player.name, alvo: target.name, carta: card }));
    this.applyDoorEffect(target, this.praga(player, target, card, events), events);
    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private handleEquip(action: GameAction, events: string[]): GameResult {
    const player = this.state.players[action.playerId];
    const card = player.hand.find((c) => c.id === action.cardId);

    if (!card) {
      return {
        success: false,
        error: `A carta ${action.cardId} não está na sua mão.`,
        events: [],
        stateChanged: false,
      };
    }

    if (card.type !== "item") {
      return {
        success: false,
        error: "Só é possível equipar cartas de Item.",
        events: [],
        stateChanged: false,
      };
    }

    const item = card as ItemCard;
    if (!podeEquipar(item, player.classe?.name)) {
      return this.fail(`${item.name} não pode ser equipado por ${player.classe?.name}.`);
    }
    player.hand = player.hand.filter((c) => c.id !== action.cardId);
    const { equipados, devolvidos } = encaixar(player.equipped, item);
    player.equipped = equipados;
    player.hand.push(...devolvidos);

    events.push(`@you equipou ${item.name} (+${item.bonus}).`);
    if (devolvidos.length) events.push(`Voltaram para a mão: ${devolvidos.map((i) => i.name).join(", ")}.`);

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private handleUnequip(action: GameAction, events: string[]): GameResult {
    const player = this.state.players[action.playerId];
    const item = player.equipped.find((c) => c.id === action.cardId);

    if (!item) {
      return {
        success: false,
        error: `O item ${action.cardId} não está equipado.`,
        events: [],
        stateChanged: false,
      };
    }

    player.equipped = player.equipped.filter((c) => c.id !== action.cardId);
    player.hand.push(item);

    events.push(`@you desequipou ${item.name}.`);

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private handleLevelUp(action: GameAction, events: string[]): GameResult {
    const player = this.state.players[action.playerId];

    if (player.levelUpsThisTurn >= 1) {
      return {
        success: false,
        error: "Você já usou 1 carta de subir de nível neste turno.",
        events: [],
        stateChanged: false,
      };
    }

    const card = player.hand.find((c) => c.type === "levelup") as LevelUpCard | undefined;

    if (!card) {
      return {
        success: false,
        error: "Nenhuma carta de subir de nível na mão.",
        events: [],
        stateChanged: false,
      };
    }

    player.hand = player.hand.filter((c) => c.id !== card.id);
    player.levelUpsThisTurn++;
    this.state.treasuresDiscard.push(card);

    events.push(`@you usou ${card.name}.`);
    events.push(narrar("subir_nivel", { jogador: player.name }));
    this.changeLevel(player, card.levels ?? 1, events);
    this.state.rev++;

    return { success: true, events, stateChanged: true };
  }

  private handleDiscard(action: GameAction, events: string[]): GameResult {
    const player = this.state.players[action.playerId];
    const ids = action.cardIds?.length ? action.cardIds : [action.cardId];
    const cards: Card[] = [];
    for (const id of ids) {
      const card = player.hand.find((c) => c.id === id);
      if (!card || cards.includes(card)) {
        return this.fail(`A carta ${id} não está na sua mão ou foi repetida.`);
      }
      cards.push(card);
    }

    player.hand = player.hand.filter((c) => !cards.includes(c));
    cards.forEach((c) => this.discard(c));

    events.push(`@you descartou ${cards.map((c) => c.name).join(", ")}.`);

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private handleLoot(action: GameAction, events: string[]): GameResult {
    if (this.state.phase !== "OPTIONAL_TROUBLE" && this.state.phase !== "LOOT") {
      return {
        success: false,
        error: "Não é possível saquear nesta fase.",
        events: [],
        stateChanged: false,
      };
    }

    if (action.playerId !== this.state.activePlayer) {
      return {
        success: false,
        error: "Não é a sua vez.",
        events: [],
        stateChanged: false,
      };
    }

    if (this.state.foughtThisTurn) {
      return {
        success: false,
        error: "Você já combateu neste turno; não é possível saquear.",
        events: [],
        stateChanged: false,
      };
    }

    const player = this.state.players[action.playerId];
    const card = this.draw("doors", player.level);

    if (card) {
      player.hand.push(card);
      events.push(`@you saqueou a sala e comprou uma carta de Porta virada para baixo.`);
      events.push(narrar("saque", { jogador: player.name }));
    } else {
      events.push(`@you tentou saquear, mas o baralho está vazio!`);
    }

    this.state.phase = "END_TURN";
    this.state.rev++;

    return { success: true, events, stateChanged: true };
  }

  private handleEnd(action: GameAction, events: string[]): GameResult {
    if (action.playerId !== this.state.activePlayer) {
      return {
        success: false,
        error: "Não é a sua vez.",
        events: [],
        stateChanged: false,
      };
    }

    // The door must be opened and any fight resolved first
    if (!["OPTIONAL_TROUBLE", "LOOT", "END_TURN"].includes(this.state.phase)) {
      return this.fail(`Inválido nesta fase. Opções: ${this.getValidCommands().join(" | ")}`);
    }

    const player = this.state.players[action.playerId];

    // Enforce hand limit
    const excess = player.hand.length - DEFAULT_HAND_LIMIT;
    if (excess > 0 && !player.avisoLimite) {
      player.avisoLimite = true;
      events.push(narrar("descarte_escolha", { jogador: player.name, quantidade: excess }));
      this.state.rev++;
      return {
        success: false,
        error: `Você tem ${player.hand.length} cartas (limite ${DEFAULT_HAND_LIMIT}). Escolha ${excess} para descartar com discard <n>, ou digite end de novo para o sistema descartar as mais fracas.`,
        events,
        stateChanged: true,
      };
    }
    if (excess > 0) {
      const total = player.hand.length;
      const classe = player.classe?.name;
      // Stable sort: ties keep hand order
      player.hand.sort((a, b) => valorDaCarta(a, classe) - valorDaCarta(b, classe));
      const extra = player.hand.splice(0, excess);
      const lowest = this.findLowestLevelPlayer(action.playerId);
      // Donate only to someone strictly lower; the lowest player discards instead
      if (lowest && lowest.level < player.level) {
        lowest.hand.push(...extra);
        events.push(
          `@you tem ${total} cartas (limite ${DEFAULT_HAND_LIMIT}) e doou ${excess} carta(s) para @${lowest.name}, o jogador de menor nível.`
        );
        events.push(narrar("doacao", { jogador: player.name, alvo: lowest.name, quantidade: excess }));
      } else {
        extra.forEach((c) => this.discard(c));
        events.push(
          `@you tem ${total} cartas (limite ${DEFAULT_HAND_LIMIT}) e, por ter o menor nível, descartou ${excess} carta(s).`
        );
        events.push(narrar("descarte_excesso", { jogador: player.name, quantidade: excess }));
      }
    }

    // Reset turn state
    player.levelUpsThisTurn = 0;
    player.avisoLimite = false;
    this.zerarUsosDeTurno(player);

    // Next player
    this.state.currentTurnIndex =
      (this.state.currentTurnIndex + 1) % this.state.turnOrder.length;
    if (this.state.currentTurnIndex === 0) this.state.rodada = (this.state.rodada ?? 1) + 1;
    this.state.activePlayer = this.state.turnOrder[this.state.currentTurnIndex];
    this.state.phase = "OPEN_DOOR";
    this.state.foughtThisTurn = false;

    const next = this.state.players[this.state.activePlayer];
    events.push(`Fim do turno. Vez de @${next.name}!`);
    events.push(narrar("fim_turno", { jogador: player.name, proximo: next.name }));

    if (next.isDead) {
      const treasures = this.drawMany("treasures", CARTAS_AO_VOLTAR, next.level);
      next.hand.push(...treasures);
      next.isDead = false;
      events.push(`@${next.name} está de volta e comprou ${treasures.length} carta(s) de Tesouro.`);
      events.push(narrar("renascer", { jogador: next.name, quantidade: treasures.length }));
    }

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private fail(error: string): GameResult {
    return { success: false, error, events: [], stateChanged: false };
  }

  // Move o descarte embaralhado para a pilha quando ela esta vazia.
  private reabastecer(kind: "doors" | "treasures"): void {
    const doors = kind === "doors";
    const deck = doors ? this.state.doorsDeck : this.state.treasuresDeck;
    const discard = doors ? this.state.doorsDiscard : this.state.treasuresDiscard;
    if (deck.length === 0 && discard.length > 0) {
      deck.push(...discard.splice(0));
      shuffle(deck);
    }
  }

  // Carta do topo da pilha de Porta (fim do array), sem tirar.
  private topoDaPorta(): Card | null {
    this.reabastecer("doors");
    return this.state.doorsDeck[this.state.doorsDeck.length - 1] ?? null;
  }

  // Porta: topo da pilha (pop). Tesouro: por tier.
  private draw(kind: "doors" | "treasures", level: number): Card | null {
    this.reabastecer(kind);
    if (kind === "doors") return this.state.doorsDeck.pop() ?? null;
    return drawCardWithTier(this.state.treasuresDeck, level, this.treasuresDeck.cardsByTier);
  }

  private drawMany(kind: "doors" | "treasures", count: number, level: number): Card[] {
    const cards: Card[] = [];
    for (let i = 0; i < count; i++) {
      const card = this.draw(kind, level);
      if (card) cards.push(card);
    }
    return cards;
  }

  private discard(card: Card): void {
    if (card.type === "monster" || card.type === "curse" || card.type === "event" || card.type === "class") {
      this.state.doorsDiscard.push(card);
    } else {
      this.state.treasuresDiscard.push(card);
    }
  }

  // Keeps the level within [1, maxLevel]; reaching maxLevel wins the game at once.
  private changeLevel(player: Player, delta: number, events: string[]): void {
    const before = player.level;
    player.level = Math.min(this.state.maxLevel, Math.max(1, before + delta));
    events.push(`@${player.name} agora está no Nível ${player.level} (${player.level >= before ? "+" : ""}${player.level - before}).`);

    if (player.level >= this.state.maxLevel) {
      events.push(`@${player.name} chegou ao Nível ${this.state.maxLevel} e VENCEU O JOGO!`);
      events.push(narrar("vitoria_jogo", { jogador: player.name }));
      this.state.phase = "LOBBY";
      this.state.fight = undefined;
    }
  }

  private startFight(player: Player, monster: MonsterCard, events: string[], provocado = false): void {
    const penalty = (player.maldicoes ?? []).reduce((soma, m) => soma + m.combate, 0);
    if (penalty) events.push(`@${player.name} combate com ${penalty} de poder por causa de uma maldição.`);
    player.maldicoes = undefined;
    const fight: FightState = {
      monster,
      attacker: player.id,
      modifiers: 0,
      modifierCount: 0,
      playerPower: calculatePower(player) + penalty,
      monsterPower: monster.level,
      monsterBonus: 0,
      ultimaMudanca: this.now(),
      passaram: [],
      provocado,
    };
    this.zerarUsosDeCombate();
    this.passivasNoInicio(player, fight, events);
    this.state.fight = fight;
    this.state.phase = "FIGHT";
    this.state.foughtThisTurn = true;

    if (this.janela(fight).aberta) {
      const { jogador, monstro } = this.placar(fight);
      events.push(
        narrar("janela", {
          jogador: player.name,
          carta: monster,
          poder: jogador,
          nivelMonstro: monstro,
          segundos: this.janelaMs / 1000,
        })
      );
      this.avisoPlacar(fight, events);
    }
  }

  private monstrosDaLuta(f: FightState): MonsterCard[] {
    return f.monstroExtra ? [f.monster, f.monstroExtra] : [f.monster];
  }

  // The monster side as messages name it: "Rato Gigante e Esqueleto Guerreiro" once a second monster joins
  private ladoDoMonstro(f: FightState): { id: string; name: string } {
    return { id: f.monster.id, name: this.monstrosDaLuta(f).map((m) => m.name).join(" e ") };
  }

  private leaveFight(): void {
    this.state.doorsDiscard.push(...this.monstrosDaLuta(this.state.fight!));
    this.state.fight = undefined;
    this.state.phase = "END_TURN";
  }

  private winFight(events: string[]): void {
    const fight = this.state.fight!;
    const player = this.state.players[fight.attacker];
    const monstros = this.monstrosDaLuta(fight);
    const lado = this.ladoDoMonstro(fight);
    events.push(`Vitória! @${player.name} derrotou ${lado.name}. ${monstros.map((m) => m.reward).join(" e ")}`);

    if (fight.helper && fight.helperPower !== undefined) {
      events.push(`@${this.state.players[fight.helper].name} recebe a recompensa combinada: ${fight.helperOffer}`);
    }

    this.leaveFight();
    const treasures = this.drawMany("treasures", monstros.reduce((s, m) => s + m.treasures, 0), player.level);
    player.hand.push(...treasures);
    events.push(`@${player.name} comprou ${treasures.length} tesouro(s).`);
    // reward is display text like "+2 Níveis"; no number means 1 level
    const levels = monstros.reduce((s, m) => s + Number(/\d+/.exec(m.reward)?.[0] ?? 1), 0);
    this.changeLevel(player, levels, events);
    if (this.state.phase !== "LOBBY") {
      events.push(narrar("vitoria", { jogador: player.name, carta: lado, niveis: levels }));
    }
  }

  // helperPower is only set once the attacker accepts the help
  private placar(f: FightState): { jogador: number; monstro: number } {
    return {
      jogador: f.playerPower + (f.helperPower ?? 0),
      monstro: poderDoMonstro(f),
    };
  }

  // Open while some other living player has not passed since the last change and the deadline has not run out.
  // The accepted helper fights on the attacker's side, so the window does not wait for them either.
  // No timer: the deadline is checked whenever someone acts.
  private janela(f: FightState): { aberta: boolean; restanteMs: number } {
    const restanteMs = Math.max(0, f.ultimaMudanca + this.janelaMs - this.now());
    const ajudante = f.helperPower !== undefined ? f.helper : undefined;
    const esperando = this.state.turnOrder.some(
      (id) => id !== f.attacker && id !== ajudante && !this.state.players[id].isDead && !f.passaram.includes(id)
    );
    return { aberta: esperando && restanteMs > 0, restanteMs };
  }

  // "Ana e Bia 9 contra Lich 12.": the helper only counts once accepted, like in placar
  private avisoPlacar(f: FightState, events: string[]): void {
    const { jogador, monstro } = this.placar(f);
    const lado = [f.attacker, ...(f.helper && f.helperPower !== undefined ? [f.helper] : [])]
      .map((id) => this.state.players[id].name)
      .join(" e ");
    const monstros = this.ladoDoMonstro(f).name;
    const empate = jogador === monstro ? " Empate: se ficar assim, vai para o d20." : "";
    events.push(`${lado} ${jogador} contra ${monstros} ${monstro}.${empate}`);
  }

  // d20 against d20, the monster rolling first; a tied roll is rolled again
  private disputaD20(rotulo: string, f: FightState, p: Player, events: string[]): { dado: number; dadoMonstro: number } {
    const d20 = () => Math.floor(Math.random() * 20) + 1;
    const monstros = this.monstrosDaLuta(f).map((m) => m.name);
    let dadoMonstro: number;
    let dado: number;
    do {
      dadoMonstro = d20();
      dado = d20();
      events.push(linhaD20(rotulo, monstros, dadoMonstro, p.name, dado));
    } while (dadoMonstro === dado);
    return { dado, dadoMonstro };
  }

  // Any change to the fight restarts the window and clears the passes (and a lost result)
  private mudou(f: FightState, events: string[]): void {
    f.ultimaMudanca = this.now();
    f.passaram = [];
    f.perdeu = undefined;
    this.avisoPlacar(f, events);
  }

  private applyDoorEffect(player: Player, card: CurseCard | EventCard, events: string[]): void {
    if (card.type === "curse" && card.loseClass) this.perderClasse(player, events);
    const hadItems = player.equipped.length > 0;

    if (card.lose === "all" && hadItems) {
      this.state.treasuresDiscard.push(...player.equipped);
      player.equipped = [];
      events.push(`@${player.name} perdeu todos os itens equipados.`);
    } else if (card.lose === "best" && hadItems) {
      const best = player.equipped.reduce((a, b) => (b.bonus > a.bonus ? b : a));
      player.equipped = player.equipped.filter((i) => i !== best);
      this.state.treasuresDiscard.push(best);
      events.push(`@${player.name} perdeu ${best.name}.`);
    }

    // With 'lose', levels are the alternative when there was no item to lose
    if (card.levels && !(card.lose && hadItems)) {
      this.changeLevel(player, card.levels, events);
    }

    if (card.treasures) {
      const drawn = this.drawMany("treasures", card.treasures, player.level);
      player.hand.push(...drawn);
      events.push(`@${player.name} comprou ${drawn.length} carta(s) de Tesouro.`);
    }

    if (card.combat) {
      player.maldicoes = [...(player.maldicoes ?? []), { nome: card.name, combate: card.combat }];
      events.push(`@${player.name} terá ${card.combat} de poder no próximo combate.`);
    }
  }

  // Death resets the character: Level 1, and equipped items, hand and class go to the discard piles
  private morrer(p: Player, events: string[]): void {
    const mantidos = this.itensMantidosNaMorte(p);
    this.state.treasuresDiscard.push(...p.equipped.filter((i) => !mantidos.includes(i)));
    p.equipped = mantidos;
    p.hand.forEach((c) => this.discard(c));
    p.hand = [];
    if (p.classe) this.state.doorsDiscard.push(p.classe);
    p.classe = undefined;
    p.level = 1;
    p.isDead = true;
    const itens = mantidos.length ? `com ${mantidos.length} item(ns) equipado(s)` : "sem itens";
    events.push(
      `@${p.name} morreu! Volta ao Nível 1 ${itens}, sem cartas na mão e sem classe. Na próxima vez, recebe ${CARTAS_AO_VOLTAR} cartas de Tesouro.`
    );
    if (mantidos.length) events.push(narrar("habilidade", { jogador: p.name, classe: "Cavaleiro" }));
    events.push(narrar("morte", { jogador: p.name, carta: this.state.fight?.monster }));
  }

  // Lowest-level player other than the giver; ties go to the first one after the giver in turn order.
  private findLowestLevelPlayer(giverId: string): Player | null {
    const order = this.state.turnOrder;
    const start = order.indexOf(giverId);
    let lowest: Player | null = null;

    for (let i = 1; i < order.length; i++) {
      const p = this.state.players[order[(start + i) % order.length]];
      if (!lowest || p.level < lowest.level) lowest = p;
    }

    return lowest;
  }

  private getValidCommands(): string[] {
    const player = this.state.players[this.state.activePlayer];
    const commands: string[] = [];

    switch (this.state.phase) {
      case "OPEN_DOOR":
        commands.push("open");
        break;
      case "FIGHT":
        commands.push("fight", "flee", "play", "help", "accept", "decline", "mod", "atrapalhar", "passo");
        break;
      case "OPTIONAL_TROUBLE":
        commands.push("provoke", "loot", "end");
        break;
      case "LOOT":
        commands.push("loot", "end");
        break;
      case "END_TURN":
        commands.push("end", "discard");
        break;
    }

    return commands;
  }

  // === HABILIDADES ===

  // hab [n...] [alvo]: the class picks the ability. Nothing is discarded unless the whole use is valid.
  private handleHab(action: GameAction, events: string[]): GameResult {
    const player = this.state.players[action.playerId];
    const classe = player.classe?.name;
    if (!classe) return this.fail("Você não tem classe: jogue uma carta de classe com play <n>.");

    const ids = action.cardIds ?? [];
    if (new Set(ids).size !== ids.length) return this.fail("Cada carta só pode ser descartada uma vez.");
    const fora = ids.find((id) => !player.hand.some((c) => c.id === id));
    if (fora) return this.fail(`A carta ${fora} não está na sua mão.`);

    const hab = this.escolherHabilidade(action, player);
    if (typeof hab === "string") return this.fail(hab);
    const usos = hab.combate ? player.usosCombate : player.usosTurno;
    if (usos.includes(hab.chave)) return this.fail(`Você já usou ${hab.nome} neste ${hab.combate ? "combate" : "turno"}.`);
    const [min, max] = hab.cartas;
    if (ids.length < min || ids.length > max) {
      return this.fail(
        max === 0
          ? `${hab.nome} não descarta cartas: use só hab.`
          : `${hab.nome} pede ${min === max ? min : `de ${min} a ${max}`} carta(s) para descartar: hab <n...>.`
      );
    }

    for (const id of ids) {
      const carta = player.hand.find((c) => c.id === id)!;
      player.hand = player.hand.filter((c) => c !== carta);
      this.discard(carta);
    }
    usos.push(hab.chave);
    const privados: string[] = [];
    hab.efeito(ids.length, events, privados);
    events.push(narrar("habilidade", { jogador: player.name, classe }));
    if (hab.combate && this.state.fight) this.mudou(this.state.fight, events);

    this.state.rev++;
    return { success: true, events, privateEvents: privados, stateChanged: true };
  }

  // Which ability `hab` means for this player right now, or why it can't be used.
  private escolherHabilidade(action: GameAction, player: Player): Habilidade | string {
    const fight = this.state.fight;
    const proprio = fight?.attacker === player.id ? fight : undefined;
    switch (player.classe!.name) {
      case "Guerreiro":
        if (!proprio) return "Fúria só vale no seu próprio combate.";
        return { chave: "furia", nome: "Fúria", combate: true, cartas: [1, 3], efeito: (n, events) => {
          proprio.playerPower += n;
          events.push(`@you entrou em Fúria: +${n}.`);
        } };
      case "Ladrão":
        if (proprio) return "O Golpe pelas costas é no combate de outro jogador; o Furto, fora de combate.";
        if (fight) return { chave: "golpe", nome: "Golpe pelas costas", combate: true, cartas: [1, 1], efeito: (_n, events) => {
          fight.playerPower -= 2;
          events.push(`@you deu um Golpe pelas costas em @${this.state.players[fight.attacker].name}: -2.`);
        } };
        return this.furto(action, player);
      case "Bardo":
        if (!fight) return "Inspirar só vale durante um combate.";
        return { chave: "inspirar", nome: "Inspirar", combate: true, cartas: [1, 1], efeito: (_n, events) => {
          fight.playerPower += 2;
          events.push(`@you inspirou @${this.state.players[fight.attacker].name}: +2.`);
        } };
      case "Patrulheiro":
        return this.rastrear(action, player);
      case "Mago":
        if (!proprio) return "Banir só vale no seu próprio combate.";
        if (player.hand.length < 3) return "Banir descarta a mão inteira e pede pelo menos 3 cartas.";
        return { chave: "banir", nome: "Banir", combate: false, cartas: [0, 0], efeito: (_n, events) => {
          const mao = player.hand.splice(0);
          mao.forEach((c) => this.discard(c));
          events.push(`@you descartou a mão inteira (${mao.length} cartas) e baniu ${proprio.monster.name}.`);
          const total = this.monstrosDaLuta(proprio).reduce((s, m) => s + m.treasures, 0);
          this.leaveFight();
          const tesouros = this.drawMany("treasures", total, player.level);
          player.hand.push(...tesouros);
          events.push(`@you comprou ${tesouros.length} tesouro(s), sem subir de Nível.`);
        } };
      case "Bruxo":
        if (!proprio) return "O Pacto só vale no seu próprio combate.";
        if (player.level < 2) return "O Pacto custa 1 Nível e não pode ser feito no Nível 1.";
        return { chave: "pacto", nome: "Pacto", combate: true, cartas: [0, 0], efeito: (_n, events) => {
          proprio.playerPower += 4;
          events.push("@you fez um Pacto: +4 neste combate, ao custo de 1 Nível.");
          this.changeLevel(player, -1, events);
        } };
      case "Clérigo":
        if (!proprio) return "Expulsar mortos-vivos só vale no seu próprio combate.";
        if (!proprio.monster.tags?.includes("morto-vivo")) return `${proprio.monster.name} não é morto-vivo.`;
        return { chave: "expulsar", nome: "Expulsar mortos-vivos", combate: true, cartas: [1, 3], efeito: (n, events) => {
          proprio.playerPower += 3 * n;
          events.push(`@you expulsou os mortos-vivos: +${3 * n}.`);
        } };
      default:
        return `A habilidade de ${player.classe!.name} é passiva: funciona sozinha.`;
    }
  }

  // Ladrão's Furto: own turn, out of combat. d6 4-6 takes the target's best item of +3 or less.
  private furto(action: GameAction, player: Player): Habilidade | string {
    if (this.state.activePlayer !== player.id) return "O Furto só vale no seu turno, fora de combate.";
    const nome = action.target?.replace(/^@/, "").toLowerCase();
    const alvo = Object.values(this.state.players).find((p) => p !== player && p.name.toLowerCase() === nome);
    if (!alvo) return "Diga de quem furtar: hab <n> @jogador.";
    const item = alvo.equipped.filter((i) => i.bonus <= 3).sort((a, b) => b.bonus - a.bonus)[0];
    if (!item) return `@${alvo.name} não tem item equipado de +3 ou menos.`;
    return { chave: "furto", nome: "Furto", combate: false, cartas: [1, 1], efeito: (_n, events) => {
      const dado = Math.floor(Math.random() * 6) + 1;
      events.push(`@you tentou furtar @${alvo.name} e tirou ${dado} no dado.`);
      if (dado >= 4) {
        alvo.equipped = alvo.equipped.filter((i) => i !== item);
        player.hand.push(item);
        events.push(`@you pegou ${item.name} de @${alvo.name}.`);
      } else {
        events.push("O Furto falhou.");
        this.changeLevel(player, -1, events);
      }
    } };
  }

  // Patrulheiro: `hab` peeks at the door pile's top (privately); then `hab fundo` sends it to the bottom.
  private rastrear(action: GameAction, player: Player): Habilidade | string {
    if (this.state.activePlayer !== player.id || this.state.phase !== "OPEN_DOOR") {
      return "Rastrear só vale no seu turno, antes de abrir a Porta.";
    }
    const topo = this.topoDaPorta();
    if (!topo) return "Acabaram as cartas de Porta.";
    if (action.target !== "fundo") {
      return { chave: "rastrear", nome: "Rastrear", combate: false, cartas: [0, 0], efeito: (_n, events, privados) => {
        events.push("@you rastreou a pilha de Porta e espiou a carta do topo.");
        privados.push(`@you viu no topo da pilha de Porta: ${topo.name}. Para mandá-la para o fundo, use hab fundo.`);
      } };
    }
    if (!player.usosTurno.includes("rastrear")) return "Primeiro rastreie a pilha com hab.";
    return { chave: "fundo", nome: "hab fundo", combate: false, cartas: [0, 0], efeito: (_n, events) => {
      this.state.doorsDeck.unshift(this.state.doorsDeck.pop()!);
      events.push("@you mandou a carta do topo da Porta para o fundo da pilha.");
    } };
  }

  // Bruxo's Praga: a curse he casts that takes levels takes 1 more.
  private praga(player: Player, alvo: Player, card: CurseCard, events: string[]): CurseCard {
    const niveis = card.levels ?? 0;
    // as in applyDoorEffect: with `lose` and an item to lose, the levels don't apply
    if (player.classe?.name !== "Bruxo" || niveis >= 0 || (card.lose && alvo.equipped.length > 0)) return card;
    events.push(`Praga: a maldição de @${player.name} tira 1 Nível a mais.`);
    events.push(narrar("habilidade", { jogador: player.name, classe: "Bruxo" }));
    return { ...card, levels: niveis - 1 };
  }

  // Passives when a fight starts: Caçador in a provoked fight, Xamã at the lowest level (ties count).
  private passivasNoInicio(player: Player, fight: FightState, events: string[]): void {
    const classe = player.classe?.name;
    const menorNivel = Object.values(this.state.players).every((p) => p.level >= player.level);
    if (!((classe === "Caçador" && fight.provocado) || (classe === "Xamã" && menorNivel))) return;
    fight.playerPower += 3;
    events.push(`@${player.name} ganha +3 pela habilidade de ${classe}.`);
    events.push(narrar("habilidade", { jogador: player.name, classe }));
  }

  // Cavaleiro keeps his 2 best equipped items when he dies; everyone else keeps nothing.
  private itensMantidosNaMorte(player: Player): ItemCard[] {
    if (player.classe?.name !== "Cavaleiro") return [];
    return [...player.equipped].sort((a, b) => b.bonus - a.bonus).slice(0, 2);
  }

  private zerarUsosDeCombate(): void {
    for (const p of Object.values(this.state.players)) p.usosCombate = [];
  }

  private zerarUsosDeTurno(player: Player): void {
    player.usosTurno = [];
  }
}

// One use of `hab`: usage key, display name, per fight (else per turn), how many cards it
// discards, and the effect, run only after everything is valid.
type Habilidade = {
  chave: string;
  nome: string;
  combate: boolean;
  cartas: [number, number];
  efeito: (n: number, events: string[], privados: string[]) => void;
};

