// ============================================================================
// CLIENT RENDERING - Format game state for CLI display
// ============================================================================

import type {
  StateMessage,
  GameState,
  Card,
  Player,
} from "../shared/types.js";
import { colorize, formatCard } from "../shared/utils.js";

export class Renderer {
  private followMode: "none" | "table" | "feed" = "none";
  private eventFeed: string[] = [];
  private lastState?: StateMessage;

  addEvent(event: string): void {
    this.eventFeed.push(event);
    if (this.eventFeed.length > 100) {
      this.eventFeed.shift();
    }

    if (this.followMode === "feed") {
      console.log(colorize(`[EVENTO] ${event}`, "cyan"));
    }
  }

  updateState(state: StateMessage): void {
    this.lastState = state;

    if (this.followMode === "table") {
      this.renderTable(state);
    }
  }

  renderTable(state: StateMessage): void {
    console.log(colorize("\n=== Mesa ===", "bright"));
    console.log(`Fase: ${colorize(state.phase, "yellow")}`);
    console.log(
      `Vez de: ${colorize(
        state.players.find((p) => p.id === state.active)?.name || "?",
        "green"
      )}`
    );
    console.log(`Revisão: ${state.rev}`);

    if (state.fight) {
      console.log(colorize("\n--- Combate ---", "red"));
      console.log(`Monstro: ${state.fight.monster.name} (Nív ${state.fight.monster.level})`);
      console.log(`Poder do atacante: ${state.fight.playerPower}`);
      console.log(`Poder do Monstro: ${state.fight.monsterPower + state.fight.modifiers}`);
      if (state.fight.helper) {
        console.log(`Ajudante: ${state.fight.helper} (Poder: ${state.fight.helperPower || 0})`);
      }
    }

    console.log();
  }

  renderPlayers(state: StateMessage): void {
    console.log(colorize("\n=== Jogadores ===", "bright"));

    for (const player of state.players) {
      const active = player.id === state.active ? colorize(" [ATIVO]", "green") : "";
      console.log(
        `${player.name}${active}: Nív ${player.level}, Poder ${player.power}, Mão: ${player.handSize}`
      );

      if (player.equipped.length > 0) {
        console.log(`  Equipado: ${player.equipped.map((e) => `${e.name} (+${e.bonus})`).join(", ")}`);
      }
    }

    console.log();
  }

  renderHand(hand: Card[]): void {
    console.log(colorize("\n=== Sua mão ===", "bright"));

    if (hand.length === 0) {
      console.log(colorize("(vazia)", "dim"));
    } else {
      for (let i = 0; i < hand.length; i++) {
        console.log(formatCard(hand[i], i));
      }
    }

    console.log();
  }

  renderFeed(count: number = 10): void {
    console.log(colorize("\n=== Histórico de eventos ===", "bright"));

    const start = Math.max(0, this.eventFeed.length - count);
    const events = this.eventFeed.slice(start);

    if (events.length === 0) {
      console.log(colorize("(nenhum evento)", "dim"));
    } else {
      for (const event of events) {
        console.log(`  ${event}`);
      }
    }

    console.log();
  }

  renderAll(state: StateMessage, hand: Card[]): void {
    this.renderTable(state);
    this.renderPlayers(state);
    this.renderHand(hand);
  }

  setFollowMode(mode: "none" | "table" | "feed"): void {
    this.followMode = mode;
    console.log(colorize(`Modo de acompanhamento: ${mode}`, "cyan"));
  }

  getFollowMode(): string {
    return this.followMode;
  }
}

