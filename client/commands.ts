// ============================================================================
// CLIENT COMMANDS - Command parsing and execution
// ============================================================================

import type { GameClient } from "./net.js";
import { fichaDesenhada, mestreLine, phaseName, type Renderer } from "./render.js";
import { NumberedHand, acoes, describeCard, nextStepHint, type Acao, type Table } from "./hand.js";
import { DEFAULT_HAND_LIMIT, DEFAULT_MAX_LEVEL } from "../shared/types.js";
import type { StateMessage, Card } from "../shared/types.js";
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
  "hab",
  "atrapalhar",
  "passo",
  "help",
  "accept",
  "decline",
  "mod",
  "hand",
  "show",
  "descricao",
  "descrição",
  "desc",
  "play",
  "equip",
  "unequip",
  "levelup",
  "discard",
  "view",
  "inspect",
  "follow",
  "unfollow",
  "ajudar",
];

// Every command works in English or Portuguese: the other name maps to the one dispatched
const APELIDOS: Record<string, string> = {
  ajuda: "help",
  sussurrar: "whisper",
  regras: "rules",
  sair: "quit",
  listar: "list",
  entrar: "join",
  conectar: "connect",
  criar: "create",
  iniciar: "start",
  senha: "password",
  abrir: "open",
  provocar: "provoke",
  saquear: "loot",
  fim: "end",
  encerrar: "end",
  lutar: "fight",
  fugir: "flee",
  aceitar: "accept",
  recusar: "decline",
  ability: "hab",
  hinder: "atrapalhar",
  pass: "passo",
  assist: "ajudar",
  mao: "hand",
  mão: "hand",
  mostrar: "show",
  describe: "descricao",
  jogar: "play",
  equipar: "equip",
  desequipar: "unequip",
  subir: "levelup",
  descartar: "discard",
  ver: "view",
  inspecionar: "inspect",
  seguir: "follow",
  parar: "unfollow",
};

export function canonico(nome: string): string {
  const n = nome.toLowerCase();
  return APELIDOS[n] ?? n;
}

// "end (fim, encerrar)": a command with its other names, for the help
function comApelidos(cmd: string): string {
  const outros = Object.keys(APELIDOS).filter((a) => APELIDOS[a] === cmd);
  return outros.length ? `${cmd} (${outros.join(", ")})` : cmd;
}

const TODOS_OS_NOMES = [...new Set([...ALL_COMMANDS, "connect", ...Object.keys(APELIDOS)])].sort();

// Tab completes the first word only; readline wants [matches, the text matched], and every name when none match
export function completar(linha: string): [string[], string] {
  if (/\s/.test(linha)) return [[], linha];
  const achados = TODOS_OS_NOMES.filter((n) => n.startsWith(linha.toLowerCase()));
  return [achados.length ? achados : TODOS_OS_NOMES, linha];
}

// Set by npm run online for the clients it opens in the browser: connect by itself; the player types the room password
export function conexaoDoAmbiente(env: Record<string, string | undefined>): { ip: string; porta: string } | undefined {
  const [ip, porta] = env.TD_CONECTAR?.split(":") ?? [];
  if (!ip || !porta) return undefined;
  return { ip, porta };
}

// In the browser room there is no other room to look for: a wrong password just asks again
export function pedirSenhaDeNovo(erro: string, salaDireta: boolean): boolean {
  return salaDireta && erro.includes("Senha incorreta");
}

// Reply for a command typed before joining a room: game commands need a room first
export function antesDeEntrar(command: string): string {
  if (ALL_COMMANDS.includes(canonico(command))) {
    return `'${command}' só funciona dentro de uma sala. Entre primeiro com join <código> ou connect <ip> <porta>.`;
  }
  return `Comando desconhecido: ${command}. Tente 'help'.`;
}

export class CommandHandler {
  private client: GameClient;
  private renderer: Renderer;
  private hand = new NumberedHand();
  private myId?: string;
  private currentState?: StateMessage;
  private hintKey?: string; // active player and phase of the last hint

  constructor(client: GameClient, renderer: Renderer) {
    this.client = client;
    this.renderer = renderer;
  }

  setMyId(id: string): void {
    this.myId = id;
  }

  // The hand the game starts (or is rejoined) with: its cards are not announced as new
  setHand(hand: Card[]): void {
    this.hand.set(hand);
  }

  // Shows the hand when my turn starts or ends or new cards arrive, and the
  // Mestre's next-step hint whenever my turn's phase changes
  setState(state: StateMessage): void {
    const prev = this.currentState;
    this.currentState = state;
    const wasMine = !!prev && prev.active === this.myId;
    const isMine = state.active === this.myId;
    const added = state.yourHand ? this.hand.set(state.yourHand) : [];
    // A new opening (not the one already on the table when I joined) shows the card to everyone
    const porta = state.ultimaPorta;
    if (prev && porta && porta.vez !== prev.ultimaPorta?.vez) this.renderer.renderPorta(porta.carta);

    const notes: string[] = [];
    if (isMine && !wasMine) {
      this.hand.renumber();
      notes.push("Sua vez!");
    }
    if (prev && added.length > 0) notes.push(`Cartas novas: ${added.map((c) => c.name).join(", ")}.`);
    if (wasMine && !isMine) notes.push("Seu turno acabou.");
    if (notes.length > 0) this.renderer.renderHand(this.hand.entries(), `${notes.join(" ")} Sua mão:`);

    const key = `${state.active}|${state.phase}`;
    const table = this.table();
    const hint = key !== this.hintKey && table ? nextStepHint(table) : undefined;
    if (hint) console.log(mestreLine(hint));
    this.hintKey = key;
  }

  private table(): Table | undefined {
    if (!this.currentState || !this.myId) return undefined;
    return { state: this.currentState, myId: this.myId, hand: this.hand.entries() };
  }

  // What the action menu lists now; nothing before the first state arrives
  acoes(): Acao[] {
    const table = this.table();
    return table ? acoes(table) : [];
  }

  execute(input: string): boolean {
    const trimmed = input.trim();
    if (!trimmed) return true;

    const parts = trimmed.split(/\s+/);
    const command = canonico(parts[0]);
    const args = parts.slice(1);

    // Check if command exists
    if (!ALL_COMMANDS.includes(command)) {
      const closest = findClosestCommand(command, TODOS_OS_NOMES);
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
        case "start":
          this.client.send({ t: "START" });
          break;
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
            console.log(colorize("Uso: provoke <número da carta>", "yellow"));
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
        case "hab":
          this.cmdHab(args);
          break;
        case "atrapalhar":
          this.cmdAtrapalhar(args);
          break;
        case "passo":
          this.client.send({ t: "ACTION", kind: "PASSO" });
          break;
        // ajudar [oferta]: join another player's fight; the offer is what you ask in return
        case "ajudar":
          this.client.send({ t: "ACTION", kind: "HELP", ...(args.length ? { offer: args.join(" ") } : {}) });
          break;
        case "mod":
          if (args.length === 0) {
            console.log(colorize("Uso: mod <número da carta>", "yellow"));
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
          this.renderer.renderHand(this.hand.entries());
          break;
        case "descricao":
        case "descrição":
        case "desc":
        case "show":
          this.cmdDescribe(args);
          break;
        case "play":
          this.cmdPlay(args);
          break;
        case "equip":
          if (args.length === 0) {
            console.log(colorize("Uso: equip <número da carta>", "yellow"));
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
          this.cmdUnequip(args);
          break;
        case "levelup":
          this.client.send({ t: "ACTION", kind: "LEVELUP" });
          break;
        case "discard":
          this.cmdDiscard(args);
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
      const lista = (cmds: string[]) => cmds.map(comApelidos).join(", ");
      console.log("Os comandos valem em inglês ou em português.");
      console.log("Enter numa linha vazia abre o menu de ações: número ou setas e Enter escolhem.");
      console.log(`Gerais: ${lista(["help", "chat", "whisper", "rules", "status", "quit", "feedback"])}`);
      console.log(`  ${comApelidos("start")}: começa a partida (só quem entrou primeiro na sala)`);
      console.log(`Turno: ${lista(["open", "provoke", "loot", "end"])}`);
      console.log(`Combate: ${lista(["fight", "flee", "accept", "decline", "mod", "passo"])}`);
      console.log(`  ${comApelidos("ajudar")} [oferta]: entra na luta de outro jogador para ajudar; a oferta é o que você pede em troca`);
      console.log(`  ${comApelidos("hab")} [n...] [@jogador]: habilidade da classe (n: cartas a descartar; hab fundo: Patrulheiro)`);
      console.log(`  ${comApelidos("atrapalhar")} <n>: joga uma carta de bônus, ou um monstro da sua mão, a favor do Monstro de outro jogador`);
      console.log("  passo: avisa que você não vai mais agir na janela do combate");
      console.log(`Cartas: ${lista(["hand", "descricao", "show", "play", "equip", "unequip", "levelup", "discard"])}, desc`);
      console.log("  discard <n> [n...]: descarta uma ou mais cartas");
      console.log("  unequip <nome>: tira um item equipado e devolve para a mão (por exemplo: unequip manto)");
      console.log("  descricao <n>: explica a carta [n] da sua mão e como usá-la agora");
      console.log(`Visualização: ${comApelidos("view")} [players|table|hand|feed|all], ${lista(["inspect", "follow", "unfollow"])}`);
      console.log("\nDigite 'help <comando>' para detalhes.");
      console.log();
    } else {
      const cmd = canonico(args[0]);
      console.log(colorize(`\nAjuda de ${comApelidos(cmd)}:`, "bright"));
      console.log("(Ajuda detalhada ainda não implementada)");
      console.log();
    }
  }

  // hab [n...] [@jogador] | hab fundo
  private cmdHab(args: string[]): void {
    if (args.length === 1 && args[0].toLowerCase() === "fundo") {
      this.client.send({ t: "ACTION", kind: "HAB", target: "fundo" });
      return;
    }
    const at = args.filter((a) => a.startsWith("@"));
    const cardIds = this.cardIds(args.filter((a) => !a.startsWith("@")));
    if (!cardIds) return;
    const target = at.map((a) => a.slice(1)).join(" ");
    this.client.send({ t: "ACTION", kind: "HAB", cardIds, ...(target ? { target } : {}) });
  }

  private cmdAtrapalhar(args: string[]): void {
    if (args.length === 0) {
      console.log(colorize("Uso: atrapalhar <número da carta>", "yellow"));
      return;
    }
    const cardId = this.getCardIdFromIndexOrId(args[0]);
    if (!cardId) console.log(colorize(`Carta '${args[0]}' não encontrada na sua mão.`, "red"));
    else this.client.send({ t: "ACTION", kind: "ATRAPALHAR", cardId });
  }

  private cmdDiscard(args: string[]): void {
    if (args.length === 0) {
      console.log(colorize("Uso: discard <número da carta> [número...]", "yellow"));
      return;
    }
    const cardIds = this.cardIds(args);
    if (cardIds) this.client.send({ t: "ACTION", kind: "DISCARD", cardIds });
  }

  // Ids of several hand numbers; null (after printing the error) if one is not in the hand
  private cardIds(args: string[]): string[] | null {
    const ids: string[] = [];
    for (const arg of args) {
      const id = this.getCardIdFromIndexOrId(arg);
      if (!id) {
        console.log(colorize(`Carta '${arg}' não encontrada na sua mão.`, "red"));
        return null;
      }
      ids.push(id);
    }
    return ids;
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
    const section = (title: string, lines: string[]) => {
      console.log(colorize(`\n${title}`, "bright"));
      for (const line of lines) console.log(`  ${line}`);
    };
    console.log(colorize("\n=== Regras do Terminal Dungeon ===", "bright"));
    section("OBJETIVO", [`Ser o primeiro a chegar ao Nível ${DEFAULT_MAX_LEVEL} (padrão da sala).`]);
    section("SEU TURNO, FASE A FASE", [
      "1. Abrir a Porta: open",
      "   Revela uma carta de Porta. Monstro: começa um Combate.",
      "   Maldição ou Evento: o efeito vale na hora para você.",
      "2. Combate: fight, flee, play <n>, mod <n>",
      "3. Procurar Encrenca (se não houve combate): provoke <n>, loot, end",
      "4. Saquear a Sala: loot, end",
      "5. Encerrar o Turno: end",
      "O [MESTRE] avisa o que você pode fazer em cada fase.",
    ]);
    section("PODER E COMBATE", [
      "Poder = Nível + bônus dos itens equipados + bônus de classe.",
      "Poder do Monstro = Nível dele + modificadores.",
      "Você vence se o seu Poder for maior que o do Monstro.",
      "Vencer dá os Níveis escritos na recompensa (\"+2 Níveis\" dá 2)",
      "e os tesouros do Monstro.",
    ]);
    section("CLASSES", [
      "Dez classes: Guerreiro, Cavaleiro, Ladrão, Bardo, Patrulheiro,",
      "Caçador, Mago, Bruxo, Clérigo e Xamã.",
      "A classe é uma carta de Porta. play <n> a coloca em jogo, no seu",
      "turno e fora de combate. Uma classe por jogador: jogar outra troca.",
      "Ao pegar ou trocar de classe, armas e escudos incompatíveis com ela",
      "voltam para a mão, e o Mestre avisa.",
      "hab [n...] [@jogador]: usa a habilidade da classe. Os números são",
      "  as cartas a descartar, quando ela pede. hab fundo: Patrulheiro.",
      "Cada item equipado compatível com a classe dá +1 de Poder (até +3).",
      "descricao <n> mostra a habilidade e os itens compatíveis.",
    ]);
    section("FICHA DE EQUIPAMENTO", [
      "7 espaços: cabeça 1, corpo 1, pés 1, mãos 2, acessórios 2.",
      "Item de duas mãos ocupa as duas mãos.",
      "equip <n> num espaço cheio devolve o item mais fraco para a mão.",
      "Só as mãos têm restrição: arma ou escudo fora da lista da sua",
      "classe não pode ser equipado. Sem classe, qualquer arma serve.",
      "status e view all mostram a ficha e o bônus de classe.",
    ]);
    section("COMBATE: JANELA, D20, DERROTA E MORTE", [
      "Quando o Monstro aparece, abre uma janela de até 20 s para os",
      "outros jogadores. Cada um pode:",
      "  atrapalhar <n>: joga carta de bônus a favor do Monstro, ou um",
      "    monstro da mão, que entra na luta e soma o Nível dele",
      "    (1 monstro extra por luta; quem vence leva o prêmio dos dois);",
      "  ajudar [oferta]: entrar na luta para ajudar (quem ajuda corre o",
      "    mesmo risco);",
      "  hab: usar habilidade de classe (Bardo, Ladrão);",
      "  passo: deixar a luta seguir.",
      "Cada mudança (carta, habilidade, ajuda) reinicia os 20 s e zera",
      "os passos. O fight só resolve quando todos passaram ou o prazo",
      "acabou; antes disso o jogo diz quantos segundos faltam.",
      "Empate de Poder: d20 de cada lado, vence o maior (empate no dado",
      "rola de novo).",
      "Derrota: a fuga é d20 contra o d20 do Monstro (flee). Quem tirar",
      "mais vence; empate rola de novo. Se o Monstro vencer, você",
      "perde Níveis iguais à diferença de Poder (mínimo 1, nunca abaixo",
      "do Nível 1), não ganha Tesouro e não saqueia neste turno.",
      "Morte: se a diferença for maior que o seu Nível, você volta ao",
      "Nível 1 e perde itens equipados, mão e classe (o Cavaleiro mantém",
      "até 2 itens). No seu próximo turno ganha 3 cartas de Tesouro.",
    ]);
    section("INSTANTÂNEOS E MODIFICADORES (só durante um combate)", [
      "play <n>: bônus para quem luta (+2, +3...), ou fuga/vitória",
      "  automática quando a carta diz.",
      "mod <n>: muda o Poder do Monstro (ex.: Monstro -2).",
      "Máximo 1 modificador por Monstro.",
    ]);
    section("PROCURAR ENCRENCA", [
      "provoke <n>: luta contra um Monstro da sua mão.",
      "Se o seu Poder já vence, o combate se resolve sozinho.",
      "Senão, o combate fica aberto: play, mod, hab, fight ou flee.",
    ]);
    section("SAQUEAR", [
      "loot: pega 1 carta de Porta virada para baixo.",
      "Só se você não lutou neste turno.",
    ]);
    section("CARTAS DA MÃO", [
      "equip <n>: equipa um Item a qualquer momento (veja a ficha).",
      "levelup: usa uma carta de subir de nível (sem número).",
      "  Só 1 por turno.",
      "play <n>: joga um Evento no seu turno, fora de combate.",
      "  O efeito vale para você.",
      "play <n> @nome: lança uma Maldição em qualquer jogador,",
      "  a qualquer momento.",
      "discard <n> [n...]: descarta uma ou mais cartas.",
    ]);
    section("LIMITE DA MÃO", [
      `Ao encerrar o turno você fica com no máximo ${DEFAULT_HAND_LIMIT} cartas.`,
      "Com mais, o end avisa quantas sobram: escolha com discard <n> [n...]",
      "ou jogue cartas. Um segundo end descarta sozinho as mais fracas",
      "(item inútil, monstro, evento, item, classe, Subir de Nível).",
      "O excesso vai para o jogador de menor nível",
      "(empate: o próximo na ordem dos turnos).",
      "Se você já é o de menor nível (ou empata), o excesso é descartado.",
    ]);
    section("NÚMEROS DAS CARTAS", [
      "O número [n] no topo da carta não muda enquanto ela fica na mão.",
      "No começo do seu turno a mão é renumerada a partir de 0.",
      "descricao <n>: explica a carta e se dá para usá-la agora.",
    ]);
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
    const itens = me.equipped.reduce((sum, i) => sum + i.bonus, 0);
    const resumo = {
      nome: me.name,
      nivel: me.level,
      poder: me.power,
      itens,
      bonusClasse: me.power - me.level - itens,
      classe: me.classe,
      classeCodigo: me.classeCodigo,
      mao: me.handSize,
      fase: phaseName(this.currentState.phase),
      suaVez: this.currentState.active === this.myId,
      maldicoes: me.maldicoes,
    };
    for (const line of fichaDesenhada(me.equipped, resumo, process.stdout.columns || 80)) console.log(line);
    console.log();
  }

  // unequip <nome>: part of the item's name (case and accents ignored) or its card id
  private cmdUnequip(args: string[]): void {
    if (args.length === 0) {
      console.log(colorize("Uso: unequip <nome do item> (por exemplo: unequip manto)", "yellow"));
      return;
    }
    const equipped = this.currentState?.players.find((p) => p.id === this.myId)?.equipped ?? [];
    const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const wanted = plain(args.join(" "));
    const byId = equipped.find((i) => i.id === args[0]);
    const matches = byId ? [byId] : equipped.filter((i) => plain(i.name).includes(wanted));
    const names = [...new Set(matches.map((i) => i.name))];
    if (names.length === 1) {
      this.client.send({ t: "ACTION", kind: "UNEQUIP", cardId: matches[0].id });
    } else if (names.length === 0) {
      const list = equipped.map((i) => i.name).join(", ") || "nada";
      console.log(colorize(`Nenhum item equipado com '${args.join(" ")}'. Equipado: ${list}.`, "red"));
    } else {
      console.log(colorize(`Mais de um item combina: ${names.join(", ")}. Escreva mais do nome.`, "yellow"));
    }
  }

  // Card id from its hand number or its id; null if it is not in the hand
  private getCardIdFromIndexOrId(idOrIndex: string): string | null {
    return this.hand.find(idOrIndex)?.[1].id ?? null;
  }

  // play <n> [@nome]: a curse needs a target, sent without the '@'
  private cmdPlay(args: string[]): void {
    if (args.length === 0) {
      console.log(colorize("Uso: play <número da carta> [@jogador]", "yellow"));
      return;
    }
    const entry = this.hand.find(args[0]);
    if (!entry) {
      console.log(colorize(`Carta '${args[0]}' não encontrada na sua mão.`, "red"));
      return;
    }
    const [n, card] = entry;
    const target = args.slice(1).join(" ").replace(/^@/, "");
    if (card.type === "curse" && !target) {
      console.log(colorize(`${card.name} é uma Maldição: diga em quem lançar.`, "yellow"));
      const other = this.currentState?.players.find((p) => p.id !== this.myId)?.name ?? "nome";
      console.log(colorize(`Uso: play ${n} @jogador (por exemplo: play ${n} @${other})`, "yellow"));
      return;
    }
    this.client.send({ t: "ACTION", kind: "PLAY", cardId: card.id, ...(target ? { target } : {}) });
  }

  private cmdDescribe(args: string[]): void {
    if (args.length === 0) {
      console.log(colorize("Uso: descricao <número da carta>", "yellow"));
      return;
    }
    const entry = this.hand.find(args[0]);
    if (!entry) {
      console.log(colorize(`Carta '${args[0]}' não encontrada na sua mão.`, "red"));
      return;
    }
    const [, ...lines] = describeCard(entry[1], entry[0], this.table());
    console.log();
    this.renderer.renderCartaGrande(entry[1]);
    for (const line of lines) console.log(line);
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
        this.renderer.renderHand(this.hand.entries());
        break;
      case "feed": {
        const count = args[1] ? parseInt(args[1]) : 10;
        this.renderer.renderFeed(count);
        break;
      }
      case "all":
        this.renderer.renderAll(this.currentState, this.hand.entries(), this.myId);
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

