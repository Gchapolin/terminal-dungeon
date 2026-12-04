// ============================================================================
// JOIN AUTH - Challenge-response, so the lobby password never crosses the wire
// ============================================================================

import * as crypto from "crypto";

/**
 * Proof sent in JOIN: HMAC-SHA256(key = SHA-256(password), nonce).
 * `passwordHash` is the hex output of hashPassword; `nonce` comes from the server's CHALLENGE.
 */
export function joinProof(passwordHash: string, nonce: string): string {
  return crypto.createHmac("sha256", Buffer.from(passwordHash, "hex")).update(nonce).digest("hex");
}

/**
 * Constant-time check of a JOIN proof against the stored password hash.
 */
export function verifyJoinProof(passwordHash: string, nonce: string, proof: string): boolean {
  if (typeof proof !== "string") return false; // untrusted input from the network
  const expected = Buffer.from(joinProof(passwordHash, nonce), "hex");
  const received = Buffer.from(proof, "hex");
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}
