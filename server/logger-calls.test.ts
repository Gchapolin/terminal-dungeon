import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// pino ignores extra arguments unless the message has printf placeholders,
// so logger.error("msg", err) drops err. Use logger.error({ err }, "msg").
// https://getpino.io/#/docs/api?id=logging-method-parameters
const BAD_CALL = /logger\.(?:trace|debug|info|warn|error|fatal)\(\s*(["'`])(?:\\.|(?!\1)[^\\])*\1\s*,/g;

const dirs = ["server", "client", "shared"];

describe("chamadas do logger", () => {
  it("o regex detecta a forma errada e aceita a forma do pino", () => {
    expect("logger.error(`Erro em ${a}:`, err)".match(BAD_CALL)).not.toBeNull();
    expect("logger.error(\"Falha:\",\r\n  err)".match(BAD_CALL)).not.toBeNull();
    expect("logger.error({ err }, \"Falha\")".match(BAD_CALL)).toBeNull();
    expect("logger.info(`Sala ${a}, ${b}`)".match(BAD_CALL)).toBeNull();
  });

  it("nenhuma chamada passa argumento depois de uma mensagem em string", () => {
    const offenders: string[] = [];
    for (const dir of dirs) {
      const path = fileURLToPath(new URL(`../${dir}/`, import.meta.url));
      for (const file of readdirSync(path)) {
        if (!file.endsWith(".ts") || file.endsWith(".test.ts")) continue;
        const src = readFileSync(path + file, "utf8");
        for (const m of src.matchAll(BAD_CALL)) {
          const line = src.slice(0, m.index).split("\n").length;
          offenders.push(`${dir}/${file}:${line}: ${m[0]}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
