import { describe, it, expect } from "vitest";
import { joinProof, verifyJoinProof } from "./auth.js";
import { hashPassword } from "./utils.js";

describe("prova de senha do JOIN", () => {
  const nonce = "ab".repeat(32);

  it("aceita a prova da senha certa e ela nao contem a senha", async () => {
    const hash = await hashPassword("goblin42");
    const proof = joinProof(await hashPassword("goblin42"), nonce);
    expect(proof).toMatch(/^[0-9a-f]{64}$/);
    expect(proof).not.toContain("goblin42");
    expect(verifyJoinProof(hash, nonce, proof)).toBe(true);
  });

  it("recusa a prova de uma senha errada", async () => {
    const hash = await hashPassword("goblin42");
    expect(verifyJoinProof(hash, nonce, joinProof(await hashPassword("orc13"), nonce))).toBe(false);
  });

  it("recusa a mesma prova com outro nonce", async () => {
    const hash = await hashPassword("goblin42");
    const proof = joinProof(hash, nonce);
    expect(verifyJoinProof(hash, "cd".repeat(32), proof)).toBe(false);
  });

  it("recusa prova malformada sem lancar erro", async () => {
    const hash = await hashPassword("goblin42");
    expect(verifyJoinProof(hash, nonce, "")).toBe(false);
    expect(verifyJoinProof(hash, nonce, "zz")).toBe(false);
    expect(verifyJoinProof(hash, nonce, undefined as unknown as string)).toBe(false);
  });
});
