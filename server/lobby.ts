// ============================================================================
// LOBBY MANAGEMENT - Password, players, deck selection
// ============================================================================

import { hashPassword } from "../shared/utils.js";
import { verifyJoinProof } from "../shared/auth.js";
import type { LobbyManifest, DeckKind } from "../shared/types.js";
import { DEFAULT_MAX_LEVEL } from "../shared/types.js";

export const MAX_FAILED_ATTEMPTS = 3;
export const PASSWORD_LOCKOUT_MS = 5 * 60 * 1000;

export interface LobbyPlayer {
  id: string;
  name: string;
}

// Each server hosts one lobby, so an empty/absent ID (direct connect) is accepted.
export function lobbyIdAccepted(expected: string, given: string | undefined): boolean {
  return !given || given === expected;
}

// Sent to the whole room when someone joins before the game starts
export function avisoDeEntrada(lobby: Lobby, nome: string): string {
  const mesa = [...lobby.players.values()].filter((p) => p.id !== lobby.hostId).map((p) => p.name);
  const lider = lobby.players.get(lobby.lider() ?? "")?.name;
  return `@${nome} entrou na sala. Na mesa: ${mesa.join(", ")}. Quando todos chegarem, @${lider} digita start.`;
}

export class Lobby {
  lobbyId: string;
  code: string;
  hostId: string;
  passwordHash: string;
  players: Map<string, LobbyPlayer> = new Map();
  maxPlayers: number = 6;
  selectedDecks: { doors: string[]; treasures: string[] };
  manifest: LobbyManifest;
  failedAttempts: Map<string, { count: number; last: number }> = new Map();
  now: () => number = Date.now; // injectable clock for tests
  inGame: boolean = false;

  constructor(
    lobbyId: string,
    code: string,
    hostId: string,
    hostName: string,
    passwordHash: string,
    decks?: { doors: string[]; treasures: string[] }
  ) {
    this.lobbyId = lobbyId;
    this.code = code;
    this.hostId = hostId;
    this.passwordHash = passwordHash;

    // Host is first player
    this.players.set(hostId, { id: hostId, name: hostName });

    // Default deck selection (backwards compatible - single deck)
    this.selectedDecks = decks ?? { doors: ["door_01"], treasures: ["treasure_01"] };

    // Default manifest
    this.manifest = {
      maxLevel: DEFAULT_MAX_LEVEL,
      tiersEnabled: true,
      tierWindows: { "1": [1, 5], "2": [6, 10], "3": [11, 15] },
      tierWeights: { "1": 0.6, "2": 0.3, "3": 0.1 },
    };
  }

  async verifyPassword(proof: string, nonce: string, clientId: string): Promise<boolean> {
    this.checkLockout(clientId);
    if (!verifyJoinProof(this.passwordHash, nonce, proof)) {
      this.recordFailedAttempt(clientId);
      return false;
    }

    // Reset on success
    this.failedAttempts.delete(clientId);
    return true;
  }

  // Lockout is keyed by client address. Failures older than the window are forgotten.
  private recentFailures(clientId: string): number {
    const entry = this.failedAttempts.get(clientId);
    if (entry && this.now() - entry.last < PASSWORD_LOCKOUT_MS) return entry.count;
    this.failedAttempts.delete(clientId);
    return 0;
  }

  checkLockout(clientId: string): void {
    if (this.recentFailures(clientId) >= MAX_FAILED_ATTEMPTS) {
      throw new Error(
        "Muitas tentativas de senha incorretas. Bloqueado temporariamente."
      );
    }
  }

  recordFailedAttempt(clientId: string): void {
    const count = this.recentFailures(clientId) + 1;
    this.failedAttempts.set(clientId, { count, last: this.now() });
    this.checkLockout(clientId);
  }

  // The first player to join (not the host slot): the only one who can start the game from a client
  lider(): string | undefined {
    return [...this.players.keys()].find((id) => id !== this.hostId);
  }

  addPlayer(id: string, name: string): boolean {
    if (this.players.size >= this.maxPlayers) {
      return false;
    }

    if (this.inGame) {
      return false;
    }

    this.players.set(id, { id, name });
    return true;
  }

  // Whisper target: "@Nome" (any case) or a player id
  findPlayerId(target: string): string | undefined {
    const t = target.replace(/^@/, "").toLowerCase();
    for (const p of this.players.values()) {
      if (p.id === t || p.name.toLowerCase() === t) return p.id;
    }
    return undefined;
  }

  removePlayer(id: string): void {
    this.players.delete(id);
  }

  canStart(): boolean {
    // players.size includes p0 host, so minimum is 2 (p0 + 1 real player)
    // This allows for 1-6 real players (2-7 total including p0)
    return (
      this.players.size >= 2 &&
      this.players.size <= this.maxPlayers + 1 && // +1 for p0
      !this.inGame
    );
  }

  // Add a deck to the selection
  addDeck(kind: DeckKind, deckId: string): void {
    if (kind === "doors") {
      if (!this.selectedDecks.doors.includes(deckId)) {
        this.selectedDecks.doors.push(deckId);
      }
    } else {
      if (!this.selectedDecks.treasures.includes(deckId)) {
        this.selectedDecks.treasures.push(deckId);
      }
    }
  }

  // Remove a deck from the selection
  removeDeck(kind: DeckKind, deckId: string): void {
    if (kind === "doors") {
      this.selectedDecks.doors = this.selectedDecks.doors.filter(
        (id) => id !== deckId
      );
    } else {
      this.selectedDecks.treasures = this.selectedDecks.treasures.filter(
        (id) => id !== deckId
      );
    }
  }

  // Clear all decks of a kind
  clearDecks(kind: DeckKind): void {
    if (kind === "doors") {
      this.selectedDecks.doors = [];
    } else {
      this.selectedDecks.treasures = [];
    }
  }

  // Get selected deck IDs
  getSelectedDecks(kind: DeckKind): string[] {
    return kind === "doors"
      ? this.selectedDecks.doors
      : this.selectedDecks.treasures;
  }

  setMaxLevel(level: number): void {
    this.manifest.maxLevel = level;
  }

  async changePassword(newPassword: string): Promise<void> {
    this.passwordHash = await hashPassword(newPassword);
  }
}

