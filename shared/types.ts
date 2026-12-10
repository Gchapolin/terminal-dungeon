// ============================================================================
// SHARED TYPES - Used by both server and client
// ============================================================================

export const GAME_VERSION = "1.0.0";
export const DEFAULT_MAX_LEVEL = 15;
export const DEFAULT_HAND_LIMIT = 5;
export const UDP_PORT = 9999;
export const TCP_BASE_PORT = 4000;
export const JANELA_MS = 20_000;
export const CARTAS_AO_VOLTAR = 3;

// ============================================================================
// DECK TYPES
// ============================================================================

export type DeckKind = "doors" | "treasures";
export type CardTier = 1 | 2 | 3;

export type Slot = "cabeca" | "corpo" | "pes" | "mao" | "duas_maos" | "acessorio";
export type ClassName =
  | "Guerreiro"
  | "Cavaleiro"
  | "Ladrão"
  | "Bardo"
  | "Patrulheiro"
  | "Caçador"
  | "Mago"
  | "Bruxo"
  | "Clérigo"
  | "Xamã";

export type DoorCardType = "monster" | "curse" | "event" | "class";
export type TreasureCardType = "item" | "inst" | "levelup";
export type CardType = DoorCardType | TreasureCardType;

export interface MonsterCard {
  id: string;
  tier: CardTier;
  type: "monster";
  name: string;
  level: number;
  treasures: number;
  reward: string;
  penalty?: string;
  text: string;
  tags?: string[];
}

// Mechanical effect of a curse or event. `effect` is display text only.
// `lose` with `levels` is either/or: lose the item; with nothing equipped, lose the levels.
export interface DoorEffect {
  levels?: number; // +gain / -loss (minimum level 1)
  treasures?: number; // treasures drawn
  lose?: "best" | "all"; // equipped items lost
  combat?: number; // power modifier for the player's next combat
  loseClass?: boolean; // the player loses their class card
}

export interface CurseCard extends DoorEffect {
  id: string;
  tier: CardTier;
  type: "curse";
  name: string;
  effect: string;
  text?: string;
}

export interface EventCard extends DoorEffect {
  id: string;
  tier: CardTier;
  type: "event";
  name: string;
  effect: string;
  text?: string;
}

export interface ClassCard {
  id: string;
  tier: CardTier;
  type: "class";
  name: ClassName;
  text: string;
}

export type DoorCard = MonsterCard | CurseCard | EventCard | ClassCard;

export interface ItemCard {
  id: string;
  tier: CardTier;
  type: "item";
  name: string;
  bonus: number;
  text: string;
  slot: Slot;
}

export interface InstantCard {
  id: string;
  tier: CardTier;
  type: "inst";
  name: string;
  effect: string;
  text?: string;
  bonus?: number; // added to the fighting player's side
  monster?: number; // added to the monster (counts as the fight's one modifier)
  escape?: boolean; // attacker escapes the fight
  winUpTo?: number; // attacker wins if the monster level is at most this
}

export interface LevelUpCard {
  id: string;
  tier: CardTier;
  type: "levelup";
  name: string;
  effect: string;
  text?: string;
  levels?: number; // default 1
}

export type TreasureCard = ItemCard | InstantCard | LevelUpCard;

export type Card = DoorCard | TreasureCard;

export interface DeckDefinition {
  kind: DeckKind;
  id: string;
  name: string;
  version: number;
  language: string;
  cards: Card[];
}

// ============================================================================
// GAME STATE TYPES
// ============================================================================

export type GamePhase =
  | "LOBBY"
  | "OPEN_DOOR"
  | "FIGHT"
  | "OPTIONAL_TROUBLE"
  | "LOOT"
  | "END_TURN";

export type LobbyStatus = "OPEN" | "IN_GAME" | "FULL";

// A curse that changes the player's power in their next combat
export interface Maldicao {
  nome: string;
  combate: number;
}

export interface Player {
  id: string;
  name: string;
  level: number;
  hand: Card[];
  equipped: ItemCard[];
  isDead: boolean;
  levelUpsThisTurn: number;
  maldicoes?: Maldicao[]; // curses waiting for the player's next combat
  classe?: ClassCard;
  usosCombate: string[]; // abilities used in the current fight
  usosTurno: string[]; // abilities used in the current turn
  avisoLimite?: boolean;
}

export interface FightState {
  monster: MonsterCard;
  attacker: string; // player id
  helper?: string; // player id
  helperOffer?: string;
  modifiers: number; // total modifier applied
  modifierCount: number; // track how many mods applied (limit 1)
  playerPower: number;
  helperPower?: number;
  monsterPower: number;
  monsterBonus: number;
  monstroExtra?: MonsterCard; // put in by another player with atrapalhar (max 1 per fight)
  jogadas?: { card: Card; quem: string }[]; // cards played into this fight, in order, with the player's name
  ultimaMudanca: number;
  passaram: string[];
  provocado: boolean;
  perdeu?: boolean;
}

export interface GameState {
  rev: number;
  phase: GamePhase;
  activePlayer: string; // player id
  players: Record<string, Player>;
  turnOrder: string[];
  currentTurnIndex: number;
  doorsDeck: Card[];
  treasuresDeck: Card[];
  doorsDiscard: Card[];
  treasuresDiscard: Card[];
  fight?: FightState;
  ultimaPorta?: { vez: number; carta: Card }; // the last Door card opened; vez counts the openings
  rodada?: number; // goes up each time the turn comes back to the first player
  maxLevel: number;
  foughtThisTurn: boolean;
}

export interface LobbyManifest {
  maxLevel: number;
  tiersEnabled: boolean;
  tierWindows: Record<string, [number, number]>;
  tierWeights: Record<string, number>;
}

// ============================================================================
// NETWORK PROTOCOL TYPES
// ============================================================================

export interface BeaconMessage {
  t: "BEACON";
  game: string;
  lobbyId: string;
  code: string;
  host: string;
  port: number;
  players: number;
  maxPlayers: number;
  status: LobbyStatus;
  version: string;
  decks?: {
    doors: string[];
    treasures: string[];
  };
}

export interface JoinMessage {
  t: "JOIN";
  lobbyId: string;
  name: string;
  proof: string; // HMAC-SHA256(SHA-256(password), nonce from CHALLENGE), hex
}

export interface RejoinMessage {
  t: "REJOIN";
  sessionToken: string;
}

export interface ActionMessage {
  t: "ACTION";
  kind:
    | "OPEN"
    | "PROVOKE"
    | "FIGHT"
    | "FLEE"
    | "HELP"
    | "ACCEPT"
    | "DECLINE"
    | "MOD"
    | "PLAY"
    | "EQUIP"
    | "UNEQUIP"
    | "LEVELUP"
    | "DISCARD"
    | "LOOT"
    | "END"
    | "HAB"
    | "ATRAPALHAR"
    | "PASSO";
  cardId?: string;
  cardIds?: string[];
  target?: string;
  offer?: string;
  value?: number;
}

export interface ChatMessage {
  t: "CHAT";
  msg: string;
}

export interface WhisperMessage {
  t: "WHISPER";
  to: string;
  msg: string;
}

export interface ResyncMessage {
  t: "RESYNC";
  sinceRev: number;
}

export interface PingMessage {
  t: "PING";
}

// The room leader starts the game from a client (online rooms have no one at the server console)
export interface StartMessage {
  t: "START";
}

export type ClientMessage =
  | JoinMessage
  | RejoinMessage
  | ActionMessage
  | ChatMessage
  | WhisperMessage
  | ResyncMessage
  | PingMessage
  | StartMessage;

export interface WelcomeMessage {
  t: "WELCOME";
  you: string;
  sessionToken: string;
  state: GameState;
  decks: {
    doors: DeckDefinition;
    treasures: DeckDefinition;
  };
  manifest: LobbyManifest;
}

export interface StateMessage {
  t: "STATE";
  rev: number;
  phase: GamePhase;
  active: string;
  players: Array<{
    id: string;
    name: string;
    level: number;
    power: number;
    handSize: number;
    equipped: ItemCard[];
    isDead: boolean;
    classe?: ClassName;
    classeCodigo?: string; // the class card's code, to find its art
    maldicoes?: Maldicao[];
  }>;
  fight?: FightState;
  ultimaPorta?: { vez: number; carta: Card };
  turnOrder: string[];
  currentTurnIndex: number;
  rodada?: number;
  montes?: Montes;
  yourHand?: Card[]; // Only sent to the specific player
}

// The four piles on the table: how many cards each has, and the card on top of each discard pile
export interface Montes {
  porta: number;
  tesouro: number;
  descartePorta: number;
  descarteTesouro: number;
  topoPorta?: Card;
  topoTesouro?: Card;
}

export interface EventMessage {
  t: "EVENT";
  msg: string;
}

export interface PromptMessage {
  t: "PROMPT";
  kind: string;
  from?: string;
  count?: number;
}

export interface ErrorMessage {
  t: "ERROR";
  msg: string;
}

export interface PongMessage {
  t: "PONG";
}

// First message on every TCP connection; JOIN must answer it with a proof.
export interface ChallengeMessage {
  t: "CHALLENGE";
  nonce: string; // random, hex
}

export type ServerMessage =
  | ChallengeMessage
  | WelcomeMessage
  | StateMessage
  | EventMessage
  | PromptMessage
  | ErrorMessage
  | PongMessage;

// ============================================================================
// TIER PROGRESSION
// ============================================================================

export interface TierAccess {
  tiers: CardTier[];
  probabilities: number[];
}

export function getTierAccess(level: number): TierAccess {
  if (level <= 5) {
    return { tiers: [1], probabilities: [1.0] };
  } else if (level <= 10) {
    return { tiers: [1, 2], probabilities: [0.75, 0.25] };
  } else {
    return { tiers: [1, 2, 3], probabilities: [0.6, 0.3, 0.1] };
  }
}

// ============================================================================
// UTILITY TYPES
// ============================================================================

export interface LobbyInfo {
  lobbyId: string;
  code: string;
  host: string;
  port: number;
  players: number;
  maxPlayers: number;
  status: LobbyStatus;
  version: string;
  lastSeen: number;
  decks?: {
    doors: string[];
    treasures: string[];
  };
}

