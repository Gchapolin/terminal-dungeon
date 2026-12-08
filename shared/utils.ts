// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

import * as crypto from "crypto";
import type { FightState, Player } from "./types.js";
import { bonusDeClasse } from "./classes.js";

/**
 * Calculate player's total power
 */
export function calculatePower(player: Player): number {
  let power = player.level;
  for (const item of player.equipped) {
    power += item.bonus;
  }
  power += bonusDeClasse(player.equipped, player.classe?.name);
  return power;
}

// Monster side of a fight: level, modifier, hinder bonuses and the extra monster
export function poderDoMonstro(f: FightState): number {
  return f.monsterPower + f.modifiers + f.monsterBonus + (f.monstroExtra?.level ?? 0);
}

/**
 * Generate a random 4-character alphanumeric code
 */
// The d20 roll line: the server writes it, the client reads it back to draw the dice
export function linhaD20(rotulo: string, monstros: string[], dadoMonstro: number, jogador: string, dado: number): string {
  return `${rotulo} no d20: ${monstros.join(" e ")} ${monstros.length > 1 ? "tiraram" : "tirou"} ${dadoMonstro} e @${jogador} tirou ${dado}.`;
}

export function lerD20(linha: string): { monstros: string; dadoMonstro: number; jogador: string; dado: number } | undefined {
  const m = /^\S+ no d20: (.+) (?:tirou|tiraram) (\d+) e @(.+) tirou (\d+)\.$/.exec(linha);
  return m ? { monstros: m[1], dadoMonstro: Number(m[2]), jogador: m[3], dado: Number(m[4]) } : undefined;
}

export function generateLobbyCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += chars[crypto.randomInt(chars.length)];
  }
  return code;
}

/**
 * Generate a random lobby ID
 */
export function generateLobbyId(): string {
  const part1 = crypto.randomInt(0x10000)
    .toString(16)
    .padStart(4, "0");
  const part2 = crypto.randomInt(0x10000)
    .toString(16)
    .padStart(4, "0");
  return `${part1}-${part2}`;
}

/**
 * Generate an unguessable reconnection session token
 */
export function generateSessionToken(): string {
  return crypto.randomUUID();
}

/**
 * Levenshtein distance for command suggestions
 */
export function levenshtein(a: string, b: string): number {
  const matrix: number[][] = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }

  return matrix[b.length][a.length];
}

/**
 * Find closest command match
 */
export function findClosestCommand(
  input: string,
  commands: string[]
): string | null {
  let minDist = Infinity;
  let closest: string | null = null;

  for (const cmd of commands) {
    const dist = levenshtein(input.toLowerCase(), cmd.toLowerCase());
    if (dist < minDist && dist <= 2) {
      minDist = dist;
      closest = cmd;
    }
  }

  return closest;
}

/**
 * Simple hash function for passwords (SHA-256)
 */
export async function hashPassword(password: string): Promise<string> {
  const hash = crypto.createHash("sha256");
  hash.update(password);
  return hash.digest("hex");
}

/**
 * ANSI color codes
 */
export const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  dim: "\x1b[2m",
  
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  white: "\x1b[37m",
  
  bgRed: "\x1b[41m",
  bgGreen: "\x1b[42m",
  bgYellow: "\x1b[43m",
  bgBlue: "\x1b[44m",
};

/**
 * Colorize text
 */
export function colorize(text: string, color: keyof typeof colors): string {
  return `${colors[color]}${text}${colors.reset}`;
}

