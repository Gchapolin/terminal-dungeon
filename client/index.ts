// ============================================================================
// CLIENT MAIN - Entry point for client/player
// ============================================================================

import * as readline from "readline";
import { GameClient } from "./net.js";
import { Renderer, eventLine, printAbovePrompt, usarLarguraDaSaida, welcomeHint } from "./render.js";
import { CommandHandler, antesDeEntrar, canonico, completar, conexaoDoAmbiente, pedirSenhaDeNovo } from "./commands.js";
import { ClientDiscovery } from "./discovery.js";
import { MenuDeAcoes } from "./menu.js";
import { Tela, cabeNaTela } from "./tela.js";
import type { Acao } from "./hand.js";
import type {
  WelcomeMessage,
  StateMessage,
  EventMessage,
  ErrorMessage,
  ServerMessage,
} from "../shared/types.js";
import { colorize, hashPassword } from "../shared/utils.js";
import { GAME_VERSION } from "../shared/types.js";

class TerminalDungeonClient {
  private rl: readline.Interface;
  private menu: MenuDeAcoes;
  private tela: Tela;
  private client?: GameClient;
  private renderer: Renderer;
  private commandHandler?: CommandHandler;
  private discovery: ClientDiscovery;
  private myId?: string;
  private connected = false;
  private reconnectAttempts = 0;
  private salaDireta?: { ip: string; porta: string }; // set by npm run online

  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: "> ",
      completer: completar,
    });
    this.tela = new Tela(process.stdout, () => this.commandHandler?.table(), () => this.rl.prompt(true));
    this.menu = new MenuDeAcoes(
      process.stdin,
      process.stdout,
      (acao) => this.depoisDoMenu(acao),
      () => (this.tela.montada() ? this.tela.painel() : undefined)
    );
    process.stdout.on("resize", () => {
      const antes = this.tela.montada();
      this.ajustarTela();
      if (antes && this.tela.montada()) this.tela.montar(); // same screen, new size: set it up again
    });

    this.renderer = new Renderer();
    this.discovery = new ClientDiscovery();

    this.setupCommands();
    this.setupSignalHandlers();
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
      console.error("Exceção não tratada:", err);
      this.shutdown();
      process.exit(1);
    });
  }

  private setupCommands(): void {
    console.log(colorize("\n╔═══════════════════════════════════╗", "cyan"));
    console.log(colorize("║   Terminal Dungeon - Cliente      ║", "cyan"));
    console.log(colorize("╚═══════════════════════════════════╝", "cyan"));
    console.log(`Versão: ${GAME_VERSION}\n`);
    console.log("Comandos:");
    console.log("  list (listar)                    - Lista as salas disponíveis");
    console.log("  join (entrar) <código>           - Entra em uma sala pelo código");
    console.log("  connect (conectar) <ip> <porta>  - Conecta direto ao anfitrião");
    console.log("  help (ajuda)                     - Mostra todos os comandos");
    console.log("  quit (sair)                      - Sair");
    console.log();

    this.rl.prompt();

    this.rl.on("line", async (line) => {
      const trimmed = line.trim();
      if (this.tela.montada()) {
        this.tela.agendar(); // the Enter scrolled the bar under the columns away
        if (trimmed) console.log(colorize(`> ${trimmed}`, "dim")); // what was typed, in the chat
      }
      if (trimmed) return this.rodar(trimmed);
      // Enter on an empty line, once in a room, opens the action menu where that prompt was
      const opcoes = this.rl.terminal ? this.acoes() : [];
      if (!opcoes.length) return this.rl.prompt();
      readline.moveCursor(process.stdout, 0, -1);
      readline.clearScreenDown(process.stdout);
      this.menu.abrir(opcoes);
    });

    this.rl.on("close", () => {
      this.shutdown();
      process.exit(0);
    });
  }

  private async rodar(cmd: string): Promise<void> {
    const shouldContinue = await this.handleCommand(cmd);
    if (!shouldContinue) {
      this.shutdown();
      process.exit(0);
    }
    this.rl.prompt();
  }

  private acoes(): Acao[] {
    return this.connected ? this.commandHandler?.acoes() ?? [] : [];
  }

  // The menu closed: run the action picked as if typed, or leave its start on the prompt to finish
  private depoisDoMenu(acao?: Acao): void {
    if (acao && acao.digitar === undefined) {
      console.log(`> ${acao.comando}`);
      void this.rodar(acao.comando);
      return;
    }
    this.rl.prompt();
    if (acao?.digitar) this.rl.write(acao.digitar);
  }

  private async handleCommand(cmd: string): Promise<boolean> {
    const parts = cmd.split(/\s+/);
    const command = canonico(parts[0]);

    // If connected, delegate to command handler
    if (this.connected && this.commandHandler) {
      return this.commandHandler.execute(cmd);
    }

    // Pre-connection commands
    try {
      switch (command) {
        case "list":
          await this.cmdList();
          break;
        case "join":
          await this.cmdJoin(parts[1]);
          break;
        case "connect":
          await this.cmdConnect(parts[1], parts[2]);
          break;
        case "help":
          this.cmdHelp();
          break;
        case "quit":
          return false;
        default:
          console.log(colorize(antesDeEntrar(command), "yellow"));
      }
    } catch (err) {
      console.log(colorize(`Erro: ${(err as Error).message}`, "red"));
    }

    return true;
  }

  private async cmdList(): Promise<void> {
    console.log(colorize("\nProcurando salas...", "cyan"));

    // Start discovery if not started
    if (!this.discovery) {
      this.discovery = new ClientDiscovery();
      await this.discovery.start();
    }

    // Wait a bit for beacons
    await new Promise((resolve) => setTimeout(resolve, 3000));

    const lobbies = this.discovery.getLobbies();

    if (lobbies.length === 0) {
      console.log(colorize("Nenhuma sala encontrada.", "yellow"));
      console.log();
      console.log(colorize("Dicas para resolver:", "cyan"));
      console.log("  • Verifique se o servidor está rodando e se você está na mesma rede");
      console.log("  • Se o servidor estiver no WSL, o anúncio na rede pode falhar");
      console.log("  • Tente a conexão direta:");
      console.log(colorize("    > connect <ip-do-servidor> <porta>", "bright"));
      console.log(colorize("    Exemplo: connect 192.168.3.3 4000", "dim"));
      console.log();
      return;
    }

    console.log(colorize("\n=== Salas disponíveis ===", "bright"));
    for (const lobby of lobbies) {
      const status =
        lobby.status === "OPEN"
          ? colorize("ABERTA", "green")
          : lobby.status === "IN_GAME"
          ? colorize("EM JOGO", "yellow")
          : colorize("CHEIA", "red");

      console.log(
        `  Código: ${colorize(lobby.code, "bright")} | ${lobby.host}:${lobby.port} | ${lobby.players}/${lobby.maxPlayers} | ${status}`
      );
    }
    console.log();
  }

  private async cmdJoin(code?: string): Promise<void> {
    if (!code) {
      console.log(colorize("Uso: join <código>", "yellow"));
      return;
    }

    // Start discovery if not started
    if (!this.discovery) {
      this.discovery = new ClientDiscovery();
      await this.discovery.start();
    }

    // Find lobby
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const lobby = this.discovery.findLobbyByCode(code);

    if (!lobby) {
      console.log(
        colorize(`Sala ${code} não encontrada. Use 'list' primeiro.`, "red")
      );
      return;
    }

    // Version check
    if (lobby.version !== GAME_VERSION) {
      console.log(
        colorize(
          `Versão incompatível! Servidor: ${lobby.version}, Cliente: ${GAME_VERSION}`,
          "red"
        )
      );
      return;
    }

    // Prompt for name
    const name = await this.prompt("Digite seu nome: ");
    if (!name.trim()) {
      console.log(colorize("O nome é obrigatório.", "yellow"));
      return;
    }

    // Prompt for password (only its hash is kept; the password never goes over the network)
    const passwordHash = await hashPassword(await this.prompt("Digite a senha da sala: "));

    // Connect
    console.log(colorize(`\nConectando a ${lobby.host}:${lobby.port}...`, "cyan"));

    this.client = new GameClient(lobby.host, lobby.port);

    // Save connection info for reconnection
    this.client.setConnectionInfo(lobby.lobbyId, name.trim(), passwordHash);

    this.client.onMessage = (msg) => this.handleServerMessage(msg);
    // The server opens every connection with a CHALLENGE; JOIN must wait for its nonce
    this.client.onChallenge = (nonce) => {
      this.printAsync(() => console.log(colorize("Conectado!", "green")));
      
      // Try REJOIN first if we have a session token, otherwise JOIN
      if (this.reconnectAttempts > 0 && this.client) {
        const rejoinSent = this.client.sendRejoin();
        if (!rejoinSent) {
          // No session token, fallback to JOIN
          this.client!.sendJoin(lobby.lobbyId, name.trim(), passwordHash, nonce);
        }
      } else {
        this.client!.sendJoin(lobby.lobbyId, name.trim(), passwordHash, nonce);
      }
    };
    this.client.onDisconnect = () => {
      this.printAsync(() => console.log(colorize("Desconectado do servidor.", "red")));
      this.connected = false;
      this.reconnectAttempts++;
    };

    try {
      await this.client.connect();
    } catch (err) {
      console.log(
        colorize(`Falha ao conectar: ${(err as Error).message}`, "red")
      );
    }
  }

  private async cmdConnect(ip?: string, portStr?: string, direto = false): Promise<void> {
    if (!ip || !portStr) {
      console.log(colorize("Uso: connect <ip> <porta>", "yellow"));
      console.log(colorize("Exemplo: connect 192.168.1.100 4000", "dim"));
      return;
    }

    const port = parseInt(portStr, 10);
    if (isNaN(port) || port < 1 || port > 65535) {
      console.log(colorize("Número de porta inválido.", "red"));
      return;
    }

    // Prompt for name
    const name = await this.prompt("Digite seu nome: ");
    if (!name.trim()) {
      console.log(colorize("O nome é obrigatório.", "yellow"));
      return;
    }

    // Prompt for password (only its hash is kept; the password never goes over the network)
    const passwordHash = await hashPassword(await this.prompt("Digite a senha da sala: "));

    // Prompt for lobby ID (optional, can use empty string); a connection set up for us skips it
    const lobbyId = direto ? "" : await this.prompt("Digite o ID da sala (Enter para pular): ");

    // Connect
    console.log(colorize(`\nConectando a ${ip}:${port}...`, "cyan"));

    this.client = new GameClient(ip, port);

    const finalLobbyId = lobbyId.trim();
    
    // Save connection info for reconnection
    this.client.setConnectionInfo(finalLobbyId, name.trim(), passwordHash);

    this.client.onMessage = (msg) => this.handleServerMessage(msg);
    // The server opens every connection with a CHALLENGE; JOIN must wait for its nonce
    this.client.onChallenge = (nonce) => {
      this.printAsync(() => console.log(colorize("Conectado!", "green")));
      
      // Try REJOIN first if we have a session token, otherwise JOIN
      if (this.reconnectAttempts > 0 && this.client) {
        const rejoinSent = this.client.sendRejoin();
        if (!rejoinSent) {
          // No session token, fallback to JOIN
          this.client!.sendJoin(finalLobbyId, name.trim(), passwordHash, nonce);
        }
      } else {
        this.client!.sendJoin(finalLobbyId, name.trim(), passwordHash, nonce);
      }
    };
    this.client.onDisconnect = () => {
      this.printAsync(() => console.log(colorize("Desconectado do servidor.", "red")));
      this.connected = false;
      this.reconnectAttempts++;
    };

    try {
      await this.client.connect();
    } catch (err) {
      console.log(
        colorize(`Falha ao conectar: ${(err as Error).message}`, "red")
      );
    }
  }

  private cmdHelp(): void {
    console.log(colorize("\n=== Comandos ===", "bright"));
    console.log("Antes do jogo:");
    console.log("  list (listar)                    - Lista as salas disponíveis");
    console.log("  join (entrar) <código>           - Entra em uma sala pelo código");
    console.log("  connect (conectar) <ip> <porta>  - Conecta direto ao anfitrião (sem descoberta)");
    console.log("  quit (sair)                      - Sair");
    console.log("\nDurante o jogo (Tab completa o comando; vale em inglês ou português):");
    console.log("  Enter na linha vazia - Abre o menu de ações (número ou setas e Enter)");
    console.log("  help           - Mostra a ajuda");
    console.log("  open           - Abre uma porta");
    console.log("  fight          - Resolve o combate");
    console.log("  flee           - Tenta fugir");
    console.log("  end            - Encerra o turno");
    console.log("  hand           - Mostra sua mão");
    console.log("  descricao <n>  - Explica a carta [n] e como usá-la");
    console.log("  view [o quê]   - Mostra o estado do jogo");
    console.log("  chat <msg>     - Chat público");
    console.log("\nDigite 'help <comando>' para detalhes.");
    console.log();
  }

  // Server output arrives while the prompt is on screen
  private printAsync(print: () => void): void {
    if (this.menu.aberto()) this.menu.imprimirPorCima(print, () => this.acoes());
    else printAbovePrompt(this.rl, process.stdout, print);
  }

  private handleServerMessage(msg: ServerMessage): void {
    if (msg.t === "PONG") return; // keep-alive, prints nothing
    this.printAsync(() => this.dispatch(msg));
  }

  private dispatch(msg: ServerMessage): void {
    switch (msg.t) {
      case "WELCOME":
        this.handleWelcome(msg as WelcomeMessage);
        break;
      case "STATE":
        this.handleState(msg as StateMessage);
        break;
      case "EVENT":
        this.handleEvent(msg as EventMessage);
        break;
      case "ERROR":
        this.handleError(msg as ErrorMessage);
        break;
      default:
        console.log(colorize(`Tipo de mensagem desconhecido: ${msg.t}`, "yellow"));
    }
  }

  private handleWelcome(msg: WelcomeMessage): void {
    this.myId = msg.you;
    this.connected = true;

    // Save session token for reconnection
    if (this.client && msg.sessionToken) {
      this.client.setSessionToken(msg.sessionToken);
    }

    this.commandHandler = new CommandHandler(this.client!, this.renderer);
    this.commandHandler.setMyId(msg.you);
    this.commandHandler.setHand(msg.state.players[msg.you]?.hand ?? []);

    console.log(colorize("\n✓ Bem-vindo ao jogo!", "green"));
    console.log(`Seu ID: ${msg.you}`);
    console.log(`Nível máximo: ${msg.manifest.maxLevel}`);
    console.log(
      `Baralhos: ${msg.decks.doors.name} + ${msg.decks.treasures.name}`
    );
    console.log();
    console.log(colorize(welcomeHint(msg.state.phase), "cyan"));
    console.log();
  }

  private handleState(msg: StateMessage): void {
    this.ajustarTela(msg.phase); // first, so what the new state prints lands in the chat
    // Also updates my hand and prints the automatic hand and hints
    this.commandHandler?.setState(msg);
    this.renderer.updateState(msg);
    this.tela.agendar();
  }

  // The split screen goes up once the game starts on a big enough terminal, and down if it shrinks
  private ajustarTela(fase = this.commandHandler?.table()?.state.phase): void {
    const out = process.stdout;
    const quer = !!fase && fase !== "LOBBY" && !!out.isTTY && cabeNaTela(out.columns || 0, out.rows || 0);
    if (quer === this.tela.montada()) return;
    this.renderer.semArte = quer;
    usarLarguraDaSaida(quer ? () => this.tela.larguraDoChat() : undefined);
    if (quer) this.tela.montar();
    else this.tela.desmontar();
  }

  private handleEvent(msg: EventMessage): void {
    // Replace @you with actual name
    let event = msg.msg;
    if (this.myId) {
      const me = this.commandHandler?.["currentState"]?.players.find(
        (p) => p.id === this.myId
      );
      if (me) {
        event = event.replace("@you", `@${me.name}`);
      }
    }

    this.renderer.addEvent(event);

    // Always print events to console (unless in follow mode)
    if (this.renderer.getFollowMode() !== "feed") {
      console.log(eventLine(event));
    }
  }

  private handleError(msg: ErrorMessage): void {
    console.log(colorize(`[ERRO] ${msg.msg}`, "red"));

    // Handle session expiration - clear token and try JOIN on next attempt
    if (msg.msg.includes("Sessão não encontrada") || msg.msg.includes("expirada")) {
      console.log(colorize("Sessão expirada; a próxima reconexão fará um novo login...", "yellow"));
      if (this.client) {
        this.client.clearSession();
      }
      return;
    }

    // Disable reconnect for fatal errors
    const fatalErrors = [
      "A sala está cheia",
      "o jogo já começou",
      "Senha incorreta",
      "A sala não existe",
    ];

    if (fatalErrors.some((err) => msg.msg.includes(err))) {
      const sala = this.salaDireta;
      if (sala && pedirSenhaDeNovo(msg.msg, true)) {
        this.client?.disableReconnect();
        this.client?.disconnect();
        console.log(colorize("Tente de novo.", "yellow"));
        void this.cmdConnect(sala.ip, sala.porta, true);
        return;
      }
      console.log(
        colorize(
          "\nAtenção: não é possível reconectar. Use 'list' para achar outra sala ou 'quit' para sair.",
          "yellow"
        )
      );
      if (this.client) {
        this.client.disableReconnect();
        this.client.disconnect();
      }
      this.connected = false;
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
    this.tela.desmontar();
    console.log(colorize("\nAté logo!", "cyan"));
    if (this.client) {
      this.client.disconnect();
    }
    if (this.discovery) {
      this.discovery.stop();
    }
    this.rl.close();
  }

  async start(): Promise<void> {
    // Opened by npm run online (in the browser): go straight to the room, asking the name and its password; no room search
    this.salaDireta = conexaoDoAmbiente(process.env);
    if (this.salaDireta) {
      await this.cmdConnect(this.salaDireta.ip, this.salaDireta.porta, true).catch((err) =>
        console.log(colorize(`Erro: ${(err as Error).message}`, "red"))
      );
      return;
    }
    try {
      await this.discovery.start();
    } catch (err) {
      console.log(
        colorize(
          `Falha ao iniciar a descoberta: ${(err as Error).message}`,
          "red"
        )
      );
    }
  }
}

// Start client
const client = new TerminalDungeonClient();
client.start();

