# Classes, espaços de equipamento e combate com risco: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:**
- 10 classes em carta, com habilidades.
- Ficha com 7 espaços de equipamento e restrição de armas pela classe.
- Combate com risco: pilha de Porta aleatória, janela para atrapalhar e ajudar, empate no d20, derrota que tira níveis e morte que zera o personagem.
- Descarte voluntário no limite de mão.

**Arquitetura:**
- **Motor:** as regras ficam no motor autoritativo (`server/game.ts`). As regras puras de classe e equipamento ficam num módulo compartilhado novo (`shared/classes.ts`), que servidor e cliente usam.
- **Janela de combate:** não tem timer. O motor recebe um relógio injetado e checa o prazo quando alguém age.
- **Narração:** é feita pelo módulo do Mestre (`server/mestre.ts`), como hoje.

**Tecnologia:** Node 22, TypeScript ESM (imports com sufixo `.js`), vitest, zod e YAML.

**Desenho:** `docs/superpowers/specs/2026-12-08-classes-espacos-combate-design.md`, aprovado pelo usuário. Leia junto com este plano: as seções citadas como "desenho 5.x" estão lá.

## Restrições globais

- Todo texto visível ao jogador em pt-BR, sem emoji.
- Os arquivos do repositório usam CRLF. Depois de editar, rode `perl -pi -e 's/\r?\n/\r\n/' <arquivo>` nos arquivos tocados.
- Nenhuma dependência nova.
- Todo código novo tem teste. Testes primeiro: escrever, ver falhar, implementar, ver passar.
- **Nada de commit nem push.** O usuário pede os commits. Onde o fluxo padrão teria "commit", aqui o passo é rodar a verificação.
- **Comandos de verificação:**
  - testes: `npx vitest run --exclude '.claude/**'`
  - tipos: `npx tsc --noEmit -p .`
  - lint: `npx eslint .` (0 erros)
  - build: `npm run build`
- Não mudar a arquitetura além do que o desenho define.

## Constantes e nomes compartilhados

Todas as tarefas usam estes nomes. A Tarefa 1 os cria.

```ts
// shared/types.ts
export const JANELA_MS = 20_000;
export const CARTAS_AO_VOLTAR = 3;
export type Slot = "cabeca" | "corpo" | "pes" | "mao" | "duas_maos" | "acessorio";
export type ClassName = "Guerreiro" | "Cavaleiro" | "Ladrão" | "Bardo" | "Patrulheiro"
  | "Caçador" | "Mago" | "Bruxo" | "Clérigo" | "Xamã";
export type DoorCardType = "monster" | "curse" | "event" | "class";
export interface ClassCard { id: string; tier: CardTier; type: "class"; name: ClassName; text: string }
// MonsterCard: + tags?: string[]        CurseCard: + loseClass?: boolean
// ItemCard:    + slot: Slot             DoorCard = MonsterCard | CurseCard | EventCard | ClassCard
// Player: + classe?: ClassCard; usosCombate: string[]; usosTurno: string[]; avisoLimite?: boolean
// FightState: + monsterBonus: number; ultimaMudanca: number; passaram: string[];
//             provocado: boolean; perdeu?: boolean
// ActionMessage.kind: + "HAB" | "ATRAPALHAR" | "PASSO";  ActionMessage: + cardIds?: string[]
// StateMessage.players[]: + classe?: ClassName
```

```ts
// server/game.ts
export interface GameAction { /* atuais */ cardIds?: string[] }
export interface GameResult { /* atuais */ privateEvents?: string[] }
// constructor(playerIds, playerNames, doorsDeck, treasuresDeck, manifest?, opts: { now?: () => number; janelaMs?: number } = {})
```

## Ondas de execução

Duas tarefas da mesma onda nunca tocam o mesmo arquivo.

| Onda | Tarefas | Observação |
|---|---|---|
| 1 | Tarefa 1 | Base de tipos; todas dependem dela. |
| 2 | Tarefas 2, 3, 4, 5 e 6 | Em paralelo. |
| 3 | Tarefas 7, 8, 9 e 10, em sequência | Todas mexem em `server/game.ts`. |
| 3 | Tarefa 11 | Em paralelo à sequência acima; só cliente. |
| 4 | Tarefa 12 | Verificação final. |

## Foco de revisão

Casos que o desenho implica e que é fácil esquecer. Cada um tem teste na tarefa dona:

1. **`fight` com a janela aberta:** a resposta diz quantos segundos faltam, e nada muda no estado. Tarefa 8.
2. **Jogador morto esperando a volta:** não entra na janela. A luta não espera por ele. Tarefa 8.
3. **Pilha e descarte de Porta vazios:** `open` falha com mensagem clara, sem exceção. Tarefa 6.
4. **`atrapalhar` inválido:** quando vem do próprio atacante, quando é feito fora de combate ou quando usa carta sem bônus, dá erro e a carta continua na mão. Tarefa 8.
5. **`hab` com cartas repetidas ou fora da mão** (por exemplo `hab 2 2 2`): dá erro e nenhuma carta é descartada. Tarefa 9.

---

### Tarefa 1: Tipos, esquemas e espaços dos itens

**Arquivos:**
- Modificar: `shared/types.ts`, `shared/schemas.ts`, `server/game.ts` (só `GameAction`, `GameResult`, o construtor e a inicialização de `Player`)
- Modificar: `decks/treasures/treasure_01.yaml` e `decks/treasures/treasure_02.yaml`, adicionando `slot` em todo item
- Testes: `shared/schemas.test.ts` e `shared/deck-loader.test.ts`

**Interfaces:**
- Produz tudo o que está em "Constantes e nomes compartilhados".
- O motor guarda `this.now = opts.now ?? Date.now` e `this.janelaMs = opts.janelaMs ?? JANELA_MS`.
- Todo `Player` nasce com `usosCombate: []` e `usosTurno: []`.

- [ ] **Passo 1: testes que falham**

```ts
// shared/schemas.test.ts
it("aceita carta de classe com nome conhecido e recusa nome desconhecido", () => {
  const deck = (name: string) => ({ deck: { kind: "doors", id: "x", name: "x", version: 1, language: "pt",
    cards: [{ id: "C001", tier: 1, type: "class", name, text: "t" }] } });
  expect(DoorsDeckSchema.safeParse(deck("Guerreiro")).success).toBe(true);
  expect(DoorsDeckSchema.safeParse(deck("Paladino")).success).toBe(false);
});
it("item exige slot válido", () => {
  const deck = (extra: object) => ({ deck: { kind: "treasures", id: "x", name: "x", version: 1, language: "pt",
    cards: [{ id: "T1", tier: 1, type: "item", name: "Elmo", bonus: 1, text: "t", ...extra }] } });
  expect(TreasuresDeckSchema.safeParse(deck({ slot: "cabeca" })).success).toBe(true);
  expect(TreasuresDeckSchema.safeParse(deck({})).success).toBe(false);
  expect(TreasuresDeckSchema.safeParse(deck({ slot: "headgear" })).success).toBe(false);
});
it("ACTION aceita HAB, ATRAPALHAR, PASSO e cardIds", () => {
  for (const kind of ["HAB", "ATRAPALHAR", "PASSO"])
    expect(parseClientMessage(JSON.stringify({ t: "ACTION", kind, cardIds: ["a", "b"] }))).not.toBeNull();
});
// shared/deck-loader.test.ts
it("todo item dos baralhos reais tem slot", () => {
  const itens = [...loadDecksFromDir("./decks/treasures", "treasures").values()]
    .flatMap((d) => d.cards).filter((c) => c.type === "item");
  expect(itens.filter((c: any) => !c.slot)).toEqual([]);
});
```

- [ ] **Passo 2:** rodar `npx vitest run shared/` e ver os 4 testes falharem.
- [ ] **Passo 3: implementar**
  - os tipos;
  - os esquemas zod:
    - `ClassCardSchema` com `name: z.enum([...10 nomes])`;
    - `slot: z.enum([...])` obrigatório em `ItemCardSchema`;
    - `tags: z.array(z.string()).optional()` no monstro;
    - `loseClass: z.boolean().optional()` na maldição;
    - os três kinds novos e `cardIds: z.array(z.string()).optional()` no `ActionMessageSchema`.
  - `slot` em todos os itens dos YAML, pela tabela do desenho 5.2:
    - `uma mão` vira `mao`;
    - `duas mãos` vira `duas_maos`;
    - os valores antigos em inglês do `treasure_02` são trocados;
    - o Amuleto Lendário vira `acessorio`.
- [ ] **Passo 4:** rodar a verificação completa (testes, tipos e lint). Tudo passa.

---

### Tarefa 2: Cartas novas e ajustes nos baralhos (onda 2)

**Arquivos:**
- Criar: `decks/doors/door_03.yaml` (id `door_03`, nome "Classes"), com as 10 classes de ids `C001` a `C010`.
- Criar: `decks/doors/door_04.yaml` (id `door_04`, nome "Monstros Lendários"), com os 6 monstros de ids `D601` a `D606`.
- Modificar: `decks/doors/door_01.yaml`:
  - "Perdeu a Classe" ganha `loseClass: true`;
  - Esqueleto, Vampiro e Rei Lich ganham `tags: [morto-vivo]`.
- Modificar: `decks/doors/door_02.yaml`: Zumbi, Esqueleto Guerreiro, Cria de Vampiro, Carniçal, Lich e Cavaleiro da Morte ganham `tags: [morto-vivo]`.
- Modificar: os YAML de Tesouro, com o bônus e o nome das armas de duas mãos (desenho 5.2).
- Testes: `shared/deck-loader.test.ts`

**Conteúdo fixo:**
- **Classes:** o `text` de cada classe é a habilidade da tabela do desenho 5.1, sem piada (as piadas estão adiadas).
- **Monstros novos:**

  | Id | Nome | Nível | Recompensa | Tesouros |
  |---|---|---|---|---|
  | D601 | Hidra de Três Cabeças | 15 | "+2 Níveis" | 4 |
  | D602 | Gigante das Colinas | 16 | "+2 Níveis" | 4 |
  | D603 | Basilisco Míope | 17 | "+2 Níveis" | 4 |
  | D604 | Dragão de Fogo Adulto | 18 | "+3 Níveis" | 5 |
  | D605 | Titã de Ferro | 19 | "+3 Níveis" | 5 |
  | D606 | Devorador de Masmorras | 20 | "+3 Níveis" | 5 |

  Todos ficam no `tier: 3`. `text` e `penalty` são escritos por quem implementar, originais.

- [ ] **Passo 1: testes que falham**

```ts
const portas = () => [...loadDecksFromDir("./decks/doors", "doors").values()].flatMap((d) => d.cards);
const tesouros = () => [...loadDecksFromDir("./decks/treasures", "treasures").values()].flatMap((d) => d.cards);
it("tem as 10 classes", () => {
  expect(portas().filter((c) => c.type === "class").map((c) => c.name).sort()).toEqual(
    ["Bardo", "Bruxo", "Caçador", "Cavaleiro", "Clérigo", "Guerreiro", "Ladrão", "Mago", "Patrulheiro", "Xamã"]);
});
it("tem os 6 monstros novos de 15 a 20", () => {
  const novos = portas().filter((c: any) => /^D60[1-6]$/.test(c.id)) as any[];
  expect(novos.map((m) => [m.level, m.reward, m.treasures])).toEqual([
    [15, "+2 Níveis", 4], [16, "+2 Níveis", 4], [17, "+2 Níveis", 4],
    [18, "+3 Níveis", 5], [19, "+3 Níveis", 5], [20, "+3 Níveis", 5]]);
});
it("marca os 9 mortos-vivos", () => {
  expect(portas().filter((c: any) => c.tags?.includes("morto-vivo")).map((c) => c.name).sort()).toEqual(
    ["Carniçal", "Cavaleiro da Morte", "Cria de Vampiro", "Esqueleto", "Esqueleto Guerreiro", "Lich", "Rei Lich", "Vampiro", "Zumbi"]);
});
it("armas de duas mãos com o bônus novo e nome coerente", () => {
  const esperado: Record<string, number> = { "Espada Longa": 7, "Machado de Batalha": 8, "Espada Lendária": 10,
    "Mata-Dragões": 11, "Cajado do Relâmpago": 7, "Cajado do Arquimago": 9 };
  for (const c of tesouros() as any[]) {
    if (c.type !== "item") continue;
    const base = c.name.replace(/ \+\d+$/, "");
    if (base in esperado) expect(c.bonus).toBe(esperado[base]);
    const n = /\+(\d+)$/.exec(c.name); if (n) expect(Number(n[1])).toBe(c.bonus);
  }
});
it("Perdeu a Classe tem efeito mecânico", () => {
  expect((portas().find((c) => c.name === "Perdeu a Classe") as any).loseClass).toBe(true);
});
```

- [ ] **Passo 2:** ver falhar.
- [ ] **Passo 3:** editar os YAML. O teste de ids únicos que já existe continua passando.
- [ ] **Passo 4:** rodar a verificação completa.

---

### Tarefa 3: Regras puras de classe e equipamento (onda 2)

**Arquivos:**
- Criar: `shared/classes.ts` e `shared/classes.test.ts`
- Modificar: `shared/utils.ts` (`calculatePower`) e `shared/utils.test.ts`

**Interfaces produzidas** (`shared/classes.ts`):

```ts
export const CLASSES: Record<ClassName, { tipo: string; habilidade: string; compativeis: string[] }>;
export const ROTULO_ESPACO: Record<Slot, string>; // Cabeça, Corpo, Pés, Mão, Duas mãos, Acessório
export function nomeBase(nome: string): string;                       // "Espada Longa +7" -> "Espada Longa"
export function compativel(item: ItemCard, classe?: ClassName): boolean;
export function podeEquipar(item: ItemCard, classe?: ClassName): boolean; // restrição só em mao/duas_maos; sem classe: true
export function classesCompativeis(item: ItemCard): ClassName[];
export function bonusDeClasse(equipados: ItemCard[], classe?: ClassName): number; // min(3, compatíveis)
export function encaixar(equipados: ItemCard[], item: ItemCard): { equipados: ItemCard[]; devolvidos: ItemCard[] };
export function incompativeisNasMaos(equipados: ItemCard[], classe?: ClassName): ItemCard[];
export function valorDaCarta(carta: Card, classe?: ClassName): number;
```

- `compativeis` usa as listas do desenho 5.2, com o Clérigo já ajustado. `habilidade` é o texto da tabela do desenho 5.1.
- **Limites de `encaixar`:** cabeça 1, corpo 1, pés 1, mãos 2 (`duas_maos` ocupa as duas), acessório 2. Quando passa do limite, sai o item de menor bônus.
- **Ordem de `valorDaCarta`:**

  | Carta | Valor |
  |---|---|
  | Item que `podeEquipar` recusa | 0 |
  | Monstro ou maldição | 1 |
  | Evento | 2 |
  | Item usável | 10 + bônus |
  | Instantânea | 10 + bônus, ou 10 + o valor absoluto de `monster`, ou 15 |
  | Classe | 30 |
  | Subir de nível | 40 |

- [ ] **Passo 1: testes que falham.** Use uma fábrica local `it_(nome, slot, bonus)`.
  - `encaixar` com segundo elmo devolve o primeiro.
  - Com 2 itens de mão, um terceiro devolve o mais fraco.
  - Um `duas_maos` com 2 itens de mão devolve os dois.
  - Um item de mão com um `duas_maos` equipado devolve o de duas mãos.
  - Um terceiro acessório devolve o mais fraco.
  - `podeEquipar`:
    - Mago com "Espada Curta +3" dá `false`;
    - Mago com "Cajado do Relâmpago" dá `true`;
    - Mago com "Elmo de Ferro +1" dá `true`;
    - sem classe com "Espada Curta +3" dá `true`.
  - `bonusDeClasse`:
    - Guerreiro com Espada Curta e Escudo de Madeira dá `2`;
    - com 4 compatíveis dá `3`;
    - sem classe dá `0`.
  - `incompativeisNasMaos("Mago", [Espada Curta, Elmo de Ferro])` devolve só a Espada Curta.
  - `classesCompativeis(Capa +1)` contém Ladrão, Bardo, Patrulheiro e Xamã.
  - `valorDaCarta`: item que o Mago não usa < monstro < evento < item usável < classe < subir de nível.
  - `calculatePower`: Nível 3, itens +3 e +2, Guerreiro com os dois compatíveis dá `10`.
- [ ] **Passo 2:** ver falhar.
- [ ] **Passo 3: implementar.** `calculatePower(player)` passa a somar `bonusDeClasse(player.equipped, player.classe?.name)`.
- [ ] **Passo 4:** rodar a verificação completa.

---

### Tarefa 4: Momentos novos do Mestre (onda 2)

**Arquivos:**
- Modificar: `server/mestre.ts` e `server/mestre.test.ts`

**Interfaces produzidas:**
- `DadosNarracao` ganha `classe?: string`, `classeAntiga?: string`, `dado?: number`, `dadoMonstro?: number` e `segundos?: number`.
- Momentos novos e os dados que cada um usa:

  | Momento | Dados |
  |---|---|
  | `classe_jogada` | jogador, classe |
  | `classe_trocada` | jogador, classe, classeAntiga |
  | `classe_perdida` | jogador, classe |
  | `habilidade` | jogador, classe |
  | `janela` | jogador, carta, poder, nivelMonstro, segundos |
  | `atrapalhou` | jogador (quem atrapalhou), alvo (atacante), quantidade (bônus) |
  | `ajudou` | jogador (quem ajuda), alvo |
  | `empate_d20` | jogador, carta, dado, dadoMonstro |
  | `derrota_niveis` | jogador, carta, niveis |
  | `morte` | jogador, carta |
  | `descarte_escolha` | jogador, quantidade |

- `renascer` passa a usar `quantidade` (3 cartas).
- Placeholders novos nos modelos: `{classe}`, `{classeAntiga}`, `{dado}`, `{dadoMonstro}` e `{segundos}`.
- `NARRACAO_DAS_CARTAS` ganha `D601` a `D606`, com os nomes da Tarefa 2.

- [ ] **Passo 1: testes que falham.** Estenda as tabelas `DADOS` e `ESPERADO` do arquivo de teste.
  - `janela` contém `atrapalhar` e `passo`.
  - `empate_d20` contém os dois números.
  - `derrota_niveis` contém "2 níveis" com `niveis: 2`.
  - `renascer` contém "3 cartas".
  - `classe_trocada` contém as duas classes.
  - Toda linha tem no máximo 200 caracteres.
  - `narrar("porta_monstro", { jogador: "Ana", carta: { id: "D604", name: "Dragão de Fogo Adulto" } })` usa a linha própria da carta.
- [ ] **Passo 2:** ver falhar.
- [ ] **Passo 3:** escrever 2 ou 3 modelos por momento, no tom atual, e as 6 linhas dos monstros.
- [ ] **Passo 4:** rodar a verificação completa.

---

### Tarefa 5: Entrega das mensagens, estado e baralhos padrão (onda 2)

**Arquivos:**
- Criar: `server/entrega.ts` e `server/entrega.test.ts`
- Modificar: `server/index.ts` (`handleAction` e a criação do lobby em `server/index.ts:179`), `server/lobby.ts` e `server/net.ts` (`buildStateMessage`)
- Testes: `server/lobby.test.ts` e `server/net.test.ts`

**Interfaces produzidas:**
- `export function mensagensDoResultado(r: GameResult, nome: string): { publicas: string[]; privadas: string[] }`. Troca o primeiro `@you` de cada evento por `@nome`, como o `handleAction` já faz.
- `Lobby` ganha um parâmetro opcional no fim do construtor: `decks?: { doors: string[]; treasures: string[] }`. Sem ele, o padrão continua `door_01` e `treasure_01`.

- [ ] **Passo 1: testes que falham**
  - `mensagensDoResultado({ success: true, stateChanged: true, events: ["@you abriu"], privateEvents: ["@you viu X"] }, "Ana")` devolve `{ publicas: ["@Ana abriu"], privadas: ["@Ana viu X"] }`.
  - `new Lobby(..., { doors: ["door_01", "door_03"], treasures: ["treasure_01"] }).selectedDecks.doors` é `["door_01", "door_03"]`, e sem o parâmetro continua `["door_01"]`.
  - O estado enviado traz `classe: "Mago"` para o jogador com essa classe. (O poder com bônus de classe é testado na Tarefa 7, porque depende da Tarefa 3, que roda em paralelo.)
- [ ] **Passo 2:** ver falhar.
- [ ] **Passo 3: implementar.**
  - `handleAction` repassa `cardIds`.
  - `handleAction` publica `publicas` com `broadcast` e manda `privadas` só para quem agiu, com `send(playerId, { t: "EVENT", msg })`.
  - A criação do lobby passa todos os ids de `this.doorDecks` e `this.treasureDecks`.
- [ ] **Passo 4:** rodar a verificação completa.

---

### Tarefa 6: Pilha de Porta (onda 2, único escritor de `server/game.ts` nesta onda)

**Arquivos:**
- Modificar: `server/game.ts` (`draw` e a mão inicial no construtor)
- Teste: `server/game.pilha.test.ts`. Copie os ajudantes do topo de `server/game.test.ts`.

**Interfaces produzidas:**
- `private reabastecer(kind: "doors" | "treasures"): void` (move o descarte embaralhado para a pilha quando ela está vazia).
- `private topoDaPorta(): Card | null`, a carta em `doorsDeck[doorsDeck.length - 1]`, depois de reabastecer.
- O topo é o fim do array: comprar é `pop()`, mandar para o fundo é `unshift()`.

- [ ] **Passo 1: testes que falham**
  - Com `doorsDeck = [a, b]` e o jogador no Nível 1, `open` revela `b`, mesmo que `b` seja tier 3.
  - Com a pilha vazia e o descarte cheio, `open` reabastece e revela uma carta do antigo descarte.
  - **Foco 3:** com pilha e descarte vazios, `open` devolve `success: false` com `/Acabaram as cartas de Porta/`.
  - A mão inicial tem 4 Portas tiradas do topo.
  - Tesouros continuam com `drawCardWithTier`.
- [ ] **Passo 2:** ver falhar.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar a verificação completa, incluindo `npm run -s test:integration`, `npm run -s test:complete` e `npm run -s test:simulate`.

---

### Tarefa 7: Classe e ficha no motor (onda 3, 1ª da sequência)

**Arquivos:**
- Modificar: `server/game.ts`:
  - `handleEquip`;
  - `handlePlay`, com o ramo `class`;
  - `handleOpen`, para a carta de classe que sai na Porta;
  - `applyDoorEffect` e `playCurse`, para `loseClass`.
- Teste: `server/game.classes.test.ts`. A fábrica de item recebe `slot` e nome: `item(bonus, slot = "acessorio", name = "Item")`.

**Interfaces:**
- Consome: `encaixar`, `podeEquipar`, `incompativeisNasMaos` e `bonusDeClasse` (Tarefa 3), e os momentos `classe_*` (Tarefa 4).
- Produz: `private jogarClasse(player: Player, carta: ClassCard, events: string[]): void` e `private perderClasse(player: Player, events: string[]): void`.

- [ ] **Passo 1: testes que falham**
  - Equipar um segundo elmo devolve o primeiro à mão.
  - Mago tentando equipar "Espada Curta +3" dá erro com `/Mago/`, e a carta fica na mão.
  - **Jogar classe:** `play` de uma classe no próprio turno, fora de combate:
    - `player.classe` é preenchida e a carta sai da mão;
    - aparecem o evento e a linha `classe_jogada`;
    - o estado do jogador mostra o poder com o bônus de classe.
  - Jogar classe na fase `FIGHT` dá erro.
  - **Trocar de classe:**
    - a classe antiga vai para `doorsDiscard`;
    - armas incompatíveis com a nova voltam para a mão;
    - aparece a linha `classe_trocada`.
  - **Perdeu a Classe**, aberta na Porta ou lançada com `play n @alvo`:
    - tira a classe e manda a carta para `doorsDiscard`;
    - sem classe, nada acontece.
  - **Classe revelada na Porta:**
    - vai para a mão;
    - a fase vira `OPTIONAL_TROUBLE`;
    - não há combate.
- [ ] **Passo 2:** ver falhar.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar a verificação completa e as três suítes de integração.

---

### Tarefa 8: Combate com janela, d20, derrota e morte (onda 3, 2ª)

**Arquivos:**
- Modificar: `server/game.ts`:
  - `startFight`;
  - `handleFight`;
  - `handleFlee`;
  - `handleProvoke`;
  - `handlePlay` e `handleMod` (marcam mudança);
  - `handleAccept`;
  - `applyDeath`, renomeado para `morrer`;
  - `handleEnd`, na volta com 3 cartas;
  - os handlers novos `ATRAPALHAR` e `PASSO`;
  - `getValidCommands`.
- Modificar: `scripts/test-integration.ts`, `scripts/test-suite-complete.ts` e `scripts/game-simulator.ts`. Eles constroem o `Game` com `{ janelaMs: 0 }` para não esperar.
- Teste: `server/game.combate.test.ts`. O ajudante `setup` aceita `opts`, e os testes usam `let t = 0; const now = () => t;`.

**Interfaces produzidas:**
- **Placar:** `private placar(f: FightState): { jogador: number; monstro: number }`.
  - Jogador: `playerPower + (helperPower ?? 0)`.
  - Monstro: `monsterPower + modifiers + monsterBonus`.
- **Janela:** `private janela(f: FightState): { aberta: boolean; restanteMs: number }`.
  - Participantes são os outros jogadores, exceto o atacante e quem está com `isDead`.
  - A janela está aberta se algum participante não está em `passaram` e `now() - ultimaMudanca < janelaMs`.
  - Sem participantes, está fechada.
- **Aviso do placar:** `private avisoPlacar(f: FightState, events: string[]): void`. Empurra `Placar: ${jogador} contra ${monstro}.`. Em caso de empate, acrescenta ` Empate: se ficar assim, vai para o d20.` (desenho 5.3).
- **Mudança:** `private mudou(f: FightState, events: string[]): void`, que faz `ultimaMudanca = now()`, `passaram = []` e chama `avisoPlacar`.
  - É chamada por: carta jogada no combate, `mod`, `ATRAPALHAR`, ajuda aceita e `hab` dentro do combate (este a partir da Tarefa 9).
- **Morte:** `private morrer(p: Player, events: string[]): void`.
  - Nível 1.
  - Itens equipados, mão e classe vão para o descarte.
  - `isDead = true`.
  - Narra o momento `morte`.

**Regras** (desenho 5.3 e 5.4):
- **`startFight`:** preenche `monsterBonus: 0`, `ultimaMudanca: now()`, `passaram: []` e `provocado`. Quando há participantes, narra `janela` (com `segundos = janelaMs / 1000`) e chama `avisoPlacar`.
- **`ATRAPALHAR`:**
  - **Validação:** só quem não é o atacante, na fase `FIGHT`, e com carta `inst` que tenha `bonus`.
  - **Efeito:**
    - soma `bonus` em `monsterBonus`, sem contar em `modifierCount`;
    - a carta vai para o descarte;
    - narra `atrapalhou` e chama `mudou`.
- **`PASSO`:**
  - adiciona o jogador em `passaram`;
  - se a janela fechou, a luta é provocada e `placar.jogador > placar.monstro`, resolve a vitória na hora.
- **`FIGHT` com a janela aberta:** falha com `Aguarde: a janela fecha em ${Math.ceil(restanteMs / 1000)} s ou quando todos passarem.`
- **`FIGHT` com a janela fechada:**
  - jogador maior que monstro: vitória;
  - empate: cada lado rola `Math.floor(Math.random() * 20) + 1`, repetindo enquanto empatar; maior vence; narra `empate_d20`;
  - perdendo: `perdeu = true` e a resposta atual "Combate perdido. Use 'flee'".
- **`FLEE`:** rolam o d6 o atacante e, se houver ajuda aceita, o ajudante, cada um o seu.
  - 5 ou 6 escapa.
  - Quem falha:
    - `diferenca = Math.max(1, placar.monstro - placar.jogador)`;
    - se `diferenca > p.level`, chama `morrer(p, events)`;
    - senão, `changeLevel(p, -diferenca, events)` (já trava no Nível 1) e narra `derrota_niveis`.
  - Depois, `leaveFight`. A fase vira `END_TURN`, então ninguém saqueia.
  - A carta de fuga (`escape`, a Fuga por Teleporte) continua como hoje em `handlePlay`: sai do combate sem rolar, mesmo com a janela aberta.
- **Volta do morto** (`handleEnd`, para o próximo jogador morto): compra `CARTAS_AO_VOLTAR` de Tesouro e narra `renascer` com `quantidade: 3`.
- **Partida sem participantes:** `provoke` vencendo resolve na hora, como hoje.

- [ ] **Passo 1: testes que falham.** Partida de 2 jogadores e relógio injetado, salvo indicação.
  - **Janela e foco 1:** p1 abre um monstro e manda `fight` com `t = 0`:
    - falha com `/20 s/`;
    - `state.fight` continua igual.
  - Depois de `act(g, "p2", "PASSO")`, o `fight` resolve.
  - Com `t = 20_000` sem p2 responder, o `fight` resolve.
  - `ATRAPALHAR` de p2 com bônus 3:
    - `placar.monstro` sobe 3;
    - `passaram` volta a `[]`;
    - p2 pode atrapalhar de novo;
    - `modifierCount` continua 0.
  - **Foco 4:** dá erro e a carta fica na mão quando:
    - o próprio atacante tenta `ATRAPALHAR`;
    - a carta não tem bônus;
    - o comando vem fora de combate.
  - **Foco 2:** com p2 `isDead`, a janela está fechada e o `fight` resolve na hora.
  - **Aviso de empate:** um `ATRAPALHAR` que deixa o placar empatado devolve um evento com `/d20/`.
  - **Empate:** com `Math.random` mockado para d20 = 7 e 7, depois 12 e 9, o jogador vence (segunda rolagem). Ordem de cada rolagem: primeiro o monstro, depois o jogador.
  - **Derrota sem morte:** placar 6 contra 9, nível 5, fuga falha:
    - nível 2;
    - nenhum Tesouro novo;
    - fase `END_TURN`.
  - **Derrota com morte:** placar 3 contra 12, nível 4, fuga falha:
    - nível 1;
    - `equipped`, `hand` e `classe` vazios;
    - `isDead` verdadeiro.
  - **Volta:** quando o turno passa para quem morreu, ele recebe 3 cartas de Tesouro e `isDead` volta a falso.
  - **Ajudante:** p2 ajuda e a ajuda é aceita; a dupla perde e os dois falham na fuga. Com nível 3 e diferença 2, p2 vai para o Nível 1. Com nível 1 e diferença 2, p2 morre.
  - **Provocar:** em partida de 1 jogador, `provoke` vencendo resolve na hora. Em partida de 2, abre a janela, e o `PASSO` de p2 resolve a vitória.
- [ ] **Passo 2:** ver falhar.
- [ ] **Passo 3:** implementar e ajustar os 3 scripts de integração. Os testes antigos de `server/game.test.ts` que dependiam da morte por fuga ou do empate a favor do jogador passam a usar `{ janelaMs: 0 }` e as regras novas. Atualize só as asserções que o desenho mudou.
- [ ] **Passo 4:** rodar a verificação completa e as três suítes de integração.

---

### Tarefa 9: Habilidades de classe (onda 3, 3ª)

**Arquivos:**
- Modificar: `server/game.ts`:
  - nova seção `// === HABILIDADES ===`, com `private handleHab(action, events)` despachando por classe;
  - passivas em `startFight`, `morrer` e `playCurse`;
  - zerar `usosCombate` de todos em `startFight` e `usosTurno` em `handleEnd`.
- Teste: `server/game.habilidades.test.ts`

**Interfaces:**
- Consome: `placar`, `mudou`, `morrer` e `topoDaPorta` das tarefas anteriores.
- Produz: a ação `HAB`, com `cardIds`, `target` opcional (nome do jogador, ou `"fundo"` no Patrulheiro) e `privateEvents`.
- **Chaves de uso:** `furia`, `golpe`, `furto`, `inspirar`, `rastrear`, `fundo`, `banir`, `pacto` e `expulsar`. As de combate ficam em `usosCombate`; as de turno em `usosTurno`.

**Regras** (desenho 5.1):
- **Validação comum (foco 5):** os `cardIds` precisam ser distintos e estar na mão. Se não estiverem, é erro, e nenhuma carta é descartada. Habilidade de combate usada com a janela aberta chama `mudou`. Todo uso narra `habilidade`.
- **Guerreiro:** no próprio combate, 1 a 3 cartas, `playerPower += n`.
- **Ladrão:**
  - **Golpe:** no combate de outro jogador, 1 carta, `playerPower -= 2`.
  - **Furto:** no próprio turno, sem combate, 1 carta e um alvo.
    - d6 de 4 a 6: pega o item equipado do alvo com bônus +3 ou menor e maior bônus entre esses, e põe na mão;
    - d6 de 1 a 3: perde 1 Nível.
- **Bardo:** em qualquer combate, 1 carta, `playerPower += 2`.
- **Patrulheiro:**
  - Na fase `OPEN_DOOR` do próprio turno, `hab` devolve em `privateEvents` o nome da carta do topo e marca `rastrear`.
  - Depois, `hab` com `target: "fundo"` move o topo para o fundo. Só é permitido com `rastrear` marcado e `fundo` ainda não usado.
- **Caçador:** em `startFight` com `provocado`, `playerPower += 3`.
- **Mago:**
  - Só no próprio combate, e o jogador precisa ter 3 cartas ou mais na mão.
  - Descarta a mão inteira e o monstro vai para o descarte.
  - O jogador compra os Tesouros do monstro, sem subir de Nível.
  - O combate termina e a fase vira `END_TURN`.
- **Bruxo:**
  - **Pacto:** no próprio combate e com nível 2 ou mais, perde 1 Nível e `playerPower += 4`.
  - **Praga** (passiva, em `playCurse`): maldição com `levels < 0` lançada pelo Bruxo tira 1 a mais.
- **Clérigo:** no próprio combate, contra monstro com `tags` incluindo `morto-vivo`, 1 a 3 cartas, `playerPower += 3 * n`.
- **Xamã:** em `startFight`, se for o menor Nível (empate conta), `playerPower += 3`.
- **Cavaleiro:** em `morrer`, mantém os 2 itens de maior bônus. Os outros vão para o descarte.

- [ ] **Passo 1: testes que falham.** Pelo menos um teste por classe, com os números acima. Além disso:
  - habilidade sem a classe certa dá erro;
  - segundo uso no mesmo combate ou turno dá erro;
  - `hab 2 2` com a mesma carta dá erro e não descarta nada;
  - Golpe e Bardo, usados por p2 no combate de p1, mudam o placar e zeram `passaram`;
  - a espiada do Patrulheiro não aparece em `events`, só em `privateEvents`.
- [ ] **Passo 2:** ver falhar.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar a verificação completa e as três suítes de integração.

---

### Tarefa 10: Limite de mão com descarte voluntário (onda 3, 4ª)

**Arquivos:**
- Modificar: `server/game.ts` (`handleEnd` e `handleDiscard`)
- Teste: `server/game.limite.test.ts`

**Regras** (desenho 5.7):
- **Primeiro `end` com mais de 5 cartas:**
  - falha com a mensagem `Você tem ${n} cartas (limite 5). Escolha ${n - 5} para descartar com discard <n>, ou digite end de novo para o sistema descartar as mais fracas.`;
  - marca `avisoLimite = true` e narra `descarte_escolha`.
- **Segundo `end`:** ordena a mão por `valorDaCarta(c, classe)` crescente e tira o excesso. A regra de destino continua a atual: vai para o jogador de menor nível, se for menor; senão, para o descarte.
- `avisoLimite` zera no fim do turno.
- `DISCARD` aceita `cardIds` com várias cartas; `cardId` continua valendo.

- [ ] **Passo 1: testes que falham**
  - Primeiro `end` com 7 cartas falha com `/Escolha 2/`, e o turno não passa.
  - Depois de `discard` de 2 cartas, o `end` passa normalmente.
  - Segundo `end` sem descartar: as 2 cartas de menor `valorDaCarta` saem. Se o jogador é Mago e tem "Espada Curta +3" na mão, ela é a primeira a sair.
  - A doação ao jogador de menor nível continua funcionando, com as cartas mais fracas.
  - `DISCARD` com `cardIds: [a, b]` descarta as duas.
- [ ] **Passo 2:** ver falhar.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar a verificação completa e as três suítes de integração.

---

### Tarefa 11: Cliente (onda 3, em paralelo às Tarefas 7 a 10)

**Arquivos:**
- Modificar: `client/commands.ts`:
  - comandos `hab`, `atrapalhar` e `passo`;
  - `discard` com várias cartas;
  - `help`, `rules`, `status` e `view all`.
- Modificar: `client/render.ts` (`renderFicha`) e `client/hand.ts` (`describeCard` e `nextStepHint`).
- Testes: `client/commands.test.ts`, `client/render.test.ts` e `client/hand.test.ts`

**Interfaces:**
- Consome: `CLASSES`, `ROTULO_ESPACO`, `classesCompativeis` e `bonusDeClasse` (Tarefa 3).
- Produz: `export function renderFicha(equipados: ItemCard[], classe?: ClassName): string[]` em `client/render.ts`. Devolve 1 linha de classe e 7 de espaço, na ordem Cabeça, Corpo, Pés, Mão, Mão, Acessório, Acessório. Espaço vazio aparece como `(vazio)`; item de duas mãos aparece nas duas linhas de Mão.

**Sintaxe dos comandos:**

| Comando | Mensagem enviada |
|---|---|
| `hab [n...] [@jogador]` | `{ kind: "HAB", cardIds, target? }` |
| `hab fundo` | `{ kind: "HAB", target: "fundo" }` |
| `atrapalhar <n>` | `{ kind: "ATRAPALHAR", cardId }` |
| `passo` | `{ kind: "PASSO" }` |
| `discard <n> [n...]` | `{ kind: "DISCARD", cardIds }` |

- [ ] **Passo 1: testes que falham**
  - Os 5 comandos enviam exatamente as mensagens da tabela, com os ids certos a partir dos números da mão.
  - `renderFicha([], undefined)` tem 8 linhas, 7 com `(vazio)`, e a primeira cita "nenhuma".
  - `renderFicha` com o Cajado do Relâmpago e a classe Mago mostra o cajado nas duas linhas de Mão e o bônus de classe na linha da classe.
  - `describeCard` de uma carta de classe traz a habilidade e os itens compatíveis.
  - `describeCard` de um item traz "Espaço:" com o rótulo e "Combina com:" com as classes.
  - `nextStepHint` no combate de outro jogador cita `atrapalhar` e `passo`. Hoje ela devolve `undefined` para quem não é o jogador ativo (`client/hand.ts:226`); essa saída antecipada passa a valer só fora de combate.
  - Para o atacante, com algum outro jogador fora de `state.fight.passaram`, `nextStepHint` diz que aguarda os outros (até 20 s). O cliente não tem o relógio do servidor, então a dica usa só `passaram`.
  - `rules` tem as seções Classes, Ficha, Combate (janela, d20, derrota, morte) e Limite de mão.
- [ ] **Passo 2:** ver falhar.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar a verificação completa.

---

### Tarefa 12: Verificação final (onda 4)

**Arquivos:** fora do repositório, no scratchpad da sessão: `partida-bot.mjs` e `sessao/piloto.py`.

- [ ] **Passo 1: ensinar o bot.**
  - Fora do próprio combate, quando a janela abre:
    - `ATRAPALHAR` com as cartas de bônus, se elas viram a luta;
    - senão, `PASSO`.
  - Como atacante, espera a janela fechar.
  - Joga a carta de classe quando não tem classe.
- [ ] **Passo 2: rodar 12 partidas de bots com todos os baralhos** e conferir as faixas do desenho, seção 7:

  | Medida | Faixa |
  |---|---|
  | Turnos por partida | 28 a 36 |
  | Vitórias contra monstros de nível 11 ou mais | 30% a 55% |
  | Mortes por partida | 1 a 3 |
  | Turnos com classe | mais de 50% |
  | Vitórias de quem está sem classe | menos de 30% |

  Fora da faixa: ajustar os números (bônus, quantidade de monstros altos) e repetir. Registrar os números finais.
- [ ] **Passo 3:** rodar a suíte inteira, tipos, lint, build e as três suítes de integração. Tudo verde.
- [ ] **Passo 4: partida no cliente real**, com o piloto respondendo `passo` nas janelas dos outros. Conferir na tela:
  - as linhas `[MESTRE]` novas;
  - a ficha em `status`;
  - a janela, o d20 e a derrota;
  - nenhum `[ERRO]` inesperado.
- [ ] **Passo 5:** relatar ao usuário o que mudou, os números das partidas e o que fica pendente (piadas das classes, enhancers). Não commitar: perguntar se ele quer o commit.
