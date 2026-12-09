// ============================================================================
// SERVER MAIN - Entry point for server/host
// ============================================================================

import * as readline from "readline";
import * as net from "net";
import { Lobby, avisoDeEntrada, lobbyIdAccepted } from "./lobby.js";
import { Game } from "./game.js";
import { GameServer, playerView } from "./net.js";
import { mensagensDoResultado } from "./entrega.js";
import { DiscoveryBeacon } from "./discovery.js";
import { loadDecksFromDir, mergeDecks } from "../shared/deck-loader.js";
import type { LoadedDeck } from "../shared/deck-loader.js";
import {
  generateLobbyCode,
  generateLobbyId,
  generateSessionToken,
  hashPassword,
  colorize,
} from "../shared/utils.js";
import {
  getNetworkInfo,
  getPortForwardCommand,
} from "../shared/env-utils.js";
import { TCP_BASE_PORT } from "../shared/types.js";
import { findAvailablePortSmart } from "../shared/port-utils.js";
import type { ClientMessage, ActionMessage, WelcomeMessage } from "../shared/types.js";
import pino from "pino";

const logger = pino({ transport: { target: "pino-pretty" } });

class ServerHost {
  private lobby?: Lobby;
  private game?: Game;
  private server?: GameServer;
  private beacon?: DiscoveryBeacon;
  private doorDecks: Map<string, LoadedDeck> = new Map();
  private treasureDecks: Map<string, LoadedDeck> = new Map();
  private rl: readline.Interface;

  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: "> ",
    });

    this.loadDecks();
    this.setupCommands();
    this.setupSignalHandlers();

    // npm run online starts the server with the room already made
    const { TD_SALA, TD_SENHA } = process.env;
    if (TD_SALA && TD_SENHA) {
      this.cmdCreate(TD_SALA, TD_SENHA).catch((err) =>
        console.log(colorize(`Erro: ${(err as Error).message}`, "red"))
      );
    }
  }

  private setupSignalHandlers(): void {
    // Handle Ctrl+C (SIGINT)
    process.on("SIGINT", () => {
      console.log(); // New line after ^C
      console.log(colorize("\nSIGINT recebido (Ctrl+C)", "yellow"));
      this.shutdown();
      process.exit(0);
    });

    // Handle kill/terminate signals (SIGTERM)
    process.on("SIGTERM", () => {
      console.log(colorize("\nSIGTERM recebido", "yellow"));
      this.shutdown();
      process.exit(0);
    });

    // Handle uncaught exceptions
    process.on("uncaughtException", (err) => {
      logger.error({ err }, "Exceção não tratada");
      this.shutdown();
      process.exit(1);
    });
  }

  private loadDecks(): void {
    logger.info("Carregando baralhos...");
    this.doorDecks = loadDecksFromDir("./decks/doors", "doors");
    this.treasureDecks = loadDecksFromDir("./decks/treasures", "treasures");
    logger.info(
      `Baralhos carregados: ${this.doorDecks.size} de Porta, ${this.treasureDecks.size} de Tesouro`
    );
  }

  private setupCommands(): void {
    console.log(colorize("\n=== Terminal Dungeon - Servidor ===\n", "cyan"));
    console.log("Comandos:");
    console.log("  create <nome>           - Cria uma sala");
    console.log("  list-decks              - Lista os baralhos disponíveis");
    console.log("  show-decks              - Mostra os baralhos selecionados");
    console.log("  add-deck <tipo> <id>    - Adiciona um baralho à seleção");
    console.log("  remove-deck <tipo> <id> - Remove um baralho da seleção");
    console.log("  clear-decks <tipo>      - Remove todos os baralhos de um tipo");
    console.log("  start                   - Inicia o jogo");
    console.log("  status                  - Mostra o status da sala");
    console.log("  quit                    - Encerra o servidor");
    console.log();

    this.rl.prompt();

    this.rl.on("line", async (line) => {
      const trimmed = line.trim();
      if (!trimmed) {
        this.rl.prompt();
        return;
      }

      await this.handleCommand(trimmed);
      this.rl.prompt();
    });

    this.rl.on("close", () => {
      this.shutdown();
      process.exit(0);
    });
  }

  private async handleCommand(cmd: string): Promise<void> {
    const parts = cmd.split(/\s+/);
    const command = parts[0].toLowerCase();

    try {
      switch (command) {
        case "create":
          await this.cmdCreate(parts.slice(1).join(" "));
          break;
        case "list-decks":
          this.cmdListDecks();
          break;
        case "show-decks":
          this.cmdShowDecks();
          break;
        case "add-deck":
          this.cmdAddDeck(parts[1], parts[2]);
          break;
        case "remove-deck":
          this.cmdRemoveDeck(parts[1], parts[2]);
          break;
        case "clear-decks":
          this.cmdClearDecks(parts[1]);
          break;
        case "start": {
          const erro = this.cmdStart();
          if (erro) console.log(colorize(erro, "yellow"));
          break;
        }
        case "status":
          this.cmdStatus();
          break;
        case "quit":
          this.shutdown();
          process.exit(0);
          break;
        default:
          console.log(colorize(`Comando desconhecido: ${command}`, "red"));
      }
    } catch (err) {
      console.log(colorize(`Erro: ${(err as Error).message}`, "red"));
    }
  }

  private async cmdCreate(name: string, senha?: string): Promise<void> {
    if (this.lobby) {
      console.log(colorize("A sala já existe.", "yellow"));
      return;
    }

    if (!name) {
      console.log(colorize("Uso: create <nome>", "yellow"));
      return;
    }

    // Prompt for password
    const password = senha ?? (await this.prompt("Defina a senha da sala: "));
    const passwordHash = await hashPassword(password);

    const lobbyId = generateLobbyId();
    const code = generateLobbyCode();
    const hostId = "p0"; // Host is player 0

    this.lobby = new Lobby(lobbyId, code, hostId, name, passwordHash, {
      doors: [...this.doorDecks.keys()],
      treasures: [...this.treasureDecks.keys()],
    });

    // Find available TCP port (try base port first, then search)
    console.log(colorize("Procurando uma porta disponível...", "dim"));
    const port = await findAvailablePortSmart(TCP_BASE_PORT);
    console.log(colorize(`Usando a porta ${port}`, "dim"));

    // Start TCP server
    this.server = new GameServer(port);
    this.server.onMessage = (playerId, msg) => this.handleClientMessage(playerId, msg);
    this.server.onJoin = async (socket, lobbyId, name, proof, nonce) => this.handleJoin(socket, lobbyId, name, proof, nonce);
    this.server.onRejoin = async (socket, sessionToken) => this.handleRejoin(socket, sessionToken);
    try {
      await this.server.start();
    } catch (err) {
      // Undo the half-created lobby so `create` can be tried again
      this.lobby = undefined;
      this.server = undefined;
      throw err;
    }

    // Get network information
    const netInfo = getNetworkInfo();

    // Start UDP beacon with recommended IP
    this.beacon = new DiscoveryBeacon({
      lobbyId,
      code,
      host: netInfo.recommendedIP,
      port,
      maxPlayers: 6,
      decks: this.lobby.selectedDecks,
    });
    this.beacon.start();

    console.log(colorize(`\n✓ Sala criada!`, "green"));
    console.log(`  Código: ${colorize(code, "bright")}`);
    console.log(`  ID da sala: ${lobbyId}`);
    console.log(`  Porta: ${port}`);

    // Show IP information based on environment
    if (netInfo.isWSL) {
      console.log(colorize("\nAtenção: WSL DETECTADO - é preciso configurar a rede local (LAN)!", "yellow"));
      console.log(`  IP interno do WSL: ${colorize(netInfo.wslInternalIP || "desconhecido", "dim")}`);

      if (netInfo.windowsHostIP) {
        console.log(`  IP do Windows: ${colorize(netInfo.windowsHostIP, "bright")} ${colorize("(detectado automaticamente ✓)", "green")}`);
        console.log();
        console.log(colorize("Os jogadores devem se conectar com:", "cyan"));
        console.log(`   ${colorize(`connect ${netInfo.windowsHostIP} ${port}`, "green")}`);
        console.log();
        console.log(colorize("Redirecionamento de porta necessário:", "yellow"));
        if (netInfo.wslInternalIP) {
          const cmd = getPortForwardCommand(netInfo.wslInternalIP, port);
          console.log(colorize("   Execute no PowerShell como Administrador:", "dim"));
          console.log(`   ${colorize(cmd.powershell, "bright")}`);
          console.log();
          console.log(colorize("   E libere a porta no firewall:", "dim"));
          console.log(`   ${colorize(`netsh advfirewall firewall add rule name="Terminal Dungeon" dir=in action=allow protocol=TCP localport=${port}`, "bright")}`);
        }
      } else {
        console.log(colorize("   Atenção: não foi possível detectar o IP do Windows", "yellow"));
        console.log();
        console.log(colorize("Passo 1: descubra o endereço IP do Windows", "cyan"));
        console.log(colorize("   Execute no PowerShell do Windows:", "dim"));
        console.log(`   ${colorize("ipconfig", "bright")}`);
        console.log(colorize("   Procure 'Endereço IPv4' (ou 'IPv4 Address') no seu adaptador de rede", "dim"));
        console.log();
        console.log(colorize("Passo 2: configure o redirecionamento de porta", "cyan"));
        if (netInfo.wslInternalIP) {
          const cmd = getPortForwardCommand(netInfo.wslInternalIP, port);
          console.log(colorize("   Execute no PowerShell como Administrador:", "dim"));
          console.log(`   ${colorize(cmd.powershell, "bright")}`);
        }
        console.log();
        console.log(colorize("Passo 3: libere a porta no firewall", "cyan"));
        console.log(colorize("   Execute no PowerShell como Administrador:", "dim"));
        console.log(`   ${colorize(`netsh advfirewall firewall add rule name="Terminal Dungeon" dir=in action=allow protocol=TCP localport=${port}`, "bright")}`);
      }
      console.log();
      console.log(colorize("MAIS FÁCIL: rode o servidor direto no PowerShell do Windows", "cyan"));
      console.log(colorize("   cd C:\\caminho\\para\\terminal-dungeon", "dim"));
      console.log(colorize("   npm run server", "dim"));
      console.log(colorize("   (Sem precisar redirecionar portas!)", "dim"));
    } else {
      console.log(`  IP do servidor: ${colorize(netInfo.recommendedIP, "bright")}`);
    }
    console.log();
  }

  // Returns why the game could not start, or nothing when it started
  private cmdStart(): string | undefined {
    if (!this.lobby) return "Nenhuma sala criada.";
    if (this.game) return "O jogo já começou.";

    // Count real players (excluding p0 host)
    const realPlayerCount = this.lobby.players.size - 1; // -1 for p0

    if (realPlayerCount < 1 || realPlayerCount > 6) {
      return `Não é possível iniciar. São necessários de 1 a 6 jogadores. Agora: ${realPlayerCount} (sem contar o anfitrião)`;
    }

    // Load and merge selected decks
    const selectedDoorDecks: LoadedDeck[] = [];
    for (const deckId of this.lobby.selectedDecks.doors) {
      const deck = this.doorDecks.get(deckId);
      if (!deck) return `Baralho de Porta '${deckId}' não encontrado.`;
      selectedDoorDecks.push(deck);
    }

    const selectedTreasureDecks: LoadedDeck[] = [];
    for (const deckId of this.lobby.selectedDecks.treasures) {
      const deck = this.treasureDecks.get(deckId);
      if (!deck) return `Baralho de Tesouro '${deckId}' não encontrado.`;
      selectedTreasureDecks.push(deck);
    }

    // Merge multiple decks into one
    const doorDeck = mergeDecks(selectedDoorDecks);
    const treasureDeck = mergeDecks(selectedTreasureDecks);

    // Create game (exclude p0 host from actual gameplay)
    const allPlayerIds = Array.from(this.lobby.players.keys());
    const playerIds = allPlayerIds.filter(id => id !== "p0");
    const playerNames = new Map(
      Array.from(this.lobby.players.values())
        .filter(p => p.id !== "p0")
        .map((p) => [p.id, p.name])
    );

    this.game = new Game(
      playerIds,
      playerNames,
      doorDeck,
      treasureDeck,
      this.lobby.manifest
    );

    this.lobby.inGame = true;
    this.beacon?.updateStatus("IN_GAME");

    console.log(colorize("\n✓ Jogo iniciado!", "green"));
    console.log(`Jogadores: ${playerIds.length}`);
    console.log(`Primeiro turno: ${playerNames.get(playerIds[0])}`);
    console.log();

    // Broadcast WELCOME to all clients (excluding p0 host)
    for (const [id, player] of this.lobby.players) {
      // Skip p0 host
      if (id === "p0") continue;

      // Get sessionToken from connected client
      const connectedClient = this.server?.getClients().get(id);
      const sessionToken = connectedClient?.sessionToken || generateSessionToken();

      this.server?.send(id, {
        t: "WELCOME",
        you: id,
        sessionToken,
        state: playerView(this.game.state, id),
        decks: {
          doors: doorDeck.definition,
          treasures: treasureDeck.definition,
        },
        manifest: this.lobby.manifest,
      });
    }

    // Broadcast initial state
    this.server?.broadcastState(this.game.state);
  }

  private cmdStatus(): void {
    if (!this.lobby) {
      console.log(colorize("Nenhuma sala criada.", "yellow"));
      return;
    }

    console.log(colorize("\n=== Status da sala ===", "cyan"));
    console.log(`Código: ${this.lobby.code}`);
    console.log(`Jogadores: ${this.lobby.players.size}/${this.lobby.maxPlayers}`);
    for (const player of this.lobby.players.values()) {
      console.log(`  - ${player.name} (${player.id})`);
    }
    console.log(`Em jogo: ${this.lobby.inGame ? "Sim" : "Não"}`);
    console.log();
  }

  private cmdListDecks(): void {
    console.log(colorize("\n=== Baralhos disponíveis ===", "cyan"));

    console.log(colorize("\nBaralhos de Porta:", "bright"));
    if (this.doorDecks.size === 0) {
      console.log("  Nenhum baralho de Porta carregado.");
    } else {
      for (const [id, deck] of this.doorDecks) {
        console.log(
          `  ${colorize(id, "bright")} - ${deck.definition.name} (${deck.cards.length} cartas)`
        );
      }
    }

    console.log(colorize("\nBaralhos de Tesouro:", "bright"));
    if (this.treasureDecks.size === 0) {
      console.log("  Nenhum baralho de Tesouro carregado.");
    } else {
      for (const [id, deck] of this.treasureDecks) {
        console.log(
          `  ${colorize(id, "bright")} - ${deck.definition.name} (${deck.cards.length} cartas)`
        );
      }
    }
    console.log();
  }

  private cmdShowDecks(): void {
    if (!this.lobby) {
      console.log(colorize("Nenhuma sala criada.", "yellow"));
      return;
    }

    console.log(colorize("\n=== Baralhos selecionados ===", "cyan"));

    console.log(colorize("\nPortas:", "bright"));
    if (this.lobby.selectedDecks.doors.length === 0) {
      console.log("  Nenhum selecionado");
    } else {
      for (const deckId of this.lobby.selectedDecks.doors) {
        const deck = this.doorDecks.get(deckId);
        const name = deck ? deck.definition.name : "Desconhecido";
        console.log(`  ${colorize(deckId, "green")} - ${name}`);
      }
    }

    console.log(colorize("\nTesouros:", "bright"));
    if (this.lobby.selectedDecks.treasures.length === 0) {
      console.log("  Nenhum selecionado");
    } else {
      for (const deckId of this.lobby.selectedDecks.treasures) {
        const deck = this.treasureDecks.get(deckId);
        const name = deck ? deck.definition.name : "Desconhecido";
        console.log(`  ${colorize(deckId, "green")} - ${name}`);
      }
    }
    console.log();
  }

  private cmdAddDeck(kind?: string, deckId?: string): void {
    if (!this.lobby) {
      console.log(colorize("Nenhuma sala criada.", "yellow"));
      return;
    }

    if (this.lobby.inGame) {
      console.log(
        colorize("Não é possível alterar os baralhos depois que o jogo começou.", "yellow")
      );
      return;
    }

    if (!kind || !deckId) {
      console.log(colorize("Uso: add-deck <doors|treasures> <id-do-baralho>", "yellow"));
      return;
    }

    if (kind !== "doors" && kind !== "treasures") {
      console.log(
        colorize("O tipo deve ser 'doors' ou 'treasures'.", "yellow")
      );
      return;
    }

    // Check if deck exists
    const decks = kind === "doors" ? this.doorDecks : this.treasureDecks;
    if (!decks.has(deckId)) {
      console.log(colorize(`Baralho '${deckId}' não encontrado.`, "red"));
      console.log(`Use 'list-decks' para ver os baralhos disponíveis.`);
      return;
    }

    this.lobby.addDeck(kind, deckId);
    console.log(colorize(`✓ Baralho adicionado (${kind}): ${deckId}`, "green"));
  }

  private cmdRemoveDeck(kind?: string, deckId?: string): void {
    if (!this.lobby) {
      console.log(colorize("Nenhuma sala criada.", "yellow"));
      return;
    }

    if (this.lobby.inGame) {
      console.log(
        colorize("Não é possível alterar os baralhos depois que o jogo começou.", "yellow")
      );
      return;
    }

    if (!kind || !deckId) {
      console.log(
        colorize("Uso: remove-deck <doors|treasures> <id-do-baralho>", "yellow")
      );
      return;
    }

    if (kind !== "doors" && kind !== "treasures") {
      console.log(
        colorize("O tipo deve ser 'doors' ou 'treasures'.", "yellow")
      );
      return;
    }

    this.lobby.removeDeck(kind, deckId);
    console.log(colorize(`✓ Baralho removido (${kind}): ${deckId}`, "green"));
  }

  private cmdClearDecks(kind?: string): void {
    if (!this.lobby) {
      console.log(colorize("Nenhuma sala criada.", "yellow"));
      return;
    }

    if (this.lobby.inGame) {
      console.log(
        colorize("Não é possível alterar os baralhos depois que o jogo começou.", "yellow")
      );
      return;
    }

    if (!kind) {
      console.log(colorize("Uso: clear-decks <doors|treasures>", "yellow"));
      return;
    }

    if (kind !== "doors" && kind !== "treasures") {
      console.log(
        colorize("O tipo deve ser 'doors' ou 'treasures'.", "yellow")
      );
      return;
    }

    this.lobby.clearDecks(kind);
    console.log(colorize(`✓ Todos os baralhos removidos (${kind})`, "green"));
  }

  private async handleJoin(
    socket: net.Socket,
    lobbyId: string,
    name: string,
    proof: string,
    nonce: string
  ): Promise<{ success: boolean; playerId?: string; error?: string; sessionToken?: string }> {
    // Check if lobby exists
    if (!this.lobby) {
      return { success: false, error: "A sala não existe" };
    }

    // Verify lobby ID
    if (!lobbyIdAccepted(this.lobby.lobbyId, lobbyId)) {
      return { success: false, error: "ID de sala inválido" };
    }

    // Check if player with same name already exists
    let playerId: string | undefined;
    let existingPlayerId: string | undefined;
    
    for (const [id, player] of this.lobby.players) {
      if (player.name === name) {
        existingPlayerId = id;
        break;
      }
    }

    if (existingPlayerId) {
      // Player with same name exists - check if they're disconnected
      const isConnected = this.server?.getClients().has(existingPlayerId);
      
      if (isConnected) {
        // Player is still connected - reject duplicate name
        return { success: false, error: "Já existe um jogador com esse nome na sala" };
      }
      
      // Player is disconnected - reuse their ID (replace ghost player)
      playerId = existingPlayerId;
      logger.info(`Jogador ${name} voltando como ${playerId} (substitui o jogador desconectado)`);
    } else {
      // New player - generate new ID
      playerId = `p${this.lobby.players.size}`;
    }

    // Verify password
    try {
      const passwordValid = await this.lobby.verifyPassword(proof, nonce, socket.remoteAddress ?? "");
      if (!passwordValid) {
        return { success: false, error: "Senha incorreta" };
      }
    } catch (err) {
      return { success: false, error: (err as Error).message };
    }

    // Add or update player in lobby
    if (!existingPlayerId) {
      const added = this.lobby.addPlayer(playerId, name);
      if (!added) {
        return { success: false, error: "A sala está cheia ou o jogo já começou" };
      }
      logger.info(`Jogador ${name} (${playerId}) entrou na sala ${this.lobby.code}`);
    } else {
      // Player already exists, just update the name (in case it changed)
      logger.info(`Jogador ${name} (${playerId}) reconectou à sala ${this.lobby.code}`);
    }

    // Generate unique session token
    const sessionToken = generateSessionToken();

    // Update beacon with player count (only if new player)
    if (this.beacon && !existingPlayerId) {
      this.beacon.updatePlayerCount(this.lobby.players.size);
    }

    // Send WELCOME message
    // If game hasn't started, send a lobby state. If game started, send actual game state
    if (this.game) {
      // Game already started - send actual game state
      socket.write(JSON.stringify({
        t: "WELCOME",
        you: playerId,
        sessionToken,
        state: playerView(this.game.state, playerId),
        decks: {
          doors: this.game.doorsDeck.definition,
          treasures: this.game.treasuresDeck.definition,
        },
        manifest: this.lobby.manifest,
      } as WelcomeMessage) + "\n");
    } else {
      // Game not started - send minimal lobby state
      socket.write(JSON.stringify({
        t: "WELCOME",
        you: playerId,
        sessionToken,
        state: this.createLobbyState(),
        decks: {
          doors: { kind: "doors" as const, id: "lobby", name: "Aguardando o jogo...", version: 1, language: "en", cards: [] },
          treasures: { kind: "treasures" as const, id: "lobby", name: "Aguardando o jogo...", version: 1, language: "en", cards: [] },
        },
        manifest: this.lobby.manifest,
      } as WelcomeMessage) + "\n");

      // Who is at the table and who starts; the newcomer is not registered yet, so it gets its copy directly
      const aviso = { t: "EVENT" as const, msg: avisoDeEntrada(this.lobby, name) };
      this.server?.broadcast(aviso);
      socket.write(JSON.stringify(aviso) + "\n");
    }

    return { success: true, playerId, sessionToken };
  }

  private async handleRejoin(
    socket: net.Socket,
    sessionToken: string
  ): Promise<{ success: boolean; playerId?: string; error?: string }> {
    // Check if lobby exists
    if (!this.lobby) {
      return { success: false, error: "A sala não existe" };
    }

    // Check if server has the disconnected session
    if (!this.server?.hasDisconnectedSession(sessionToken)) {
      return { success: false, error: "Sessão não encontrada ou expirada" };
    }

    const session = this.server.getDisconnectedSession(sessionToken);
    if (!session) {
      return { success: false, error: "Sessão não encontrada" };
    }

    logger.info(`Jogador ${session.playerName} (${session.playerId}) voltando à sala ${this.lobby.code}`);

    // Send WELCOME message with restored state
    if (this.game) {
      // Game already started - send actual game state
      socket.write(JSON.stringify({
        t: "WELCOME",
        you: session.playerId,
        sessionToken,
        state: playerView(this.game.state, session.playerId),
        decks: {
          doors: this.game.doorsDeck.definition,
          treasures: this.game.treasuresDeck.definition,
        },
        manifest: this.lobby.manifest,
      } as WelcomeMessage) + "\n");
    } else {
      // Game not started - send minimal lobby state
      socket.write(JSON.stringify({
        t: "WELCOME",
        you: session.playerId,
        sessionToken,
        state: this.createLobbyState(),
        decks: {
          doors: { kind: "doors" as const, id: "lobby", name: "Aguardando o jogo...", version: 1, language: "en", cards: [] },
          treasures: { kind: "treasures" as const, id: "lobby", name: "Aguardando o jogo...", version: 1, language: "en", cards: [] },
        },
        manifest: this.lobby.manifest,
      } as WelcomeMessage) + "\n");
    }

    return { success: true, playerId: session.playerId };
  }

  private createLobbyState(): any {
    // Create a minimal game state for lobby waiting room
    const players: Record<string, any> = {};
    for (const [id, player] of this.lobby!.players) {
      players[id] = {
        id,
        name: player.name,
        level: 1,
        hand: [],
        equipped: [],
        isDead: false,
      };
    }

    return {
      rev: 0,
      phase: "LOBBY" as any,
      activePlayer: this.lobby!.hostId,
      players,
      turnOrder: Array.from(this.lobby!.players.keys()),
      currentTurnIndex: 0,
      doorsDeck: [],
      treasuresDeck: [],
      doorsDiscard: [],
      treasuresDiscard: [],
      maxLevel: this.lobby!.manifest.maxLevel,
      foughtThisTurn: false,
    };
  }

  private handleClientMessage(playerId: string, msg: ClientMessage): void {
    if (msg.t === "CHAT") {
      // Broadcast chat
      const player = this.lobby?.players.get(playerId);
      if (player) {
        this.server?.broadcast({
          t: "EVENT",
          msg: `[${player.name}]: ${msg.msg}`,
        });
      }
    } else if (msg.t === "WHISPER") {
      // Send whisper to target
      // The client sends the player's name ("@Bia"), not the id
      const player = this.lobby?.players.get(playerId);
      const targetId = this.lobby?.findPlayerId(msg.to);
      if (player && targetId) {
        this.server?.send(targetId, {
          t: "EVENT",
          msg: `[Sussurro de ${player.name}]: ${msg.msg}`,
        });
      } else if (player) {
        this.server?.send(playerId, { t: "ERROR", msg: `Jogador ${msg.to} não encontrado.` });
      }
    } else if (msg.t === "ACTION") {
      this.handleAction(playerId, msg);
    } else if (msg.t === "START") {
      const lider = this.lobby?.lider();
      const erro =
        playerId !== lider
          ? `Só @${this.lobby?.players.get(lider ?? "")?.name}, que entrou primeiro, pode iniciar a partida.`
          : this.cmdStart();
      if (erro) this.server?.send(playerId, { t: "ERROR", msg: erro });
    }
  }

  private handleAction(playerId: string, msg: ActionMessage): void {
    if (!this.game) {
      this.server?.send(playerId, {
        t: "ERROR",
        msg: "O jogo ainda não começou.",
      });
      return;
    }

    const result = this.game.processAction({
      playerId,
      kind: msg.kind,
      cardId: msg.cardId,
      target: msg.target,
      offer: msg.offer,
      value: msg.value,
      cardIds: msg.cardIds,
    });

    if (!result.success) {
      this.server?.send(playerId, {
        t: "ERROR",
        msg: result.error || "A ação falhou.",
      });
    }

    // Public events go to everyone; private ones only to who acted
    const { publicas, privadas } = mensagensDoResultado(
      result,
      this.lobby?.players.get(playerId)?.name ?? playerId
    );
    for (const msg of publicas) this.server?.broadcast({ t: "EVENT", msg });
    for (const msg of privadas) this.server?.send(playerId, { t: "EVENT", msg });

    // Broadcast state if changed
    if (result.stateChanged) {
      this.server?.broadcastState(this.game.state);
    }
  }

  private prompt(question: string): Promise<string> {
    return new Promise((resolve) => {
      this.rl.question(question, (answer) => {
        resolve(answer);
      });
    });
  }

  private shutdown(): void {
    console.log(colorize("\nEncerrando...", "yellow"));
    this.beacon?.stop();
    this.server?.stop();
  }
}

// Start server
const server = new ServerHost();

