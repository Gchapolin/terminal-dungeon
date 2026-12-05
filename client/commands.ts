// ============================================================================
// CLIENT COMMANDS - Command parsing and execution
// ============================================================================

import type { GameClient } from "./net.js";
import { phaseName, type Renderer } from "./render.js";
import type { GameState, StateMessage, Card } from "../shared/types.js";
import { colorize, findClosestCommand } from "../shared/utils.js";

const ALL_COMMANDS = [
  "help",
  "chat",
  "whisper",
  "rules",
  "status",
  "quit",
  "feedback",
  "list",
  "join",
  "create",
  "start",
  "password",
  "open",
  "provoke",
  "loot",
  "end",
  "fight",
  "flee",
  "help",
  "accept",
  "decline",
  "mod",
  "hand",
  "show",
  "play",
  "equip",
  "unequip",
  "levelup",
  "discard",
  "view",
  "inspect",
  "follow",
  "unfollow",
];

export class CommandHandler {
  private client: GameClient;
  private renderer: Renderer;
  private myHand: Card[] = [];
  private myId?: string;
  private currentState?: StateMessage;

  constructor(client: GameClient, renderer: Renderer) {
    this.client = client;
    this.renderer = renderer;
  }

  setMyId(id: string): void {
    this.myId = id;
  }

  setHand(hand: Card[]): void {
    this.myHand = hand;
  }

  setState(state: StateMessage): void {
    this.currentState = state;
  }

  execute(input: string): boolean {
    const trimmed = input.trim();
    if (!trimmed) return true;

    const parts = trimmed.split(/\s+/);
    const command = parts[0].toLowerCase();
    const args = parts.slice(1);

    // Check if command exists
    if (!ALL_COMMANDS.includes(command)) {
      const closest = findClosestCommand(command, ALL_COMMANDS);
      if (closest) {
        console.log(
          colorize(
            `Comando desconhecido '${command}'. Você quis dizer '${closest}'?`,
            "yellow"
          )
        );
      } else {
        console.log(colorize(`Comando desconhecido '${command}'.`, "red"));
      }
      return true;
    }

    try {
      switch (command) {
        case "help":
          this.cmdHelp(args);
          break;
        case "chat":
          this.cmdChat(args.join(" "));
          break;
        case "whisper":
          this.cmdWhisper(args);
          break;
        case "rules":
          this.cmdRules();
          break;
        case "status":
          this.cmdStatus();
          break;
        case "quit":
          return false;
        case "feedback":
          console.log(
            colorize("Feedback enviado para os logs do anfitrião.", "green")
          );
          break;

        // Turn actions
        case "open":
          this.client.send({ t: "ACTION", kind: "OPEN" });
          break;
        case "provoke":
          if (args.length === 0) {
            console.log(colorize("Uso: provoke <id ou índice da carta>", "yellow"));
          } else {
            const cardId = this.getCardIdFromIndexOrId(args[0]);
            if (!cardId) {
              console.log(colorize(`Carta '${args[0]}' não encontrada na sua mão.`, "red"));
            } else {
              this.client.send({
                t: "ACTION",
                kind: "PROVOKE",
                cardId,
              });
            }
          }
          break;
        case "loot":
          this.client.send({ t: "ACTION", kind: "LOOT" });
          break;
        case "end":
          this.client.send({ t: "ACTION", kind: "END" });
          break;

        // Combat
        case "fight":
          this.client.send({ t: "ACTION", kind: "FIGHT" });
          break;
        case "flee":
          this.client.send({ t: "ACTION", kind: "FLEE" });
          break;
        case "accept":
          this.client.send({ t: "ACTION", kind: "ACCEPT" });
          break;
        case "decline":
          this.client.send({ t: "ACTION", kind: "DECLINE" });
          break;
        case "mod":
          if (args.length === 0) {
            console.log(colorize("Uso: mod <id ou índice da carta>", "yellow"));
          } else {
            const cardId = this.getCardIdFromIndexOrId(args[0]);
            if (!cardId) {
              console.log(colorize(`Carta '${args[0]}' não encontrada na sua mão.`, "red"));
            } else {
              this.client.send({
                t: "ACTION",
                kind: "MOD",
                cardId,
              });
            }
          }
          break;

        // Hand/Cards
        case "hand":
          this.renderer.renderHand(this.myHand);
          break;
        case "show":
          this.cmdShow(args);
          break;
        case "play":
          if (args.length === 0) {
            console.log(colorize("Uso: play <id ou índice da carta>", "yellow"));
          } else {
            const cardId = this.getCardIdFromIndexOrId(args[0]);
            if (!cardId) {
              console.log(colorize(`Carta '${args[0]}' não encontrada na sua mão.`, "red"));
            } else {
              this.client.send({
                t: "ACTION",
                kind: "PLAY",
                cardId,
              });
            }
          }
          break;
        case "equip":
          if (args.length === 0) {
            console.log(colorize("Uso: equip <id ou índice da carta>", "yellow"));
          } else {
            const cardId = this.getCardIdFromIndexOrId(args[0]);
            if (!cardId) {
              console.log(colorize(`Carta '${args[0]}' não encontrada na sua mão.`, "red"));
            } else {
              this.client.send({
                t: "ACTION",
                kind: "EQUIP",
                cardId,
              });
            }
          }
          break;
        case "unequip":
          if (args.length === 0) {
            console.log(colorize("Uso: unequip <id da carta>", "yellow"));
          } else {
            this.client.send({
              t: "ACTION",
              kind: "UNEQUIP",
              cardId: args[0],
            });
          }
          break;
        case "levelup":
          this.client.send({ t: "ACTION", kind: "LEVELUP" });
          break;
        case "discard":
          if (args.length === 0) {
            console.log(colorize("Uso: discard <id ou índice da carta>", "yellow"));
          } else {
            const cardId = this.getCardIdFromIndexOrId(args[0]);
            if (!cardId) {
              console.log(colorize(`Carta '${args[0]}' não encontrada na sua mão.`, "red"));
            } else {
              this.client.send({
                t: "ACTION",
                kind: "DISCARD",
                cardId,
              });
            }
          }
          break;

        // Views
        case "view":
          this.cmdView(args);
          break;
        case "inspect":
          console.log(
            colorize("O comando inspect ainda não foi implementado.", "yellow")
          );
          break;
        case "follow":
          this.cmdFollow(args);
          break;
        case "unfollow":
          this.renderer.setFollowMode("none");
          break;

        default:
          console.log(colorize(`Comando '${command}' não implementado.`, "yellow"));
      }
    } catch (err) {
      console.log(colorize(`Erro: ${(err as Error).message}`, "red"));
    }

    return true;
  }

  private cmdHelp(args: string[]): void {
    if (args.length === 0) {
      console.log(colorize("\n=== Comandos ===", "bright"));
      console.log("Gerais: help, chat, whisper, rules, status, quit, feedback");
      console.log("Turno: open, provoke, loot, end");
      console.log("Combate: fight, flee, accept, decline, mod");
      console.log("Cartas: hand, show, play, equip, unequip, levelup, discard");
      console.log("Visualização: view [players|table|hand|feed|all], inspect, follow, unfollow");
      console.log("\nDigite 'help <comando>' para detalhes.");
      console.log();
    } else {
      const cmd = args[0].toLowerCase();
      console.log(colorize(`\nAjuda de '${cmd}':`, "bright"));
      console.log("(Ajuda detalhada ainda não implementada)");
      console.log();
    }
  }

  private cmdChat(msg: string): void {
    if (!msg) {
      console.log(colorize("Uso: chat <mensagem>", "yellow"));
      return;
    }
    this.client.send({ t: "CHAT", msg });
  }

  private cmdWhisper(args: string[]): void {
    if (args.length < 2) {
      console.log(colorize("Uso: whisper @nome <mensagem>", "yellow"));
      return;
    }
    const to = args[0];
    const msg = args.slice(1).join(" ");
    this.client.send({ t: "WHISPER", to, msg });
  }

  private cmdRules(): void {
    console.log(colorize("\n=== Regras do Terminal Dungeon ===", "bright"));
    console.log("Objetivo: chegar ao Nível 15 (padrão)");
    console.log();
    console.log("Fases do turno:");
    console.log("  1. Abrir a Porta - revela uma carta");
    console.log("  2. Combate (se for Monstro) ou resolver o efeito");
    console.log("  3. Procurar Encrenca (opcional)");
    console.log("  4. Saquear a Sala (se não houve combate)");
    console.log("  5. Encerrar o Turno (limite da mão: 5)");
    console.log();
    console.log("Combate: Poder = Nível + bônus dos Itens");
    console.log("Vence se Poder >= Nível do Monstro");
    console.log("Fugir: tire 5 ou 6 no d6 para escapar");
    console.log();
  }

  private cmdStatus(): void {
    if (!this.currentState) {
      console.log(colorize("Ainda não há estado de jogo.", "yellow"));
      return;
    }

    const me = this.currentState.players.find((p) => p.id === this.myId);
    if (!me) {
      console.log(colorize("Jogador não encontrado.", "yellow"));
      return;
    }

    console.log(colorize("\n=== Seu status ===", "bright"));
    console.log(`Nome: ${me.name}`);
    console.log(`Nível: ${me.level}`);
    console.log(`Poder: ${me.power}`);
    console.log(`Mão: ${me.handSize} cartas`);
    console.log(`Fase: ${phaseName(this.currentState.phase)}`);
    console.log(`Sua vez: ${this.currentState.active === this.myId ? "Sim" : "Não"}`);
    console.log();
  }

  /**
   * Helper to get card ID from index or ID string
   * Returns null if not found
   */
  private getCardIdFromIndexOrId(idOrIndex: string): string | null {
    // Try as index first
    const index = parseInt(idOrIndex);
    if (!isNaN(index) && index >= 0 && index < this.myHand.length) {
      return this.myHand[index].id;
    }

    // Try as ID
    const card = this.myHand.find((c) => c.id === idOrIndex);
    return card ? card.id : null;
  }

  private cmdShow(args: string[]): void {
    if (args.length === 0) {
      console.log(colorize("Uso: show <id ou índice da carta>", "yellow"));
      return;
    }

    const idOrIndex = args[0];
    let card: Card | undefined;

    // Try as index first
    const index = parseInt(idOrIndex);
    if (!isNaN(index) && index >= 0 && index < this.myHand.length) {
      card = this.myHand[index];
    } else {
      // Try as ID
      card = this.myHand.find((c) => c.id === idOrIndex);
    }

    if (!card) {
      console.log(colorize(`Carta '${idOrIndex}' não encontrada.`, "red"));
      return;
    }

    console.log(colorize(`\n${card.name}`, "bright"));
    console.log(`Tipo: ${card.type}, Tier: ${card.tier}`);
    if ("level" in card) {
      console.log(`Nível: ${card.level}, Tesouros: ${(card as any).treasures}`);
    }
    if ("bonus" in card) {
      console.log(`Bônus: +${(card as any).bonus}`);
    }
    if ("effect" in card) {
      console.log(`Efeito: ${(card as any).effect}`);
    }
    if (card.text) {
      console.log(`Texto: ${card.text}`);
    }
    console.log();
  }

  private cmdView(args: string[]): void {
    if (args.length === 0) {
      console.log(
        colorize("Uso: view [players|table|hand|feed|all] [n]", "yellow")
      );
      return;
    }

    const subcommand = args[0].toLowerCase();

    if (!this.currentState) {
      console.log(colorize("Ainda não há estado de jogo.", "yellow"));
      return;
    }

    switch (subcommand) {
      case "players":
        this.renderer.renderPlayers(this.currentState);
        break;
      case "table":
        this.renderer.renderTable(this.currentState);
        break;
      case "hand":
        this.renderer.renderHand(this.myHand);
        break;
      case "feed": {
        const count = args[1] ? parseInt(args[1]) : 10;
        this.renderer.renderFeed(count);
        break;
      }
      case "all":
        this.renderer.renderAll(this.currentState, this.myHand);
        break;
      default:
        console.log(colorize(`Visualização desconhecida: ${subcommand}`, "yellow"));
    }
  }

  private cmdFollow(args: string[]): void {
    if (args.length === 0) {
      console.log(colorize("Uso: follow [table|feed]", "yellow"));
      return;
    }

    const mode = args[0].toLowerCase();
    if (mode === "table" || mode === "feed") {
      this.renderer.setFollowMode(mode);
    } else {
      console.log(colorize("Uso: follow [table|feed]", "yellow"));
    }
  }
}

