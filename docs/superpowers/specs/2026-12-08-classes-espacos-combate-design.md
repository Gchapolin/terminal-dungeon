# Classes, espaços de equipamento e combate com risco

Data: 2026-12-08. Estado: aprovado pelo usuário.

**Escolhas minhas para conferir:**
- a janela sem timer, com ida e volta (5.3 e 6.4);
- quem está sem classe equipa qualquer arma (5.2);
- "3 cartas novas" lidas como 3 de Tesouro (5.4);
- todos os baralhos por padrão (5.5);
- os Tesouros continuam por faixa de nível (5.6);
- o Clérigo sem Ressurreição (5.1);
- a espiada privada do Patrulheiro e a espera com jogador desconectado (6.4).

## 1. Intenção

O jogo hoje não tem montagem de personagem nem risco no combate. A primeira dúvida do usuário ao jogar foi "como eu monto minha build como personagem?", e a simulação mostrou que, com as regras atuais, o jogador vence 100% das lutas contra a Porta e ninguém morre (seção 9).

O objetivo é dar ao jogo a pegada cômica do Munchkin, sem copiar nomes nem textos dele:
- **Personagem:** classe, ficha com espaços de equipamento e itens que combinam com a classe.
- **Combate:** monstros que podem vencer, outros jogadores que atrapalham ou ajudam, e derrota que custa caro.
- **Toda carta precisa ser útil** (regra do usuário).

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
- 10 classes jogáveis, em carta, com uma habilidade cada.
- Ficha de equipamento com espaços fixos e bônus para itens da classe.
- Combate com risco real: pilha de Porta aleatória, empate no d20, janela para atrapalhar e ajudar, penalidade pela diferença e morte que zera o personagem.
- Limite de mão com descarte voluntário e descarte automático da carta mais fraca.
- O Mestre narra todos os eventos novos, como já faz hoje (`server/mestre.ts`).

**Não objetivos (ficam fora desta entrega)**
- Textos e piadas das classes: pendência do usuário, para depois. As classes saem com texto funcional, sem piada.
- Mais de uma classe por jogador, raças, venda de itens por nível e "mochila" na mesa.
- Mudar a condição de vitória: continua o Nível 15, alcançado de qualquer forma.

**Anti-objetivos (seria um fracasso mesmo funcionando)**
- Mago com espada: a classe tem que limitar as armas.
- Jogo travado esperando alguém que saiu ou não responde.
- Classe que deixa o jogador mais fraco do que ficar sem classe.
- Nomes, textos ou cartas copiados do Munchkin.

## 3. Restrições

- **Servidor autoritativo:** a máquina de estados em `server/game.ts` decide tudo, e os eventos saem como lista de textos. O cliente só mostra e envia comandos.
- **Repositório:** TypeScript ESM, vitest, zod (`shared/schemas.ts`), YAML dos baralhos em `decks/`. O repositório usa CRLF.
- **Testes:** todo código novo precisa de teste, e a suíte inteira tem que passar antes de dar a tarefa por pronta.
- **Dependências:** nenhuma dependência nova.
- **Textos:** todos em pt-BR, sem emoji.

## 4. Abordagens consideradas

| Tema | Opções | Escolha e motivo |
|---|---|---|
| Como se ganha classe | (a) carta no baralho de Porta; (b) escolha no início | (a), decisão do usuário: é como no original e permite trocar. |
| Equipamento | (a) sem limite (hoje); (b) espaços fixos | (b), decisão do usuário: dá forma à montagem. |
| Ligação entre classe e item | (a) +1 para item compatível; (b) só item compatível pode ser usado; (c) itens novos de classe | (a) com restrição, decisão do usuário: +1 para compatível, e restrição só nas mãos (ver próxima linha). |
| Alcance da restrição | (a) todos os espaços; (b) só as mãos; (c) como no original, escrita em alguns itens | (b), confirmada pelo usuário ("não quero mago com espada"): com (a) a classe vira penalidade (seção 9), e (b) já resolve o mago com espada. |
| Que monstro aparece | (a) sorteio por faixa de nível (hoje); (b) pilha embaralhada, compra do topo | (b), decisão do usuário. |
| Empate | (a) jogador vence (hoje); (b) monstro vence (original); (c) d20 contra d20 | (c), decisão do usuário. |
| Derrota | (a) fuga falhou é morte (hoje); (b) castigo da carta (original); (c) perde níveis pela diferença | (c), decisão do usuário, mantendo a rolagem de fuga (minha recomendação, aceita). |
| Morte | (a) original: perde itens e mão, mantém nível e classe; (b) volta ao começo sem nada | (b), decisão do usuário. O gatilho foi proposta minha, aceita: a derrota é maior que o nível. |
| Janela para atrapalhar | (a) timer no servidor (`server/index.ts`) que manda uma ação ao motor; (b) fecha só quando todos passam; (c) prazo checado no motor quando o atacante age | (c), escolha minha a confirmar: não precisa de timer nem de mudança de arquitetura, e não trava o jogo (ver 6.4). |

## 5. O que foi decidido

### 5.1 Classes

**As 10 classes**, 2 por tipo, sem os Artesãos (decisão do usuário):

| Tipo | Classes |
|---|---|
| Combatentes | Guerreiro, Cavaleiro |
| Furtivos | Ladrão, Bardo |
| Batedores | Patrulheiro, Caçador |
| Arcanos | Mago, Bruxo |
| Divinos | Clérigo, Xamã |

As habilidades vêm de `docs/ABOUT_GAME/classes-candidatas.md`, com as mudanças desta seção.

| Classe | Habilidade | Quando |
|---|---|---|
| Guerreiro | **Fúria:** descarta até 3 cartas, +1 de poder por carta. 1x por combate. | No próprio combate. |
| Cavaleiro | **Armadura de ofício:** ao morrer, mantém até 2 itens equipados. Passiva. | Na morte (exceção à morte que zera tudo, 5.4). |
| Ladrão | **Golpe pelas costas:** descarta 1 carta, o atacante recebe -2. 1x por combate. **Furto:** descarta 1 carta e rola d6; de 4 a 6 pega um item equipado de outro jogador com bônus +3 ou menor, de 1 a 3 perde 1 Nível. 1x por turno. | O golpe na janela do combate de outro jogador; o furto no próprio turno, fora de combate. |
| Bardo | **Inspirar:** descarta 1 carta, +2 para o lado que enfrenta o monstro. 1x por combate. | Em qualquer combate, dentro da janela. |
| Patrulheiro | **Rastrear:** olha a carta do topo da Porta e pode mandá-la para o fundo. 1x por turno. | No próprio turno, antes de `open`. |
| Caçador | **Presa escolhida:** +3 nos combates que ele mesmo provocou com `provoke`. Passiva. | Ao provocar. |
| Mago | **Banir:** descarta a mão inteira (mínimo 3 cartas), o monstro vai embora; recebe os Tesouros, mas não sobe de nível. 1x por turno. | No próprio combate. |
| Bruxo | **Pacto:** perde 1 Nível (não pode no Nível 1) e ganha +4. 1x por combate. **Praga:** maldição que tira Níveis, lançada por ele, tira 1 a mais. | O pacto no próprio combate; a praga ao lançar maldição. |
| Clérigo | **Expulsar mortos-vivos:** contra monstro morto-vivo, descarta até 3 cartas, +3 por carta. 1x por combate. | No próprio combate. |
| Xamã | **Ancestrais:** +3 nos próprios combates enquanto for o jogador de menor Nível (empate conta). Passiva. | Sempre. |

A habilidade **Ressurreição** do Clérigo, que pega Tesouros da pilha de descarte, saiu: exige escolha no meio da compra e não muda o equilíbrio (decisão minha).

**Regras da classe**
- **Como chega:** a classe é uma carta de Porta (tipo novo `class`), 1 cópia de cada. Quando revelada ao abrir a Porta, vai para a mão e o turno segue como uma Porta sem monstro. No saque, também vai para a mão.
- **Como entra em jogo:** `play <n>`, no próprio turno e fora de combate. A classe fica na mesa e não conta no limite de mão.
- **Uma por jogador** (decisão do usuário). Jogar outra classe troca: a anterior vai para o descarte de Portas.
- **Ao pegar ou trocar de classe:** armas e escudos incompatíveis com a classe voltam para a mão, e o Mestre avisa. Vale também para a primeira classe de quem estava sem classe (decisão do usuário, depois da primeira partida).
- **Perdeu a Classe:** a classe do alvo vai para o descarte. A carta ganha um campo mecânico, `loseClass: true`, e o efeito passa a acontecer.
- **Comando:** `hab [n...]` usa a habilidade, e os números são as cartas a descartar quando ela pede descarte. O Mestre narra cada uso.
- **Exibição:** a classe aparece em `status`, `view all` e `descricao`.
- **Tag de monstro:** o Clérigo precisa da tag `morto-vivo`, aplicada a Esqueleto, Vampiro, Rei Lich, Zumbi, Esqueleto Guerreiro, Cria de Vampiro, Carniçal, Lich e Cavaleiro da Morte.

### 5.2 Espaços de equipamento

**Ficha** (decisão do usuário): cabeça 1, corpo 1, pés 1, mãos 2, acessórios 2.

| Espaço | Itens |
|---|---|
| Cabeça | Elmo de Ferro, Elmo Encantado, Coroa dos Reis |
| Corpo | Armadura de Couro, Cota de Malha, Armadura de Placas |
| Pés | Botas da Velocidade, Botas do Chute, Botas da Levitação |
| Uma mão | Adaga, Espada Curta, Varinha de Faíscas, Escudo de Madeira, Escudo de Aço, Escudo de Cristal, Escudo de Torre |
| Duas mãos | Espada Longa, Machado de Batalha, Espada Lendária, Mata-Dragões, Cajado do Relâmpago, Cajado do Arquimago |
| Acessório | Anel da Força, Anel do Poder, Capa, Manto Encantado, Manoplas da Força, Amuleto Lendário, Amuleto da Invencibilidade |

- **Campo novo:** todo item ganha um campo de espaço. Hoje só `decks/treasures/treasure_02.yaml` tem `slot`, com valores em inglês. Esses valores passam para o novo campo, e o Amuleto Lendário, que hoje está como `headgear`, vira acessório.
- **Armas de duas mãos com +3:** proposta minha, confirmada pelo usuário. Sem isso, só 5% a 10% das montagens usavam essas armas.

  | Item | Hoje | Novo |
  |---|---|---|
  | Espada Longa | +4 | +7 |
  | Machado de Batalha | +5 | +8 |
  | Espada Lendária | +7 | +10 |
  | Mata-Dragões | +8 | +11 |
  | Cajado do Relâmpago | +4 | +7 |
  | Cajado do Arquimago | +6 | +9 |

  Os nomes que trazem o bônus, como "Espada Longa +4", mudam junto.
- **Espaço ocupado:** equipar num espaço ocupado troca os itens, e o antigo volta para a mão. Com as duas mãos ocupadas, ao equipar um item de uma mão sai o mais fraco. Um item de duas mãos tira o que houver nas duas.
- **Restrição:** só nas mãos. Arma ou escudo fora da lista da classe não pode ser equipado. Quem está sem classe equipa qualquer arma; decisão minha, que o usuário pode trocar.
- **Bônus de classe:** cada item equipado compatível com a classe dá +1, até +3 no total. Vale para qualquer espaço.
- **Item sem uso:** o item que volta para a mão conta como a carta mais fraca no descarte automático (5.6).

**Listas de compatibilidade** (as do catálogo, com o Clérigo ajustado porque era a classe mais fraca na simulação):

| Classe | Itens compatíveis |
|---|---|
| Guerreiro | Espada Curta, Espada Longa, Espada Lendária, Mata-Dragões, Escudo de Madeira, Escudo de Aço |
| Cavaleiro | Armadura de Placas, Cota de Malha, Escudo de Torre, Elmo de Ferro, Espada Longa |
| Ladrão | Adaga, Capa, Botas da Velocidade, Anel do Poder |
| Bardo | Capa, Anel do Poder, Coroa dos Reis, Espada Curta |
| Patrulheiro | Espada Curta, Armadura de Couro, Botas da Velocidade, Capa |
| Caçador | Machado de Batalha, Mata-Dragões, Armadura de Couro, Botas do Chute |
| Mago | Varinha de Faíscas, Cajado do Relâmpago, Cajado do Arquimago, Manto Encantado |
| Bruxo | Amuleto Lendário, Anel do Poder, Manto Encantado, Cajado do Relâmpago |
| Clérigo | Escudo de Madeira, Escudo de Cristal, Escudo de Aço, Escudo de Torre, Cota de Malha, Elmo Encantado, Amuleto da Invencibilidade |
| Xamã | Cajado do Relâmpago, Amuleto Lendário, Amuleto da Invencibilidade, Capa |

### 5.3 Combate

- **Pilha de Porta:** o baralho de Porta é embaralhado e a compra é do topo, como um baralho físico. Quando acaba, o descarte volta embaralhado. O sorteio por faixa de nível (`drawCardWithTier`, `shared/deck-loader.ts:136`) deixa de valer para Portas. Os Tesouros continuam por faixa; decisão minha, para um jogador de nível 1 não tirar Mata-Dragões logo de cara.
- **6 monstros novos:** níveis 15, 16, 17, 18, 19 e 20 (proposta minha, aceita), num baralho novo em `decks/doors/`.
  - Recompensa: 15 a 17 dão +2 Níveis e 4 Tesouros; 18 a 20 dão +3 Níveis e 5 Tesouros.
  - Nomes, textos e linhas do Mestre são originais e escritos por quem implementar. Não são as piadas das classes, que estão adiadas.
- **Janela do combate:** detalhes em 6.4.
  - Quando o monstro aparece, por Porta ou por `provoke`, o Mestre mostra o poder do jogador contra o do monstro e avisa os outros jogadores.
  - Cada um pode **atrapalhar**, com `atrapalhar <n>`: joga uma carta de bônus a favor do monstro, como no original. Hoje o bônus sempre vai para quem luta (`server/game.ts:553`). Também pode **ajudar** (`ajudar [oferta]` no cliente, ação HELP do motor), **usar habilidade de classe** (Bardo, Ladrão) ou **passar** (`passo`).
  - O atacante pode jogar cartas, usar `hab`, pedir ajuda e aceitar ou recusar.
  - **Ida e volta** (decisão minha, igual ao modelo da seção 9):
    - Todos podem agir várias vezes enquanto a janela está aberta, e jogar várias cartas, inclusive o atacante.
    - Cada mudança no combate reinicia o prazo de 20 segundos e zera os `passo`: carta jogada, habilidade, ajuda aceita. Depois da última mudança, todos os outros jogadores precisam passar de novo.
    - Como cada ação gasta uma carta, a disputa termina.
  - **Limite de modificador:** `atrapalhar` com carta de bônus não conta no limite de 1 modificador de monstro, que continua valendo só para cartas que mexem no monstro, como a Armadilha de Graxa.
  - **Monstro extra (decisão do usuário, depois da primeira partida):** `atrapalhar <n>` com uma carta de monstro da mão junta esse monstro à luta de outro jogador. O lado do monstro soma o Nível dele. Se quem luta vencer, leva os Níveis e os Tesouros dos dois monstros; se perder, a penalidade da fuga usa a diferença total. No máximo 1 monstro extra por luta. Os dois vão para o descarte de Porta quando a luta acaba, e o Banir do Mago compra os Tesouros dos dois.
- **Resolução** (`fight`):
  - **Vitória:** o poder do lado do jogador maior que o do monstro. O jogador sobe os níveis da carta e compra os Tesouros, como hoje.
  - **Empate:** d20 do monstro contra d20 do jogador; quem tira mais vence, e empate no dado rola de novo. Quando a disputa está empatada, a mensagem da janela avisa que ela vai para o d20. Assim todos decidem ajudar ou atrapalhar naquele momento, sem uma segunda janela; decisão minha.
  - **Derrota:** o jogador rola a fuga com `flee`: d20 contra o d20 do monstro, quem tira mais vence e empate rola de novo (decisão do usuário, depois da primeira partida; antes era 5 ou 6 no d6). Fuga por Teleporte continua valendo. Se a fuga falha, perde Níveis iguais à diferença de poder (mínimo 1, sem cair abaixo do Nível 1). Não ganha Tesouro e não pode saquear naquele turno.
  - **Morte:** quando a diferença é maior que o Nível do jogador.
  - **Quem ajuda corre o mesmo risco** (decisão do usuário, como no original). Se a dupla perde, os dois rolam a fuga, cada um o seu d20 contra um d20 do monstro. Quem falha perde os Níveis da diferença, e a morte de cada um é calculada pelo próprio Nível. Quem ajuda não sobe de Nível quando a dupla vence, como hoje.
- **Provocar:** abre a mesma janela. Se ao fechar o jogador estiver vencendo, resolve sozinho, como já acontece hoje.

### 5.4 Morte

Decisão do usuário:
- O personagem volta ao Nível 1.
- Perde os itens equipados, a mão e a classe; tudo vai para o descarte.
- Na vez seguinte ganha 3 cartas de Tesouro (leitura minha de "3 cartas novas").
- A habilidade do Cavaleiro é a única exceção: ele mantém até 2 itens.

### 5.5 Baralhos em jogo

- **Padrão novo:** a partida passa a usar todos os baralhos de `decks/` por padrão. Hoje o padrão é só `door_01` e `treasure_01` (`server/lobby.ts:52`); decisão minha.
- **Por quê:** sem isso, Mago, Bruxo e Xamã ficam sem nenhuma arma compatível, porque todas estão em `treasure_02`. O Clérigo só encontraria 3 dos 9 mortos-vivos.
- **Cartas novas:** as 10 classes e os 6 monstros novos entram em arquivos novos em `decks/doors/`.

### 5.6 Pilha de Tesouros

Sem mudança: continua o sorteio por faixa de nível.

### 5.7 Limite de mão

- **Descarte voluntário:** ao digitar `end` com mais de 5 cartas, o Mestre informa quantas sobram e pede para escolher. O jogador usa `discard <n>` (já existe, `server/game.ts:691`) ou joga cartas.
- **Descarte automático:** se o jogador digitar `end` de novo sem resolver, o sistema escolhe as mais fracas, nesta ordem: item que não pode ser usado (0); monstro e maldição; evento; item e instantânea pelo bônus; classe; Suba um Nível por último.
- **Destino do excesso:** continua a regra atual. Vai para o jogador de menor Nível, se for menor que o seu; senão é descartado. Hoje o servidor pega as cartas mais antigas (`server/game.ts:779`).

### 5.8 Vitória

Sem mudança: o Nível 15 vence, alcançado de qualquer forma (`server/game.ts:860`).

### 5.9 Cliente

- **`status` e `view all`:** mostram a classe, a ficha com os espaços e o poder com o bônus de classe separado.
- **Comandos novos:** `hab`, `atrapalhar` e `passo`, com ajuda e regras (`rules`) atualizadas e dicas do Mestre para os novos momentos.
- **`descricao`:** cobre cartas de classe e diz em que espaço cada item entra e para quais classes ele é compatível.

### 5.10 Mestre

Momentos novos de narração em `server/mestre.ts`:
- classe jogada, trocada e perdida;
- habilidade usada;
- abertura da janela;
- alguém atrapalhou;
- alguém ajudou;
- empate no d20;
- derrota com perda de Níveis;
- morte com reinício;
- volta com 3 cartas.

Cada monstro novo também ganha uma linha própria, como os de hoje.

## 6. O que fica com quem implementar

1. Nomes dos campos e dos tipos novos (por exemplo `slot`, `tags`, `classe` no jogador), seguindo `shared/types.ts` e `shared/schemas.ts`.
2. Nomes, textos e linhas do Mestre dos 6 monstros novos e das 10 cartas de classe, em tom de jogo e sem piada elaborada, porque as piadas das classes estão adiadas.
3. Como mostrar a ficha no terminal, seguindo o estilo de caixas atual (`client/render.ts`).
4. **A janela, abordagem (c):** o estado do combate guarda o momento da última mudança e quem passou depois dela. O `fight` do atacante só resolve quando todos os outros passaram desde a última mudança ou se passaram 20 segundos sem mudança. Antes disso, responde "aguarde, a janela fecha em N s". O relógio entra no motor por injeção, para os testes controlarem o tempo. Partida com um só jogador não abre janela.
   - **Jogador desconectado:** o motor não sabe quem está conectado, então numa partida com alguém desconectado cada luta espera os 20 segundos. É um limite aceito; dá para resolver depois, se incomodar.
   - **Espiada do Patrulheiro:** é privada. O resultado da ação ganha eventos só para quem agiu, entregues pelo mesmo caminho dos sussurros (`server/index.ts:738`).
5. A ordem de aplicação dos modificadores, respeitando o limite atual de 1 modificador de monstro por combate (`server/game.ts:544`).

## 7. Como verificar

- **Testes de unidade** (vitest) para cada regra nova:
  - espaços, troca, restrição e bônus;
  - classes e habilidades;
  - pilha de Porta;
  - janela com relógio injetado;
  - d20, penalidade, morte e volta;
  - descarte voluntário e automático;
  - narração do Mestre.
- **Suítes que precisam continuar passando:** `npx vitest run --exclude '.claude/**'`, `npx tsc --noEmit -p .`, `npm run -s test:integration`, `test:complete` e `test:simulate`.
- **Bots:** o bot (`partida-bot.mjs`) precisa aprender a responder a janela. A partir daí, partidas de bots conferem o equilíbrio contra estas faixas, tiradas do modelo da seção 9:
  - partida entre 28 e 36 turnos;
  - vitória contra monstros de nível 11 ou mais entre 30% e 55%;
  - 1 a 3 mortes por partida;
  - jogadores com classe em mais da metade dos turnos;
  - quem está sem classe vence menos de 30% das partidas.

  Fora dessas faixas, ajustar números (bônus, quantidade de monstros altos) antes de entregar.
- **Partida real:** uma partida no cliente de verdade, como as anteriores, para conferir textos e o fluxo da janela.

## 8. Fora desta entrega (registrado para depois)

- Textos e piadas das classes (pendência do usuário).
- Cartas que fortalecem monstro (enhancers): por enquanto se atrapalha com as cartas de bônus que já existem.
- Duas cartas com o nome "Maldição da Fraqueza" e efeitos diferentes (D120 e D503).

## 9. Base numérica

O modelo joga partidas de 2 jogadores com as cartas reais, 3000 por cenário. Fica em `/private/tmp/claude-501/s/365604613809/scratchpad/equilibrio/sim.mjs`; o scratchpad é temporário, então os números importantes estão aqui.

Dois limites do modelo:
- não inclui as habilidades das classes;
- o adversário atrapalha sempre que isso vira a luta.

| Cenário | Turnos | Vitórias contra monstros fortes | Mortes por partida | Com classe | Vitórias de quem está sem classe |
|---|---|---|---|---|---|
| Hoje | 20,7 | 100% | 0 | - | - |
| Espaços e classe com restrição em tudo | 26,2 | 99% | 0 | 33% | 59% |
| Espaços e classe com restrição só nas mãos, duas mãos +3 | 26,0 | 100% | 0 | 57% | 22% |
| O anterior, mais pilha, d20, diferença e adversário que atrapalha | 29,3 | 48% | 0 | 51% | 26% |
| O anterior, mais morte que zera, 3 cartas e 6 monstros de 15 a 20 | 31,8 | 37% | 2,4 | - | - |

Neste último cenário, as mortes acontecem quase só até o Nível 7. A partir do Nível 8, elas ficam em cerca de 0,1 por partida, por causa do gatilho da morte e da pilha aleatória.
