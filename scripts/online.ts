// ============================================================================
// ONLINE - one command for a game in the browser: the server with the room already made,
// ttyd serving the game client as a web page, and a Cloudflare quick tunnel giving it a public link.
// Needs ttyd and cloudflared installed (brew install ttyd cloudflared).
// ============================================================================

import { spawn, type ChildProcess } from "child_process";
import { randomBytes } from "crypto";
import { pathToFileURL } from "url";
import type { Readable } from "stream";

const PORTA_WEB = 7681;

export function linkDoTunel(texto: string): string | undefined {
  return /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(texto)?.[0];
}

export function portaDoServidor(texto: string): string | undefined {
  return /Usando a porta (\d+)/.exec(texto)?.[1];
}

// No browser login (-c): Safari and every iPhone/iPad browser never send it on ttyd's game connection, so ttyd refuses them.
// The room password, asked by the game itself, keeps the room closed.
export function ttydDaSala(local: string, portaDoJogo: string): { args: string[]; env: Record<string, string> } {
  return {
    args: ["-W", "-i", local, "-m", "6", "-p", String(PORTA_WEB), "node", "dist/client/index.js"],
    env: { TD_CONECTAR: `127.0.0.1:${portaDoJogo}` },
  };
}

const filhos: ChildProcess[] = [];
let saindo = false;

function sair(erro?: string): void {
  if (saindo) return;
  saindo = true;
  if (erro) console.error(`\n${erro}`);
  for (const p of filhos) p.kill();
  process.exit(erro ? 1 : 0);
}

function iniciar(cmd: string, args: string[], env: Record<string, string>, stdio: ("inherit" | "pipe" | "ignore")[]): ChildProcess {
  const p = spawn(cmd, args, { env: { ...process.env, ...env }, stdio });
  filhos.push(p);
  p.on("error", (err) => sair(`Não consegui rodar ${cmd}: ${err.message}. Instale com: brew install ttyd cloudflared`));
  // Its last error line says why it stopped (a busy port, for example)
  let ultima = "";
  p.stderr?.on("data", (parte: Buffer) => {
    ultima = parte.toString().trim().split("\n").pop() ?? ultima;
  });
  p.on("exit", (code) => sair(`${cmd} parou (código ${code})${ultima ? `: ${ultima}` : ""}.`));
  return p;
}

// Waits until what the process prints contains what `achar` looks for, then keeps draining the pipe
function esperar(saida: Readable, achar: (texto: string) => string | undefined, oque: string): Promise<string> {
  return new Promise((ok, falha) => {
    let texto = "";
    const prazo = setTimeout(() => falha(new Error(`Demorou demais esperando ${oque}.`)), 60_000);
    const ler = (parte: Buffer) => {
      texto += parte.toString();
      const achado = achar(texto);
      if (!achado) return;
      clearTimeout(prazo);
      saida.off("data", ler);
      saida.resume();
      ok(achado);
    };
    saida.on("data", ler);
  });
}

async function main(): Promise<void> {
  process.on("SIGINT", () => sair());
  const senhaSala = randomBytes(3).toString("hex");

  // The server keeps its console here (status, start), so stdin stays with it
  const servidor = iniciar("node", ["dist/server/index.js"], { TD_SALA: "Mesa", TD_SENHA: senhaSala }, ["inherit", "pipe", "inherit"]);
  servidor.stdout!.pipe(process.stdout);
  const porta = await esperar(servidor.stdout!, portaDoServidor, "o servidor");

  const local = process.platform === "darwin" ? "lo0" : "lo"; // ttyd only answers this machine; the tunnel brings the rest
  const { args, env } = ttydDaSala(local, porta);
  const ttyd = iniciar("ttyd", args, env, ["ignore", "ignore", "pipe"]);
  await esperar(ttyd.stderr!, (t) => (t.includes("Listening on port") ? "ok" : undefined), "o ttyd");

  const tunel = iniciar("cloudflared", ["tunnel", "--url", `http://localhost:${PORTA_WEB}`], {}, ["ignore", "ignore", "pipe"]);
  const link = await esperar(tunel.stderr!, linkDoTunel, "o link da Cloudflare");

  console.log(`
=== Sala online pronta ===
  Link:           ${link}
  Senha da sala:  ${senhaSala}

Cada um abre o link em qualquer navegador e digita o nome e a senha da sala.
Quem entrar primeiro é o líder e digita start quando todos chegarem.
Quem preferir o terminal: connect <seu-ip> ${porta}, com a mesma senha.
Ctrl-C aqui encerra tudo. O link muda a cada vez.
`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((err) => sair((err as Error).message));
}
