import { describe, it, expect } from "vitest";
import { mensagensDoResultado } from "./entrega.js";

describe("mensagensDoResultado", () => {
  it("troca o primeiro @you pelo nome em publicas e privadas", () => {
    expect(
      mensagensDoResultado(
        { success: true, stateChanged: true, events: ["@you abriu"], privateEvents: ["@you viu X"] },
        "Ana"
      )
    ).toEqual({ publicas: ["@Ana abriu"], privadas: ["@Ana viu X"] });
  });

  it("sem privateEvents devolve privadas vazio", () => {
    const r = mensagensDoResultado({ success: true, stateChanged: false, events: ["a"] }, "Ana");
    expect(r).toEqual({ publicas: ["a"], privadas: [] });
  });
});
