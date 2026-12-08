import type { GameResult } from "./game.js";

// Troca o primeiro @you de cada evento pelo nome de quem agiu.
export function mensagensDoResultado(
  r: GameResult,
  nome: string
): { publicas: string[]; privadas: string[] } {
  const troca = (e: string) => e.replace("@you", `@${nome}`);
  return { publicas: r.events.map(troca), privadas: (r.privateEvents ?? []).map(troca) };
}
