# Classes candidatas

Catálogo de classes para escolher as 10 que vão entrar no jogo. Nada aqui está implementado. Os textos são de rascunho, em tom neutro; o texto final das cartas é outra tarefa.

---

## Base usada no equilíbrio

As habilidades foram pensadas para o jogo como ele funciona hoje:

- **Poder** = Nível + bônus dos itens equipados + efeitos temporários. Empate já é vitória do jogador, então "vence empates" não serve como habilidade.
- **Fuga:** d6, escapa com 5 ou 6 (1/3 de chance). Falhar é morrer: perde todos os itens equipados e 1 Nível; no turno seguinte compra 4 Portas e 4 Tesouros.
- As **penalidades escritas nos monstros** são só texto hoje: ao falhar a fuga, o servidor aplica sempre a mesma morte (`handleFlee` e `applyDeath` em `server/game.ts`). Por isso nenhuma habilidade depende de penalidade específica.
- **Instantâneos:** `play <n>` dá bônus ao lado que enfrenta o monstro, em qualquer combate; `mod <n>` muda o monstro (máx. 1 modificador por monstro).
- Sem limite de itens equipados. 1 carta de subir de Nível por turno. Limite de mão 5 no fim do turno.
- Maldições da mão podem ser lançadas em qualquer jogador, a qualquer momento.
- A ajuda em combate existe no servidor, mas não tem comando no cliente: nenhuma habilidade abaixo depende dela.

**Termos usados nas habilidades:**

- **Descartar N cartas:** cartas da mão, de qualquer tipo.
- **Seu combate:** combate em que você é o atacante. **Qualquer combate:** inclui o de outros jogadores.
- **1x por combate:** zera quando o combate termina. **1x por turno:** zera no começo de cada turno, de qualquer jogador.

---

## Resumo

| # | Classe | Papel | Precisa de dado novo? |
|---|--------|-------|------------------------|
| 1 | Guerreiro | ataque | não |
| 2 | Bárbaro | ataque (sacrifica item) | não |
| 3 | Cavaleiro | defesa (morte) | não |
| 4 | Paladino | ataque fixo, sem fuga | não |
| 5 | Samurai | recompensa | não |
| 6 | Monge | fuga | só a parte opcional (categoria "arma") |
| 7 | Ladrão | sabotagem e roubo | não |
| 8 | Assassino | ataque contra monstros grandes | não |
| 9 | Bardo | apoio | não |
| 10 | Mercenário | apoio pago | registrar quem jogou cartas no combate |
| 11 | Patrulheiro | controle das Portas | não |
| 12 | Caçador | ataque ao provocar | não |
| 13 | Arqueiro | ataque com dado | não |
| 14 | Explorador | tesouros melhores | não |
| 15 | Mago | evitar combate | não |
| 16 | Feiticeiro | controle de qualquer combate | não |
| 17 | Bruxo | troca Nível por poder; maldições | não |
| 18 | Necromante | usa monstros da mão | não |
| 19 | Clérigo | contra mortos-vivos; descarte | **sim: tag `morto-vivo`** |
| 20 | Inquisidor | defesa contra maldições | não |
| 21 | Druida | poder sem itens | não |
| 22 | Xamã | recuperação de quem está atrás | não |
| 23 | Alquimista | poções | **sim: categoria "poção" nos instantâneos** |
| 24 | Artífice | melhora itens | **sim: marca de aprimoramento no estado do jogador** |

"Dado novo" aqui é só o que a habilidade exige. O equipamento compatível exige, em qualquer classe, uma categoria nos itens (ver a seção sobre equipamento).

---

## Classes

### 1. Guerreiro

- **Descrição:** Combatente treinado com armas e armaduras. Resolve os problemas no corpo a corpo.
- **Habilidade proposta:** **Fúria de combate.** No seu combate, descarte até 3 cartas: +1 de poder por carta. 1x por combate.
- **Equipamento compatível:** Espada Curta +3, Espada Longa +4, Espada Lendária +7, Mata-Dragões +8, Escudo de Madeira +2, Escudo de Aço +4. Categorias: espada, escudo.

### 2. Bárbaro

- **Descrição:** Guerreiro selvagem que confia na força bruta mais do que na técnica.
- **Habilidade proposta:** **Golpe brutal.** No seu combate, descarte 1 item equipado: só neste combate, você recebe o dobro do bônus dele (ganho líquido igual ao bônus do item, que vai para o descarte). 1x por combate.
- **Observação:** troca um item permanente por força imediata. Vale mais quando o item seria perdido de qualquer jeito (morte iminente).
- **Equipamento compatível:** Machado de Batalha +5, Manoplas da Força +3, Armadura de Couro +1, Botas do Chute +3. Categorias: machado, manopla, armadura leve.

### 3. Cavaleiro

- **Descrição:** Guerreiro nobre de armadura pesada, treinado para resistir.
- **Habilidade proposta:** **Armadura de ofício.** Ao morrer, escolha até 2 itens equipados para manter; os outros vão para o descarte como de costume. Passiva.
- **Equipamento compatível:** Armadura de Placas +5, Cota de Malha +3, Escudo de Torre +6, Elmo de Ferro +1, Espada Longa +4. Categorias: armadura pesada, escudo, elmo.

### 4. Paladino

- **Descrição:** Guerreiro sagrado que segue um juramento e não recua diante do inimigo.
- **Habilidade proposta:** **Juramento.** +2 de poder em todos os seus combates. Em troca, você não pode rolar o dado de fuga: se perder o combate, morre. Cartas que fazem escapar (Fuga por Teleporte) ou vencer (Escudo Divino) continuam valendo. Passiva.
- **Observação:** troca a chance de 1/3 da fuga por +2 fixo em todo combate.
- **Equipamento compatível:** Espada Lendária +7, Escudo de Aço +4, Elmo Encantado +3, Amuleto da Invencibilidade +5. Categorias: espada, escudo, elmo, amuleto.

### 5. Samurai

- **Descrição:** Guerreiro disciplinado que busca vencer com um único golpe preciso.
- **Habilidade proposta:** **Golpe limpo.** Se você vencer o seu combate sem ter jogado nenhuma carta nem usado habilidade nele, compre 1 Tesouro a mais. Cartas jogadas por outros jogadores não contam. Passiva.
- **Equipamento compatível:** Espada Curta +3, Espada Longa +4, Elmo de Ferro +1, Armadura de Couro +1. Categorias: espada, armadura leve; futuras: katana, armadura laminada.

### 6. Monge

- **Descrição:** Lutador de artes marciais que treina corpo e mente e dispensa armas.
- **Habilidade proposta:** **Esquiva.** Antes de rolar a fuga, descarte até 3 cartas: +1 no dado por carta (com 3 cartas, escapa com 2 ou mais). 1x por combate.
- **Opcional:** **Mãos livres.** +2 de poder se você não tiver nenhuma arma equipada. Precisa da categoria "arma" nos itens.
- **Equipamento compatível:** Botas da Velocidade +1, Botas do Chute +3, Botas da Levitação +4, Manto Encantado (+1), Anel da Força +1. Categorias: botas, manto, anel.

### 7. Ladrão

- **Descrição:** Especialista em furtos e golpes pelas costas, que lucra com o azar dos outros.
- **Habilidade proposta:**
  - **Golpe pelas costas.** No combate de outro jogador, descarte 1 carta: ele recebe -2 de poder. 1x por combate.
  - **Furto.** No seu turno, fora de combate, descarte 1 carta e role o d6. De 4 a 6: pegue um item equipado de outro jogador com bônus +3 ou menor e coloque-o na sua mão. De 1 a 3: perca 1 Nível. 1x por turno.
- **Equipamento compatível:** Adaga +2, Capa +1, Botas da Velocidade +1, Anel do Poder +2. Categorias: adaga, capa, botas, anel.

### 8. Assassino

- **Descrição:** Matador silencioso que usa venenos e golpes precisos para derrubar alvos grandes.
- **Habilidade proposta:** **Veneno.** No seu combate, descarte 2 cartas: o monstro recebe menos metade do Nível dele (arredondado para baixo). Conta como o único modificador do monstro. 1x por combate.
- **Observação:** rende pouco contra monstros fracos e muito contra os grandes (Dragão Ancião, Nível 14, recebe -7). Se ficar forte demais, limitar a -5.
- **Equipamento compatível:** Adaga +2, Capa +1, Manto Encantado (+1), Anel da Força +1. Categorias: adaga, capa, manto; futuras: frasco de veneno, besta de mão.

### 9. Bardo

- **Descrição:** Artista viajante que inspira os outros com música e palavras.
- **Habilidade proposta:** **Inspirar.** Em qualquer combate, descarte 1 carta: o lado que enfrenta o monstro recebe +2. 1x por combate.
- **Observação:** funciona no próprio combate e no dos outros, o que abre espaço para acordos no chat sem precisar do comando de ajuda.
- **Equipamento compatível:** Capa +1, Anel do Poder +2, Coroa dos Reis +4, Espada Curta +3. Categorias: capa, anel, coroa; futura: instrumento musical.

### 10. Mercenário

- **Descrição:** Combatente de aluguel que luta por quem pagar melhor.
- **Habilidade proposta:** **Soldo.** Quando você joga um instantâneo de bônus no combate de outro jogador e ele vence, compre 1 Tesouro. 1x por combate.
- **Observação:** é uma forma de ajuda que já funciona hoje com `play`. O servidor precisa registrar quem jogou cartas em cada combate.
- **Equipamento compatível:** Espada Curta +3, Machado de Batalha +5, Cota de Malha +3, Escudo de Madeira +2, Elmo de Ferro +1. Categorias: armas comuns, armadura média, escudo, elmo.

### 11. Patrulheiro

- **Descrição:** Batedor dos ermos que descobre o perigo antes de encontrá-lo.
- **Habilidade proposta:** **Rastrear.** No seu turno, antes de abrir a Porta, olhe a carta do topo do baralho de Portas; deixe-a onde está ou coloque-a no fundo do baralho. 1x por turno.
- **Equipamento compatível:** Espada Curta +3, Armadura de Couro +1, Botas da Velocidade +1, Capa +1. Categorias: armadura leve, botas, capa; futura: arco.

### 12. Caçador

- **Descrição:** Especialista em perseguir e abater monstros escolhidos a dedo.
- **Habilidade proposta:** **Presa escolhida.** +3 de poder nos combates que você mesmo provocou (Procurar Encrenca com um monstro da mão). Passiva.
- **Equipamento compatível:** Machado de Batalha +5, Mata-Dragões +8, Armadura de Couro +1, Botas do Chute +3. Categorias: machado, armadura leve, botas; futuras: lança, armadilha.

### 13. Arqueiro

- **Descrição:** Atirador de longa distância que depende da mira.
- **Habilidade proposta:** **Mira.** No seu combate, descarte 1 carta e role o d6: some o resultado ao seu poder (+1 a +6). 1x por combate.
- **Observação:** rende em média +3,5 por 1 carta, mas é incerto; o Guerreiro tem +3 garantido por 3 cartas.
- **Equipamento compatível:** Armadura de Couro +1, Botas da Velocidade +1, Capa +1, Anel da Força +1. Categorias: armadura leve, botas, capa; futuras: arco, besta, aljava (não há arcos nos baralhos hoje).

### 14. Explorador

- **Descrição:** Aventureiro que vai mais fundo na masmorra em busca de tesouros melhores.
- **Habilidade proposta:** **Achados raros.** Os Tesouros que você compra por vencer um combate usam a faixa de tier do degrau acima do seu Nível (Nível 1 a 5 compra como 6 a 10; Nível 6 a 10 compra como 11 a 15). Do Nível 11 em diante, sem efeito. Passiva.
- **Observação:** forte no começo e some no fim. Não muda cartas, só a regra de compra no servidor.
- **Equipamento compatível:** Botas da Velocidade +1, Botas da Levitação +4, Capa +1, Amuleto Lendário (+4). Categorias: botas, capa, amuleto.

### 15. Mago

- **Descrição:** Estudioso da magia arcana que resolve combates com feitiços em vez de força.
- **Habilidade proposta:** **Banir.** No seu combate, descarte a mão inteira (mínimo 3 cartas): o monstro vai embora; você compra os Tesouros dele, mas não sobe de Nível. 1x por turno.
- **Equipamento compatível:** Varinha de Faíscas (+2), Cajado do Relâmpago (+4), Cajado do Arquimago (+6), Manto Encantado (+1). Categorias: varinha, cajado, manto.

### 16. Feiticeiro

- **Descrição:** Conjurador de magia inata, capaz de interferir em qualquer combate à distância.
- **Habilidade proposta:** **Distorcer.** Em qualquer combate, descarte 2 cartas: o monstro recebe +3 ou -3, à sua escolha. Não conta para o limite de 1 modificador por monstro. 1x por combate.
- **Equipamento compatível:** Varinha de Faíscas (+2), Anel do Poder +2, Elmo Encantado +3, Amuleto Lendário (+4). Categorias: varinha, anel, amuleto.

### 17. Bruxo

- **Descrição:** Conjurador que recebeu poder por meio de um pacto e domina maldições.
- **Habilidade proposta:**
  - **Pacto.** No seu combate, perca 1 Nível (não pode usar no Nível 1): +4 de poder neste combate. 1x por combate.
  - **Praga.** Quando você lança em outro jogador uma Maldição que tira Níveis, ela tira 1 Nível a mais. 1x por turno.
- **Observação:** se vencer com o Pacto, o Nível ganho repõe o perdido e sobram os Tesouros.
- **Equipamento compatível:** Amuleto Lendário (+4), Anel do Poder +2, Manto Encantado (+1), Cajado do Relâmpago (+4). Categorias: amuleto, anel, cajado.

### 18. Necromante

- **Descrição:** Mago que estuda a morte e usa os restos de monstros a seu favor.
- **Habilidade proposta:** **Erguer.** No seu combate, descarte 1 carta de Monstro da mão: some ao seu poder metade do Nível dele (arredondado para cima). 1x por combate.
- **Observação:** dá uso aos monstros parados na mão, que hoje só servem para Procurar Encrenca.
- **Equipamento compatível:** Cajado do Arquimago (+6), Manto Encantado (+1), Amuleto Lendário (+4), Adaga +2. Categorias: cajado, manto, amuleto; futura: grimório.

### 19. Clérigo

- **Descrição:** Sacerdote que canaliza poder divino, eficaz sobretudo contra mortos-vivos.
- **Habilidade proposta:**
  - **Expulsar mortos-vivos.** Contra monstro morto-vivo, descarte até 3 cartas: +3 de poder por carta. 1x por combate. **Precisa da tag `morto-vivo` nos monstros.**
  - **Ressurreição.** Quando for comprar Tesouros (por vitória ou evento), pode pegar a carta do topo da pilha de descarte de Tesouros no lugar de cada carta comprada, descartando 1 carta da mão para cada uma.
- **Observação:** sem o baralho "Horrores Mortos-Vivos", só 3 monstros contam (Esqueleto, Vampiro, Rei Lich).
- **Equipamento compatível:** Escudo de Madeira +2, Escudo de Cristal (+3), Cota de Malha +3, Elmo Encantado +3, Amuleto da Invencibilidade +5. Categorias: escudo, armadura média, elmo, amuleto; futuras: maça, símbolo sagrado.

### 20. Inquisidor

- **Descrição:** Caçador de hereges e feiticeiros, treinado para resistir à magia hostil.
- **Habilidade proposta:** **Anular maldição.** Quando uma Maldição atingir você (aberta na Porta ou lançada por alguém), descarte 2 cartas: a maldição não tem efeito. Vale também contra "Perdeu a Classe". 1x por turno.
- **Equipamento compatível:** Elmo de Ferro +1, Escudo de Aço +4, Espada Longa +4, Amuleto da Invencibilidade +5. Categorias: elmo, escudo, espada, amuleto.

### 21. Druida

- **Descrição:** Guardião da natureza que pode assumir a forma de um animal.
- **Habilidade proposta:** **Forma animal.** No seu combate, seu poder passa a ser o dobro do seu Nível, mais os instantâneos jogados; os itens equipados não contam. 1x por combate.
- **Observação:** serve de recuperação depois de morrer (sem itens). No fim do jogo fica parecido com o poder de quem tem muitos itens.
- **Equipamento compatível:** Cajado do Relâmpago (+4), Manto Encantado (+1), Armadura de Couro +1, Escudo de Madeira +2. Categorias: cajado, manto, couro e madeira (sem metal).

### 22. Xamã

- **Descrição:** Intermediário entre os vivos e os espíritos dos ancestrais.
- **Habilidade proposta:** **Ancestrais.** Se você for o jogador de menor Nível (ou empatado no menor), recebe +3 de poder nos seus combates. Passiva.
- **Observação:** ajuda quem está atrás. Em partida de 2 jogadores, vale sempre que você não estiver na frente.
- **Equipamento compatível:** Cajado do Relâmpago (+4), Amuleto Lendário (+4), Amuleto da Invencibilidade +5, Capa +1. Categorias: cajado, amuleto, capa.

### 23. Alquimista

- **Descrição:** Preparador de poções e elixires, que tira delas mais proveito que qualquer outro.
- **Habilidade proposta:**
  - **Dose dupla.** As poções que você joga dão +2 a mais, em qualquer combate. Hoje são poções: Poção de Cura, Poção da Força, Superpoção, Elixir do Poderio, Megapoção. Passiva. **Precisa da categoria "poção" nos instantâneos** (hoje só dá para reconhecer pelo nome).
  - **Bolsa de ingredientes.** Seu limite de mão é 6.
- **Equipamento compatível:** Anel da Força +1, Manto Encantado (+1), Escudo de Cristal (+3), Manoplas da Força +3. Categorias: anel, manto; futuras: bolsa de alquimista, frasco.

### 24. Artífice

- **Descrição:** Ferreiro e inventor que melhora o próprio equipamento.
- **Habilidade proposta:** **Aprimorar.** No seu turno, fora de combate, descarte 2 cartas: um item equipado ganha +1 de bônus enquanto continuar equipado. Cada item só pode ser aprimorado uma vez. 1x por turno.
- **Observação:** **precisa de uma marca de aprimoramento por item no estado do jogador**; as cartas não mudam. O aprimoramento se perde quando o item sai da mesa.
- **Equipamento compatível:** Manoplas da Força +3, Escudo de Aço +4, Elmo de Ferro +1, Cota de Malha +3, Botas do Chute +3. Categorias: manopla, armadura metálica, escudo, elmo.

---

## Como o equipamento compatível pode funcionar

| Opção | Como funciona | Prós e contras |
|-------|---------------|----------------|
| A. Bônus extra | Item compatível dá +1 a mais enquanto você tiver a classe. | Todos continuam usando todos os itens e a regra é curta; mas exige categoria em cada item e aumenta o poder, porque sem limite de itens quem junta muitos compatíveis ganha muito. |
| B. Exclusivo | Só a classe pode equipar os itens compatíveis. | Dá identidade forte; mas quem está sem classe (começo da partida, depois de "Perdeu a Classe") fica com cartas mortas, e quase todos os itens atuais cairiam em alguma lista, o que muda muito o equilíbrio. |
| C. Itens de classe novos | Cartas novas marcadas com uma classe (ex.: `classe: mago`) só dão bônus para ela; os itens atuais não mudam. | É como no jogo original e não mexe no que existe; mas não faz nada até alguém escrever essas cartas, e elas ficam mortas na mão de quem não tem a classe. |

**Recomendação:** opção A, com teto de +3 por jogador e um campo de categoria nos itens. A opção C pode entrar depois como expansão, sem conflito com A.

---

## Regras gerais de classe propostas

1. **Origem.** As Classes são cartas do baralho de Portas (tipo novo `class`), 1 cópia de cada uma das 10 escolhidas. Hoje há 18 cartas de Porta de tier 1 (somando os dois baralhos), e no Nível 1 a 5 só se compra tier 1: com as 10 classes em tier 1, elas seriam cerca de 36% das Portas no começo. Sugestão: 5 em tier 1 e 5 em tier 2.
2. **Ao aparecer.** Classe revelada ao abrir a Porta vai para a sua mão; não há combate, e o turno segue para Procurar Encrenca ou Saquear. Classe comprada ao saquear também vai para a mão.
3. **Jogar a classe.** No seu turno, fora de combate, com `play <n>`. A classe fica na mesa, à vista de todos, e não conta no limite de mão. Na mão, ela conta como qualquer carta.
4. **Uma classe por jogador.** Jogar outra classe descarta a atual.
5. **Abandonar.** Você pode descartar a sua classe a qualquer momento fora de combate. Durante o combate não pode (evita, por exemplo, o Paladino largar o Juramento só para rolar a fuga).
6. **"Perdeu a Classe".** A classe do alvo vai para o descarte de Portas. Quem não tem classe não sofre nada, como já diz o texto atual da carta. A carta precisa de um campo mecânico (ex.: `loseClass: true`), porque hoje só tem texto.
7. **Morte.** A classe continua com você. Os itens se perdem como hoje (exceto o que a habilidade do Cavaleiro salvar).
8. **Uso das habilidades.** Habilidades de combate só podem ser usadas com o combate aberto, antes de `fight` ou `flee` resolverem. Cartas descartadas para pagar habilidades vão para o descarte do baralho de origem. Sugestão de interface: um comando novo (ex.: `hab`) e a classe exibida em `status` e `view all`.

---

## Lacunas nos dados das cartas

1. **Monstros não têm tag.** `MonsterCard` (`shared/types.ts`) não tem campo de tipo. Neste catálogo só o Clérigo precisa (`morto-vivo`); as outras tags servem para classes ou itens futuros (o Mata-Dragões, por exemplo, não tem efeito contra dragões). Proposta pelo nome e texto das cartas:
   - `morto-vivo`: Esqueleto, Vampiro, Rei Lich (Portas Clássicas); Zumbi, Esqueleto Guerreiro, Cria de Vampiro, Carniçal, Lich, Cavaleiro da Morte (Horrores Mortos-Vivos).
   - `dragão`: Dragão Ancião.
   - `demônio`: Senhor Demônio.
   - `fera`: Rato Gigante, Javali Selvagem, Kraken Gigante.
   - `humanoide`: Goblin Mirrado, Bandido, Kobold Guerreiro, Orc Guerreiro, Mago Sombrio.
   - sem tag clara: Cubo Gelatinoso, Minotauro.
2. **Itens não têm categoria.** A categoria hoje só existe pelo nome, na arte do cliente (`ITEM_ART` em `client/render.ts`), e as armas (Adaga, espadas, Machado de Batalha, Mata-Dragões) não casam com nenhuma. O baralho "Artefatos Mágicos" tem os campos `slot` e `size`, que não existem em `ItemCard` nem no baralho "Tesouros Clássicos" (e o Amuleto Lendário está como `slot: headgear`). Proposta: um campo `category` em todos os itens.
3. **Instantâneos não têm categoria** (poção, pergaminho, feitiço). O Alquimista depende disso.
4. **Não existe tipo de carta para classe.** `DoorCardType` é só `monster | curse | event`.
5. **"Perdeu a Classe" não tem efeito mecânico**, só texto.
6. **Id repetido entre baralhos (correção em andamento).** No último commit, "Mago Sombrio" (Portas Clássicas) e "Maldição da Fraqueza" (Horrores Mortos-Vivos) têm o mesmo id `D103`, e `mergeDecks` (`shared/deck-loader.ts`) junta os baralhos sem checar repetição. Na cópia de trabalho atual, outra tarefa já renumerou Horrores Mortos-Vivos para D501 a D508 e criou um teste de ids únicos (`shared/deck-loader.test.ts`). Os ids de Tesouro (T101 a T107 nos dois baralhos) só não colidem porque um dos lados tem `repeat` e ganha sufixo `-1`, `-2`; o mesmo teste cobre esse caso.
7. **Nome repetido com efeito diferente.** Há duas "Maldição da Fraqueza": uma dá -2 de poder no próximo combate (Portas Clássicas), a outra tira 2 Níveis (Horrores Mortos-Vivos).
8. **Penalidades citam tamanhos que quase não existem.** "Item pequeno", "item grande" e "item de mão" aparecem nos monstros, mas só os itens de "Artefatos Mágicos" têm `size`. Hoje não importa, porque as penalidades não são aplicadas.
