import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { EventEmitter } from "events";
import { PassThrough } from "stream";
import type { BeaconMessage } from "./types.js";

// Pretend to be in WSL and fake child_process, so no PowerShell or wslpath ever runs.
const { execSync, spawn } = vi.hoisted(() => ({ execSync: vi.fn(), spawn: vi.fn() }));
vi.mock("child_process", () => ({ execSync, spawn }));
vi.mock("./env-utils.js", () => ({ isWSL: () => true }));

import { PowerShellBeaconSender, PowerShellBeaconReceiver } from "./powershell-udp.js";

function fakeProc() {
  return Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), kill: vi.fn() });
}

beforeEach(() => {
  execSync.mockReset();
  spawn.mockReset();
  spawn.mockImplementation(() => fakeProc());
});

afterEach(() => {
  vi.restoreAllMocks();
});

// convertToWindowsPath is private; reached through start(), which passes its result to -File.
function scriptArg(): string {
  const args = spawn.mock.calls[0][1] as string[];
  return args[args.indexOf("-File") + 1];
}

const beacon = { t: "BEACON", game: "Terminal Dungeon", lobbyId: "l1" } as BeaconMessage;

describe.each([
  ["sender", () => new PowerShellBeaconSender().start(beacon)],
  ["receiver", () => new PowerShellBeaconReceiver().start(9999, () => {})],
])("PowerShell %s path conversion", (name, run) => {
  it("uses wslpath -w output when execSync succeeds", () => {
    execSync.mockReturnValue("C:\\converted\\script.ps1\n");
    expect(run()).toBe(true);
    expect(execSync.mock.calls[0][0]).toContain("wslpath -w");
    expect(scriptArg()).toBe("C:\\converted\\script.ps1");
  });

  it("falls back to manual conversion when execSync throws", () => {
    execSync.mockImplementation(() => {
      throw new Error("wslpath not found");
    });
    expect(run()).toBe(true);
    expect(scriptArg()).toBe(`\\\\wsl$\\Ubuntu${process.cwd()}/scripts/udp-beacon-${name}.ps1`);
  });
});

const enoent = () =>
  Object.assign(new Error("spawn powershell.exe ENOENT"), { code: "ENOENT", syscall: "spawn powershell.exe" });
const lastChild = () => spawn.mock.results.at(-1)!.value as EventEmitter;

describe("PowerShell UDP: falha ao iniciar o powershell.exe não derruba o processo", () => {
  it("PowerShellBeaconSender trata 'error' do processo filho", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(new PowerShellBeaconSender().start(beacon)).toBe(true);
    expect(() => lastChild().emit("error", enoent())).not.toThrow();
    expect(logged).toHaveBeenCalled();
  });

  it("PowerShellBeaconReceiver trata 'error' do processo filho", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(new PowerShellBeaconReceiver().start(9999, () => {})).toBe(true);
    expect(() => lastChild().emit("error", enoent())).not.toThrow();
    expect(logged).toHaveBeenCalled();
  });
});
