import { describe, it, expect } from "vitest";
import { linkDoTunel, portaDoServidor, ttydDaSala } from "./online.js";

describe("npm run online", () => {
  it("finds the quick tunnel link in cloudflared's log", () => {
    const log = [
      "INF Requesting new quick Tunnel on trycloudflare.com...",
      "INF |  https://alfred-cincinnati-ira-tags.trycloudflare.com                                      |",
    ].join("\n");
    expect(linkDoTunel(log)).toBe("https://alfred-cincinnati-ira-tags.trycloudflare.com");
    expect(linkDoTunel("INF Requesting new quick Tunnel on trycloudflare.com...")).toBeUndefined();
  });

  it("finds the port the server chose, even with its colors", () => {
    expect(portaDoServidor("Procurando uma porta disponível...\n\x1b[2mUsando a porta 4002\x1b[0m\n")).toBe("4002");
    expect(portaDoServidor("Procurando uma porta disponível...")).toBeUndefined();
  });

  it("serves the game with no browser login: Safari never sends it on the game connection", () => {
    const { args, env } = ttydDaSala("lo0", "4000");
    expect(args).not.toContain("-c");
    expect(args).toEqual(expect.arrayContaining(["-W", "-i", "lo0", "node", "dist/client/index.js"]));
    expect(env).toEqual({ TD_CONECTAR: "127.0.0.1:4000" });
  });
});
