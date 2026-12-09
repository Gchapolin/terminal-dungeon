import { describe, it, expect } from "vitest";
import { Lobby, PASSWORD_LOCKOUT_MS, avisoDeEntrada } from "./lobby.js";
import { hashPassword } from "../shared/utils.js";
import { joinProof } from "../shared/auth.js";

// JOIN proof for `password`, as the real client computes it from the server's nonce
const NONCE = "ab".repeat(32);
const verify = async (lobby: Lobby, password: string, address: string) =>
  lobby.verifyPassword(joinProof(await hashPassword(password), NONCE), NONCE, address);

async function setup() {
  const lobby = new Lobby("id", "CODE", "p0", "Host", await hashPassword("certa"));
  let t = 1_000_000;
  lobby.now = () => t;
  return { lobby, advance: (ms: number) => { t += ms; } };
}

describe("Lobby.verifyPassword lockout", () => {
  it("counts failures per address, not shared between addresses", async () => {
    const { lobby } = await setup();
    await verify(lobby, "x", "10.0.0.1");
    await verify(lobby, "x", "10.0.0.1");
    await expect(verify(lobby, "x", "10.0.0.1")).rejects.toThrow("Bloqueado temporariamente");

    expect(await verify(lobby, "x", "10.0.0.2")).toBe(false);
    expect(await verify(lobby, "certa", "10.0.0.2")).toBe(true);
  });

  it("blocks the address on the third failure, even for the right password", async () => {
    const { lobby } = await setup();
    expect(await verify(lobby, "x", "10.0.0.1")).toBe(false);
    expect(await verify(lobby, "x", "10.0.0.1")).toBe(false);
    await expect(verify(lobby, "x", "10.0.0.1")).rejects.toThrow("Bloqueado temporariamente");
    await expect(verify(lobby, "certa", "10.0.0.1")).rejects.toThrow("Bloqueado temporariamente");
  });

  it("lifts the block after the lockout window", async () => {
    const { lobby, advance } = await setup();
    for (let i = 0; i < 2; i++) await verify(lobby, "x", "10.0.0.1");
    await expect(verify(lobby, "x", "10.0.0.1")).rejects.toThrow();

    advance(PASSWORD_LOCKOUT_MS - 1);
    await expect(verify(lobby, "x", "10.0.0.1")).rejects.toThrow();

    advance(1);
    expect(await verify(lobby, "x", "10.0.0.1")).toBe(false);
    expect(await verify(lobby, "certa", "10.0.0.1")).toBe(true);
  });

  it("resets the count on success", async () => {
    const { lobby } = await setup();
    await verify(lobby, "x", "10.0.0.1");
    await verify(lobby, "x", "10.0.0.1");
    expect(await verify(lobby, "certa", "10.0.0.1")).toBe(true);
    expect(await verify(lobby, "x", "10.0.0.1")).toBe(false);
    expect(await verify(lobby, "x", "10.0.0.1")).toBe(false);
  });
});

describe("Lobby.findPlayerId (destino do sussurro)", () => {
  async function withPlayers() {
    const lobby = new Lobby("id", "CODE", "p0", "Masmorra", await hashPassword("certa"));
    lobby.addPlayer("p1", "Ana");
    lobby.addPlayer("p2", "Bia");
    return lobby;
  }

  it("finds a player by name, with or without @, ignoring case", async () => {
    const lobby = await withPlayers();
    expect(lobby.findPlayerId("@Bia")).toBe("p2");
    expect(lobby.findPlayerId("bia")).toBe("p2");
    expect(lobby.findPlayerId("@ANA")).toBe("p1");
  });

  it("still accepts a player id", async () => {
    const lobby = await withPlayers();
    expect(lobby.findPlayerId("@p2")).toBe("p2");
  });

  it("returns undefined for an unknown player", async () => {
    const lobby = await withPlayers();
    expect(lobby.findPlayerId("@Ninguem")).toBeUndefined();
  });
});

describe("Lobby decks padrao", () => {
  it("usa door_01 e treasure_01 sem o parametro", async () => {
    const l = new Lobby("L", "C", "p0", "Host", await hashPassword("x"));
    expect(l.selectedDecks).toEqual({ doors: ["door_01"], treasures: ["treasure_01"] });
  });

  it("aceita baralhos escolhidos no construtor", async () => {
    const decks = { doors: ["door_01", "door_03"], treasures: ["treasure_01"] };
    const l = new Lobby("L", "C", "p0", "Host", await hashPassword("x"), decks);
    expect(l.selectedDecks.doors).toEqual(["door_01", "door_03"]);
    expect(l.selectedDecks.treasures).toEqual(["treasure_01"]);
  });
});

describe("lider da sala", () => {
  it("is the first player to join, never the host slot p0", async () => {
    const { lobby } = await setup();
    expect(lobby.lider()).toBeUndefined();
    lobby.addPlayer("p1", "Ana");
    lobby.addPlayer("p2", "Bia");
    expect(lobby.lider()).toBe("p1");
  });

  it("the join notice lists who is at the table and who starts", async () => {
    const { lobby } = await setup();
    lobby.addPlayer("p1", "Ana");
    lobby.addPlayer("p2", "Bia");
    expect(avisoDeEntrada(lobby, "Bia")).toBe(
      "@Bia entrou na sala. Na mesa: Ana, Bia. Quando todos chegarem, @Ana digita start."
    );
  });
});
