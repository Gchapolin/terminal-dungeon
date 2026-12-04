import { describe, it, expect } from "vitest";
import type { NetworkInterfaceInfo } from "os";
import { pickLanIP } from "./env-utils.js";

const v4 = (address: string, internal = false): NetworkInterfaceInfo =>
  ({ address, netmask: "255.255.255.0", family: "IPv4", mac: "00:00:00:00:00:00", internal, cidr: `${address}/24` }) as NetworkInterfaceInfo;

describe("pickLanIP", () => {
  it("ignora link-local e escolhe o endereço 192.168", () => {
    expect(pickLanIP({ en0: [v4("192.168.15.4")], en9: [v4("169.254.109.202")] })).toBe("192.168.15.4");
    expect(pickLanIP({ en9: [v4("169.254.109.202")], en0: [v4("192.168.15.4")] })).toBe("192.168.15.4");
  });

  it("prefere en0 a uma interface virtual", () => {
    expect(pickLanIP({ docker0: [v4("172.17.0.1")], en0: [v4("192.168.1.10")] })).toBe("192.168.1.10");
    expect(pickLanIP({ utun3: [v4("10.8.0.2")], bridge100: [v4("192.168.64.1")], en0: [v4("10.0.0.5")] })).toBe("10.0.0.5");
    expect(pickLanIP({ "vEthernet (WSL)": [v4("172.20.0.1")], "Wi-Fi": [v4("192.168.0.20")] })).toBe("192.168.0.20");
  });

  it("prefere faixa privada a endereço público no mesmo tipo de interface", () => {
    expect(pickLanIP({ eth0: [v4("203.0.113.7")], eth1: [v4("10.1.2.3")] })).toBe("10.1.2.3");
  });

  it("sem candidatos usa o fallback 127.0.0.1", () => {
    expect(pickLanIP({})).toBe("127.0.0.1");
    expect(pickLanIP({ lo0: [v4("127.0.0.1", true)], en9: [v4("169.254.1.1")] })).toBe("127.0.0.1");
  });
});
