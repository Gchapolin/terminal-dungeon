// ============================================================================
// NETWORK LAYER - TCP server, client management, broadcast
// ============================================================================

import * as net from "net";
import { randomBytes } from "crypto";
import type {
  ServerMessage,
  ClientMessage,
  GameState,
  StateMessage,
  Player,
} from "../shared/types.js";
import { calculatePower } from "../shared/utils.js";
import { parseClientMessage } from "../shared/schemas.js";
import pino from "pino";

const logger = pino({ transport: { target: "pino-pretty" } });

export interface ConnectedClient {
  socket: net.Socket;
  playerId: string;
  playerName: string;
  sessionToken: string;
  lastPing: number;
}

export interface DisconnectedSession {
  playerId: string;
  playerName: string;
  sessionToken: string;
  disconnectedAt: number;
}

// Game state as seen by one player: other hands and all deck/discard contents are hidden
export function playerView(state: GameState, forPlayerId: string): GameState {
  const players: Record<string, Player> = {};
  for (const [id, p] of Object.entries(state.players)) {
    players[id] = id === forPlayerId ? p : { ...p, hand: [] };
  }
  return { ...state, players, doorsDeck: [], treasuresDeck: [], doorsDiscard: [], treasuresDiscard: [] };
}

export class GameServer {
  private server: net.Server;
  private clients: Map<string, ConnectedClient> = new Map();
  private disconnectedSessions: Map<string, DisconnectedSession> = new Map();
  private sessionTimeout = 5 * 60 * 1000; // 5 minutes
  private port: number;
  private keepAliveInterval?: NodeJS.Timeout;

  onMessage?: (playerId: string, message: ClientMessage) => void;
  onDisconnect?: (playerId: string) => void;
  onJoin?: (socket: net.Socket, lobbyId: string, name: string, proof: string, nonce: string) => Promise<{ success: boolean; playerId?: string; error?: string; sessionToken?: string }>;
  onRejoin?: (socket: net.Socket, sessionToken: string) => Promise<{ success: boolean; playerId?: string; error?: string }>;

  constructor(port: number) {
    this.port = port;
    this.server = net.createServer((socket) => this.handleConnection(socket));
  }

  start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.server.listen(this.port, () => {
        logger.info(`Servidor TCP escutando na porta ${this.port}`);
        this.startKeepAlive();
        resolve();
      });

      this.server.on("error", (err) => {
        logger.error({ err }, "Erro no servidor TCP");
        reject(err);
      });
    });
  }

  stop(): void {
    if (this.keepAliveInterval) {
      clearInterval(this.keepAliveInterval);
    }

    for (const client of this.clients.values()) {
      client.socket.destroy();
    }

    this.server.close();
    logger.info("Servidor TCP parado");
  }

  private handleConnection(socket: net.Socket): void {
    const address = `${socket.remoteAddress}:${socket.remotePort}`;
    logger.info(`Nova conexão de ${address}`);

    let buffer = "";
    let clientId: string | null = null;

    // New nonce per connection: JOIN proves the password without sending it
    const nonce = randomBytes(32).toString("hex");
    socket.write(JSON.stringify({ t: "CHALLENGE", nonce }) + "\n");

    socket.on("data", async (data) => {
      buffer += data.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.trim()) continue;

        try {
          const message = parseClientMessage(line);
          if (!message) {
            logger.warn(`Mensagem inválida de ${address}`);
            socket.write(JSON.stringify({ t: "ERROR", msg: "Mensagem inválida." }) + "\n");
            continue;
          }

          if (message.t === "JOIN") {
            if (this.onJoin) {
              const result = await this.onJoin(socket, message.lobbyId, message.name, message.proof, nonce);
              if (result.success && result.playerId && result.sessionToken) {
                clientId = result.playerId;
                this.clients.set(clientId, {
                  socket,
                  playerId: clientId,
                  playerName: message.name,
                  sessionToken: result.sessionToken,
                  lastPing: Date.now(),
                });
                logger.info(`Cliente ${clientId} (${message.name}) registrado`);
              } else {
                socket.write(JSON.stringify({ t: "ERROR", msg: result.error || "Falha ao entrar na sala" }) + "\n");
                socket.destroy();
              }
            }
          } else if (message.t === "REJOIN") {
            if (this.onRejoin) {
              const result = await this.onRejoin(socket, message.sessionToken);
              if (result.success && result.playerId) {
                clientId = result.playerId;
                
                // Restore from disconnected session
                const session = this.disconnectedSessions.get(message.sessionToken);
                if (session) {
                  this.clients.set(clientId, {
                    socket,
                    playerId: clientId,
                    playerName: session.playerName,
                    sessionToken: message.sessionToken,
                    lastPing: Date.now(),
                  });
                  this.disconnectedSessions.delete(message.sessionToken);
                  logger.info(`Cliente ${clientId} (${session.playerName}) voltou`);
                }
              } else {
                socket.write(JSON.stringify({ t: "ERROR", msg: result.error || "Falha ao voltar à sala" }) + "\n");
                socket.destroy();
              }
            }
          } else if (message.t === "PING") {
            this.send(clientId!, { t: "PONG" });
            if (clientId) {
              const client = this.clients.get(clientId);
              if (client) {
                client.lastPing = Date.now();
              }
            }
          } else {
            if (clientId && this.onMessage) {
              this.onMessage(clientId, message);
            }
          }
        } catch (err) {
          logger.error({ err }, "Falha ao interpretar a mensagem");
        }
      }
    });

    socket.on("close", () => {
      logger.info(`Conexão encerrada: ${address}`);
      if (clientId) {
        const client = this.clients.get(clientId);
        if (client) {
          // Save session for potential reconnection
          this.disconnectedSessions.set(client.sessionToken, {
            playerId: client.playerId,
            playerName: client.playerName,
            sessionToken: client.sessionToken,
            disconnectedAt: Date.now(),
          });
          logger.info(`Sessão salva para ${client.playerName} (${clientId})`);
        }
        
        this.clients.delete(clientId);
        if (this.onDisconnect) {
          this.onDisconnect(clientId);
        }
      }
    });

    socket.on("error", (err) => {
      logger.error({ err }, `Erro no socket de ${address}`);
    });
  }

  send(playerId: string, message: ServerMessage): void {
    const client = this.clients.get(playerId);
    if (client) {
      client.socket.write(JSON.stringify(message) + "\n");
    }
  }

  broadcast(message: ServerMessage, excludeId?: string): void {
    for (const [id, client] of this.clients.entries()) {
      if (id !== excludeId) {
        client.socket.write(JSON.stringify(message) + "\n");
      }
    }
  }

  broadcastState(state: GameState): void {
    // Send personalized state to each player with their hand
    for (const [playerId, client] of this.clients.entries()) {
      const stateMsg = this.buildStateMessage(state, playerId);
      client.socket.write(JSON.stringify(stateMsg) + "\n");
    }
  }

  private buildStateMessage(state: GameState, forPlayerId?: string): StateMessage {
    const players = state.turnOrder.map((id) => {
      const p = state.players[id];
      return {
        id: p.id,
        name: p.name,
        level: p.level,
        power: calculatePower(p),
        handSize: p.hand.length,
        equipped: p.equipped,
        isDead: p.isDead,
        classe: p.classe?.name,
        classeCodigo: p.classe?.id,
        maldicoes: p.maldicoes,
      };
    });

    const baseMsg: StateMessage = {
      t: "STATE",
      rev: state.rev,
      phase: state.phase,
      active: state.activePlayer,
      players,
      fight: state.fight,
      ultimaPorta: state.ultimaPorta,
      turnOrder: state.turnOrder,
      currentTurnIndex: state.currentTurnIndex,
      rodada: state.rodada,
      montes: {
        porta: state.doorsDeck.length,
        tesouro: state.treasuresDeck.length,
        descartePorta: state.doorsDiscard.length,
        descarteTesouro: state.treasuresDiscard.length,
        topoPorta: state.doorsDiscard.at(-1),
        topoTesouro: state.treasuresDiscard.at(-1),
      },
    };

    // Include player's hand if forPlayerId is specified
    if (forPlayerId && state.players[forPlayerId]) {
      baseMsg.yourHand = state.players[forPlayerId].hand;
    }

    return baseMsg;
  }

  private startKeepAlive(): void {
    this.keepAliveInterval = setInterval(() => {
      const now = Date.now();

      // Check connected clients
      for (const [id, client] of this.clients.entries()) {
        // Disconnect if no ping for 30s
        if (now - client.lastPing > 30000) {
          logger.warn(`Cliente ${id} excedeu o tempo limite`);
          client.socket.destroy();
          this.clients.delete(id);
          if (this.onDisconnect) {
            this.onDisconnect(id);
          }
        } else {
          // Send ping
          this.send(id, { t: "PONG" });
        }
      }

      // Clean up expired disconnected sessions
      for (const [token, session] of this.disconnectedSessions.entries()) {
        if (now - session.disconnectedAt > this.sessionTimeout) {
          logger.info(`Sessão expirada para ${session.playerName} (${session.playerId})`);
          this.disconnectedSessions.delete(token);
        }
      }
    }, 10000); // Every 10s
  }

  getClientCount(): number {
    return this.clients.size;
  }

  getClients(): Map<string, ConnectedClient> {
    return this.clients;
  }

  getDisconnectedSession(sessionToken: string): DisconnectedSession | undefined {
    return this.disconnectedSessions.get(sessionToken);
  }

  hasDisconnectedSession(sessionToken: string): boolean {
    return this.disconnectedSessions.has(sessionToken);
  }
}

