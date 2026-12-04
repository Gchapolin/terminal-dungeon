import { describe, it, expect } from "vitest";
import { lobbyIdAccepted } from "./lobby.js";

describe("lobbyIdAccepted", () => {
  it("aceita ID vazio ou ausente (connect direto sem ID)", () => {
    expect(lobbyIdAccepted("abc123", "")).toBe(true);
    expect(lobbyIdAccepted("abc123", undefined)).toBe(true);
  });

  it("aceita o ID correto", () => {
    expect(lobbyIdAccepted("abc123", "abc123")).toBe(true);
  });

  it("rejeita um ID não vazio e errado", () => {
    expect(lobbyIdAccepted("abc123", "outro")).toBe(false);
    expect(lobbyIdAccepted("abc123", "direct-connect")).toBe(false);
  });
});
