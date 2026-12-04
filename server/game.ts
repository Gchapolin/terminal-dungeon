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
} from "../shared/types.js";
import {
  DEFAULT_MAX_LEVEL,
  DEFAULT_HAND_LIMIT,
} from "../shared/types.js";
import { calculatePower } from "../shared/utils.js";
import { drawCardWithTier, drawCards, shuffle } from "../shared/deck-loader.js";
import type { LoadedDeck } from "../shared/deck-loader.js";

export interface GameAction {
  playerId: string;
  kind: string;
  cardId?: string;
  target?: string;
  offer?: string;
  value?: number;
}

export interface GameResult {
  success: boolean;
  error?: string;
  events: string[];
  stateChanged: boolean;
}

export class Game {
  state: GameState;
  manifest: LobbyManifest;
  doorsDeck: LoadedDeck;
  treasuresDeck: LoadedDeck;
  eventLog: string[] = [];

  constructor(
    playerIds: string[],
    playerNames: Map<string, string>,
    doorsDeck: LoadedDeck,
    treasuresDeck: LoadedDeck,
    manifest?: Partial<LobbyManifest>
  ) {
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
      };
    }

    // Deal initial hands: 4 doors + 4 treasures each
    for (const id of playerIds) {
      const player = players[id];
      player.hand.push(...drawCards(doors, 4, player.level, doorsDeck.cardsByTier));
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

    if (!card) {
      events.push("@you tentou abrir uma Porta, mas o baralho está vazio!");
      this.state.phase = "LOOT";
      this.state.rev++;
      return { success: true, events, stateChanged: true };
    }

    const doorCard = card as DoorCard;

    if (doorCard.type === "monster") {
      const monster = doorCard as MonsterCard;
      events.push(
        `@you abriu uma Porta e encontrou ${monster.name} Nív ${monster.level} (${monster.treasures} tesouro(s)).`
      );
      this.startFight(player, monster, events);
    } else {
      // curse or event: resolve immediately
      events.push(`@you abriu uma Porta: ${doorCard.name} - ${doorCard.effect}`);
      this.state.doorsDiscard.push(doorCard);
      this.state.phase = "OPTIONAL_TROUBLE";
      this.applyDoorEffect(player, doorCard, events);
    }

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private handleProvoke(action: GameAction, events: string[]): GameResult {
    if (this.state.phase !== "OPTIONAL_TROUBLE") {
      return {
        success: false,
        error: `Só é possível procurar encrenca na fase OPTIONAL_TROUBLE.`,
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
        error: "Você já combateu neste turno.",
        events: [],
        stateChanged: false,
      };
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
    this.startFight(player, monster, events);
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

    // helperPower is only set once the attacker accepts the help
    const totalPlayerPower = fight.playerPower + (fight.helperPower ?? 0);
    const totalMonsterPower = fight.monsterPower + fight.modifiers;

    if (totalPlayerPower >= totalMonsterPower) {
      this.winFight(events);
    } else {
      // Defeat!
      events.push(
        `@${player.name} perdeu o combate contra ${fight.monster.name}!`
      );
      events.push(`Dá para tentar fugir (5 ou 6 no d6) ou aceitar a penalidade.`);
      return {
        success: false,
        error: "Combate perdido. Use 'flee' para tentar fugir.",
        events,
        stateChanged: true,
      };
    }

    this.state.rev++;
    return { success: true, events, stateChanged: true };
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

    const roll = Math.floor(Math.random() * 6) + 1;
    events.push(`@you tirou ${roll} no dado.`);

    if (roll >= 5) {
      events.push("Fuga bem-sucedida!");
    } else {
      events.push("A fuga falhou!");
      if (this.state.fight.monster.penalty) {
        events.push(`Penalidade: ${this.state.fight.monster.penalty}`);
      }
      // Apply death (simplified)
      this.applyDeath(this.state.players[this.state.fight.attacker], events);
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
    if (card.type !== "inst") {
      return this.fail("Use 'equip' para itens ou 'levelup' para cartas de nível.");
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
    }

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
    player.hand = player.hand.filter((c) => c.id !== action.cardId);
    player.equipped.push(item);

    events.push(`@you equipou ${item.name} (+${item.bonus}).`);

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
    this.changeLevel(player, card.levels ?? 1, events);
    this.state.rev++;

    return { success: true, events, stateChanged: true };
  }

  private handleDiscard(action: GameAction, events: string[]): GameResult {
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

    player.hand = player.hand.filter((c) => c.id !== action.cardId);
    this.discard(card);

    events.push(`@you descartou ${card.name}.`);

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
    if (excess > 0) {
      events.push(
        `@you tem ${player.hand.length} cartas (limite ${DEFAULT_HAND_LIMIT}). Precisa doar ${excess} ao jogador de menor nível.`
      );

      // Find lowest level player (not self)
      const lowestPlayer = this.findLowestLevelPlayer(action.playerId);
      if (lowestPlayer) {
        const discarded = player.hand.splice(0, excess);
        lowestPlayer.hand.push(...discarded);
        events.push(
          `@you doou ${excess} carta(s) para @${lowestPlayer.name}.`
        );
      } else {
        // Fallback: just discard
        player.hand.splice(0, excess).forEach((c) => this.discard(c));
      }
    }

    // Reset turn state
    player.levelUpsThisTurn = 0;

    // Next player
    this.state.currentTurnIndex =
      (this.state.currentTurnIndex + 1) % this.state.turnOrder.length;
    this.state.activePlayer = this.state.turnOrder[this.state.currentTurnIndex];
    this.state.phase = "OPEN_DOOR";
    this.state.foughtThisTurn = false;

    events.push(
      `Fim do turno. Vez de @${this.state.players[this.state.activePlayer].name}!`
    );

    this.state.rev++;
    return { success: true, events, stateChanged: true };
  }

  private fail(error: string): GameResult {
    return { success: false, error, events: [], stateChanged: false };
  }

  // Draws one card; an empty pile is refilled by shuffling its discard back in.
  private draw(kind: "doors" | "treasures", level: number): Card | null {
    const doors = kind === "doors";
    const deck = doors ? this.state.doorsDeck : this.state.treasuresDeck;
    const discard = doors ? this.state.doorsDiscard : this.state.treasuresDiscard;
    if (deck.length === 0 && discard.length > 0) {
      deck.push(...discard.splice(0));
      shuffle(deck);
    }
    const byTier = doors ? this.doorsDeck.cardsByTier : this.treasuresDeck.cardsByTier;
    return drawCardWithTier(deck, level, byTier);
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
    if (card.type === "monster" || card.type === "curse" || card.type === "event") {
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
      this.state.phase = "LOBBY";
      this.state.fight = undefined;
    }
  }

  private startFight(player: Player, monster: MonsterCard, events: string[]): void {
    const penalty = player.nextCombat ?? 0;
    if (penalty) {
      events.push(`@${player.name} combate com ${penalty} de poder por causa de uma maldição.`);
      player.nextCombat = undefined;
    }
    this.state.fight = {
      monster,
      attacker: player.id,
      modifiers: 0,
      modifierCount: 0,
      playerPower: calculatePower(player) + penalty,
      monsterPower: monster.level,
    };
    this.state.phase = "FIGHT";
    this.state.foughtThisTurn = true;
  }

  private leaveFight(): void {
    this.state.doorsDiscard.push(this.state.fight!.monster);
    this.state.fight = undefined;
    this.state.phase = "END_TURN";
  }

  private winFight(events: string[]): void {
    const fight = this.state.fight!;
    const player = this.state.players[fight.attacker];
    events.push(`Vitória! @${player.name} derrotou ${fight.monster.name}. ${fight.monster.reward}`);

    if (fight.helper && fight.helperPower !== undefined) {
      events.push(`@${this.state.players[fight.helper].name} recebe a recompensa combinada: ${fight.helperOffer}`);
    }

    this.leaveFight();
    const treasures = this.drawMany("treasures", fight.monster.treasures, player.level);
    player.hand.push(...treasures);
    events.push(`@${player.name} comprou ${treasures.length} tesouro(s).`);
    this.changeLevel(player, 1, events);
  }

  private applyDoorEffect(player: Player, card: CurseCard | EventCard, events: string[]): void {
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
      player.nextCombat = (player.nextCombat ?? 0) + card.combat;
      events.push(`@${player.name} terá ${card.combat} de poder no próximo combate.`);
    }
  }

  private applyDeath(player: Player, events: string[]): void {
    // Lose items
    this.state.treasuresDiscard.push(...player.equipped);
    player.equipped = [];

    // -1 Level (min 1)
    player.level = Math.max(1, player.level - 1);

    events.push(
      `@${player.name} morreu! Perdeu todos os itens e -1 Nível. Vai comprar 4+4 cartas no próximo turno.`
    );

    player.isDead = true;
  }

  private findLowestLevelPlayer(excludeId: string): Player | null {
    let lowest: Player | null = null;
    let lowestLevel = Infinity;

    for (const id of this.state.turnOrder) {
      if (id === excludeId) continue;
      const p = this.state.players[id];
      if (p.level < lowestLevel) {
        lowestLevel = p.level;
        lowest = p;
      }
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
        commands.push("fight", "flee", "play", "help", "accept", "decline", "mod");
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
}

