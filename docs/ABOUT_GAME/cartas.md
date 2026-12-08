# Cartas do Terminal Dungeon

Todas as cartas dos baralhos, geradas de `decks/*/*.yaml`, de `shared/classes.ts` e das falas do Mestre (`server/mestre.ts`).

Como editar:
- Não mude o código da carta (D001, T102...): é por ele que o texto volta para o jogo.
- Escreva o que quiser em "Detalhes novos" e altere qualquer outro campo. Depois eu passo para os baralhos.
- Os campos sem marca mudam as regras (Nível, Bônus, Espaço, Efeito...). Os marcados "só texto" aparecem na carta, mas o jogo não aplica: a derrota hoje custa Níveis pela diferença, não a Penalidade do Monstro.
- "Cópias" é quantas vezes a carta aparece no baralho.
- Na fala do Mestre, {jogador} vira o nome de quem abriu a Porta.

| Baralho | Arquivo | Nome | Cartas diferentes | Cópias no total |
|---|---|---|---|---|
| Porta | `door_01` | Portas Clássicas | 29 | 32 |
| Porta | `door_02` | Horrores Mortos-Vivos | 8 | 11 |
| Porta | `door_03` | Classes | 10 | 10 |
| Porta | `door_04` | Monstros Lendários | 6 | 6 |
| Tesouro | `treasure_01` | Tesouros Clássicos | 37 | 48 |
| Tesouro | `treasure_02` | Artefatos Mágicos | 10 | 17 |

Total: 124 cartas.

## Porta: Portas Clássicas (`door_01`)

### D001 Goblin Mirrado

- Tipo: Monstro | Faixa: 1 | Cópias: 2
- Nível: 2
- Tesouros ao vencer: 1
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Descarte 1 carta.
- Texto da carta: Um goblin fracote procurando encrenca.
- Detalhes novos:

### D002 Rato Gigante

- Tipo: Monstro | Faixa: 1 | Cópias: 2
- Nível: 1
- Tesouros ao vencer: 1
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Perca 1 item pequeno.
- Texto da carta: Guinchador e agressivo.
- Detalhes novos:

### D003 Bandido

- Tipo: Monstro | Faixa: 1 | Cópias: 1
- Nível: 3
- Tesouros ao vencer: 1
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Perca o equivalente a 200 de ouro em itens.
- Texto da carta: Passa o dinheiro do lanche!
- Fala do Mestre ao sair na Porta: Atrás da porta, um Bandido de lenço no rosto aponta a faca para {jogador} e já pergunta onde está o ouro.
- Detalhes novos:

### D004 Esqueleto

- Tipo: Monstro | Faixa: 1 | Cópias: 1
- Nível: 2
- Tesouros ao vencer: 1
- Recompensa (o número vira Níveis): +1 Nível
- Marcas: morto-vivo
- Penalidade (só texto): Descarte sua armadura.
- Texto da carta: Chacoalha de um jeito ameaçador.
- Fala do Mestre ao sair na Porta: Um Esqueleto se monta osso por osso diante de {jogador}, chacoalhando de um jeito que era para dar medo.
- Detalhes novos:

### D005 Javali Selvagem

- Tipo: Monstro | Faixa: 1 | Cópias: 1
- Nível: 4
- Tesouros ao vencer: 2
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Perca seu item mais fraco.
- Texto da carta: Presas e atitude.
- Fala do Mestre ao sair na Porta: A porta voa longe: um Javali Selvagem raspa o casco no chão e mira as canelas de {jogador}.
- Detalhes novos:

### D006 Kobold Guerreiro

- Tipo: Monstro | Faixa: 1 | Cópias: 1
- Nível: 5
- Tesouros ao vencer: 2
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Perca 1 item de mão.
- Texto da carta: Pequeno, mas feroz!
- Fala do Mestre ao sair na Porta: Um Kobold Guerreiro do tamanho de uma bota sai gritando e ergue a lança contra {jogador}. O tamanho engana.
- Detalhes novos:

### D020 Pedágio do Troll

- Tipo: Maldição | Faixa: 1 | Cópias: 1
- Efeito: Perca seu melhor item equipado.
- Perde: o melhor item equipado
- Texto da carta: Tem que pagar o pedágio do troll!
- Fala do Mestre ao sair na Porta: Um troll fecha a passagem e cobra o Pedágio do Troll: {jogador} entrega o melhor item equipado e segue mais leve.
- Detalhes novos:

### D021 Pato da Perdição

- Tipo: Maldição | Faixa: 1 | Cópias: 1
- Efeito: -1 Nível (mínimo 1).
- Níveis: -1
- Texto da carta: Quá.
- Fala do Mestre ao sair na Porta: Um pato encara {jogador} sem piscar. É o Pato da Perdição, e lá se vai 1 nível.
- Detalhes novos:

### D022 Perdeu o Sapato

- Tipo: Maldição | Faixa: 1 | Cópias: 1
- Efeito: -1 Nível (mínimo 1).
- Níveis: -1
- Texto da carta: Cadê ele?
- Fala do Mestre ao sair na Porta: {jogador} tropeça no batente e pronto: Perdeu o Sapato. Mancando pela masmorra, perde também 1 nível.
- Detalhes novos:

### D030 Mercador Andarilho

- Tipo: Evento | Faixa: 1 | Cópias: 1
- Efeito: Compre 1 carta de Tesouro.
- Tesouros: 1
- Texto da carta: Tenho umas raridades à venda, forasteiro!
- Fala do Mestre ao sair na Porta: Um Mercador Andarilho abre a mochila para {jogador} e, num raro dia de bondade, dá 1 Tesouro de brinde.
- Detalhes novos:

### D031 Clérigo Amigável

- Tipo: Evento | Faixa: 1 | Cópias: 1
- Efeito: +1 Nível.
- Níveis: 1
- Texto da carta: Bênçãos sobre você!
- Fala do Mestre ao sair na Porta: Um Clérigo Amigável abençoa {jogador} com um tapinha nas costas e uma reza rápida: ganha 1 nível.
- Detalhes novos:

### D100 Orc Guerreiro

- Tipo: Monstro | Faixa: 2 | Cópias: 2
- Nível: 6
- Tesouros ao vencer: 2
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Perca sua armadura e -1 Nível.
- Texto da carta: Verde, malvado e pronto para a briga.
- Detalhes novos:

### D101 Cubo Gelatinoso

- Tipo: Monstro | Faixa: 2 | Cópias: 1
- Nível: 7
- Tesouros ao vencer: 2
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Descarte todos os seus itens de armadura.
- Texto da carta: É translúcido e está com fome.
- Fala do Mestre ao sair na Porta: Um Cubo Gelatinoso desliza porta afora, tremelicando. Lá dentro boia uma bota velha, e o cubo olha para {jogador}.
- Detalhes novos:

### D102 Minotauro

- Tipo: Monstro | Faixa: 2 | Cópias: 1
- Nível: 8
- Tesouros ao vencer: 3
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Perca seu maior item ou -2 Níveis.
- Texto da carta: Metade homem, metade touro, todo raiva.
- Fala do Mestre ao sair na Porta: Um Minotauro bufa do outro lado da porta, raspa o casco e abaixa os chifres na direção de {jogador}.
- Detalhes novos:

### D103 Mago Sombrio

- Tipo: Monstro | Faixa: 2 | Cópias: 1
- Nível: 9
- Tesouros ao vencer: 3
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Todos os jogadores perdem 1 carta da mão.
- Texto da carta: Lança feitiços cruéis.
- Fala do Mestre ao sair na Porta: Um Mago Sombrio surge numa nuvem de fumaça roxa, tosse um pouco e aponta o cajado para {jogador}.
- Detalhes novos:

### D104 Vampiro

- Tipo: Monstro | Faixa: 2 | Cópias: 1
- Nível: 10
- Tesouros ao vencer: 3
- Recompensa (o número vira Níveis): +1 Nível
- Marcas: morto-vivo
- Penalidade (só texto): Perca 2 Níveis (mínimo 1).
- Texto da carta: Eu querrro sugarrr seus níveis!
- Fala do Mestre ao sair na Porta: Um Vampiro de capa engomada sai do caixão atrás da porta e olha para o pescoço de {jogador} com muito interesse.
- Detalhes novos:

### D120 Maldição da Fraqueza

- Tipo: Maldição | Faixa: 2 | Cópias: 1
- Efeito: -2 de poder no seu próximo combate.
- Poder no próximo combate: -2
- Texto da carta: Você se sente esgotado...
- Fala do Mestre ao sair na Porta: A Maldição da Fraqueza pesa nos braços de {jogador}: -2 de poder no próximo combate. Até a espada parece de chumbo.
- Detalhes novos:

### D121 Perdeu a Classe

- Tipo: Maldição | Faixa: 2 | Cópias: 1
- Efeito: Perca todos os bônus de classe (se houver).
- Tira a classe: sim
- Texto da carta: Agora você é só uma pessoa comum.
- Fala do Mestre ao sair na Porta: {jogador} leva Perdeu a Classe e fica sem nenhum bônus de classe. Se tivesse algum, ia doer.
- Detalhes novos:

### D122 Espelho Maligno

- Tipo: Maldição | Faixa: 2 | Cópias: 1
- Efeito: -2 Níveis (mínimo 1).
- Níveis: -2
- Texto da carta: Seu reflexo zomba de você.
- Fala do Mestre ao sair na Porta: Um Espelho Maligno mostra um reflexo de {jogador} rindo da sua cara. A vergonha custa 2 níveis.
- Detalhes novos:

### D130 Pilha de Tesouros

- Tipo: Evento | Faixa: 2 | Cópias: 1
- Efeito: Compre 2 cartas de Tesouro.
- Tesouros: 2
- Texto da carta: Tirou a sorte grande!
- Fala do Mestre ao sair na Porta: Atrás da porta há uma Pilha de Tesouros sem dono à vista. {jogador} enche os bolsos: 2 Tesouros.
- Detalhes novos:

### D131 Intervenção Divina

- Tipo: Evento | Faixa: 2 | Cópias: 1
- Efeito: +1 Nível e compre 1 carta de Tesouro.
- Níveis: 1
- Tesouros: 1
- Texto da carta: Os deuses sorriem para você!
- Fala do Mestre ao sair na Porta: Um raio de luz cai sobre {jogador}: Intervenção Divina. Ganha 1 nível e ainda 1 Tesouro de lembrança.
- Detalhes novos:

### D200 Dragão Ancião

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 14
- Tesouros ao vencer: 4
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Perca TODOS os seus itens e -3 Níveis.
- Texto da carta: Terror cuspidor de fogo das eras.
- Fala do Mestre ao sair na Porta: O chão esquenta. Um Dragão Ancião enfia a cabeça pela porta, solta fumaça pelo nariz e encara {jogador}.
- Detalhes novos:

### D201 Rei Lich

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 13
- Tesouros ao vencer: 4
- Recompensa (o número vira Níveis): +1 Nível
- Marcas: morto-vivo
- Penalidade (só texto): Todos os outros jogadores ganham +1 Nível; você perde 2 Níveis.
- Texto da carta: Soberano morto-vivo das trevas.
- Fala do Mestre ao sair na Porta: Uma coroa enferrujada brilha no escuro: o Rei Lich se levanta do trono e aponta um dedo ossudo para {jogador}.
- Detalhes novos:

### D202 Senhor Demônio

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 12
- Tesouros ao vencer: 3
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Descarte metade dos seus itens (arredondando para cima).
- Texto da carta: Portador do caos e da ruína.
- Fala do Mestre ao sair na Porta: Cheiro de enxofre: o Senhor Demônio atravessa a porta sem nem abrir e pergunta quem é {jogador}.
- Detalhes novos:

### D203 Kraken Gigante

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 11
- Tesouros ao vencer: 3
- Recompensa (o número vira Níveis): +1 Nível
- Penalidade (só texto): Perca todos os itens de mão ou -2 Níveis.
- Texto da carta: Ele emerge das profundezas!
- Fala do Mestre ao sair na Porta: A porta dá para um lago, e do lago sobe um Kraken Gigante com tentáculos de sobra para {jogador}.
- Detalhes novos:

### D220 Maldição da Perdição

- Tipo: Maldição | Faixa: 3 | Cópias: 1
- Efeito: Perca seu melhor item equipado; sem item equipado, -2 Níveis (mínimo 1).
- Níveis: -2
- Perde: o melhor item equipado
- Texto da carta: A escuridão engole você.
- Fala do Mestre ao sair na Porta: A Maldição da Perdição cai sobre {jogador}: some o melhor item equipado, e quem não tem nenhum paga com 2 níveis.
- Detalhes novos:

### D221 Polimorfia

- Tipo: Maldição | Faixa: 3 | Cópias: 1
- Efeito: Perca todos os itens equipados.
- Perde: todos os itens equipados
- Texto da carta: Agora você é uma ovelha. Béééé.
- Fala do Mestre ao sair na Porta: Polimorfia! {jogador} vira um bicho de quatro patas por um minuto, e nenhum item equipado sobrevive à mudança.
- Detalhes novos:

### D230 Esconderijo Épico de Tesouros

- Tipo: Evento | Faixa: 3 | Cópias: 1
- Efeito: Compre 3 cartas de Tesouro.
- Tesouros: 3
- Texto da carta: A mina de ouro!
- Fala do Mestre ao sair na Porta: {jogador} acha o Esconderijo Épico de Tesouros atrás de um tijolo solto: 3 Tesouros de uma vez.
- Detalhes novos:

### D231 Subiu de Nível!

- Tipo: Evento | Faixa: 3 | Cópias: 1
- Efeito: +2 Níveis.
- Níveis: 2
- Texto da carta: Você se sente incrivelmente poderoso!
- Fala do Mestre ao sair na Porta: Uma fanfarra toca do nada: Subiu de Nível! {jogador} ganha 2 níveis e nem precisou suar.
- Detalhes novos:

## Porta: Horrores Mortos-Vivos (`door_02`)

### D501 Zumbi

- Tipo: Monstro | Faixa: 1 | Cópias: 2
- Nível: 2
- Tesouros ao vencer: 1
- Recompensa (o número vira Níveis): +1 Nível
- Marcas: morto-vivo
- Penalidade (só texto): Descarte 2 cartas.
- Texto da carta: Morto-vivo lento, mas implacável.
- Detalhes novos:

### D502 Esqueleto Guerreiro

- Tipo: Monstro | Faixa: 1 | Cópias: 2
- Nível: 3
- Tesouros ao vencer: 1
- Recompensa (o número vira Níveis): +1 Nível
- Marcas: morto-vivo
- Penalidade (só texto): Perca 1 item.
- Texto da carta: Ossos que se recusam a descansar.
- Detalhes novos:

### D503 Maldição da Fraqueza

- Tipo: Maldição | Faixa: 1 | Cópias: 1
- Efeito: -2 Níveis (mínimo 1).
- Níveis: -2
- Texto da carta: Perca 2 Níveis (mínimo 1).
- Fala do Mestre ao sair na Porta: Uma nuvem cinzenta envolve {jogador}: é a Maldição da Fraqueza, e 2 níveis escorrem pelo chão.
- Detalhes novos:

### D504 Cria de Vampiro

- Tipo: Monstro | Faixa: 2 | Cópias: 2
- Nível: 6
- Tesouros ao vencer: 2
- Recompensa (o número vira Níveis): +2 Níveis
- Marcas: morto-vivo
- Penalidade (só texto): Descarte 3 cartas.
- Texto da carta: Vampiro menor em busca de sangue.
- Detalhes novos:

### D505 Carniçal

- Tipo: Monstro | Faixa: 2 | Cópias: 1
- Nível: 7
- Tesouros ao vencer: 2
- Recompensa (o número vira Níveis): +2 Níveis
- Marcas: morto-vivo
- Penalidade (só texto): Perca 1 item grande.
- Texto da carta: Horror devorador de carne.
- Fala do Mestre ao sair na Porta: Um Carniçal fareja o ar, lambe os beiços e decide que {jogador} é o almoço de hoje.
- Detalhes novos:

### D506 Maldição da Tumba

- Tipo: Maldição | Faixa: 2 | Cópias: 1
- Efeito: Os itens equipados ficam amaldiçoados: -3 de poder no próximo combate.
- Poder no próximo combate: -3
- Texto da carta: Todos os itens equipados ficam amaldiçoados.
- Fala do Mestre ao sair na Porta: A Maldição da Tumba sopra um ar gelado sobre os itens de {jogador}. Amaldiçoados, eles pesam: -3 de poder no próximo combate.
- Detalhes novos:

### D507 Lich

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 12
- Tesouros ao vencer: 3
- Recompensa (o número vira Níveis): +3 Níveis
- Marcas: morto-vivo
- Penalidade (só texto): Descarte a mão inteira.
- Texto da carta: Feiticeiro morto-vivo de imenso poder.
- Fala do Mestre ao sair na Porta: Um Lich flutua porta afora folheando um grimório velho e escolhe um feitiço com o nome de {jogador}.
- Detalhes novos:

### D508 Cavaleiro da Morte

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 14
- Tesouros ao vencer: 4
- Recompensa (o número vira Níveis): +3 Níveis
- Marcas: morto-vivo
- Penalidade (só texto): Perca todos os itens.
- Texto da carta: Paladino caído, corrompido pela magia negra.
- Fala do Mestre ao sair na Porta: Cascos ecoam no corredor: um Cavaleiro da Morte de armadura negra baixa a viseira e aponta a lança para {jogador}.
- Detalhes novos:

## Porta: Classes (`door_03`)

### C001 Guerreiro

- Tipo: Classe | Faixa: 1 | Cópias: 1
- Grupo: Combatente
- Habilidade (hab): Fúria: descarta até 3 cartas, +1 de poder por carta. 1x por combate.
- Itens compatíveis (+1 cada, até +3): Espada Curta, Espada Longa, Espada Lendária, Mata-Dragões, Escudo de Madeira, Escudo de Aço
- Texto da carta: Fúria: descarte até 3 cartas e ganhe +1 de poder por carta descartada. 1 vez por combate, no seu próprio combate.
- Detalhes novos:

### C002 Cavaleiro

- Tipo: Classe | Faixa: 1 | Cópias: 1
- Grupo: Combatente
- Habilidade (hab): Armadura de ofício: ao morrer, mantém até 2 itens equipados. Passiva.
- Itens compatíveis (+1 cada, até +3): Armadura de Placas, Cota de Malha, Escudo de Torre, Elmo de Ferro, Espada Longa
- Texto da carta: Armadura de ofício: ao morrer, você mantém até 2 itens equipados. Habilidade passiva.
- Detalhes novos:

### C003 Ladrão

- Tipo: Classe | Faixa: 1 | Cópias: 1
- Grupo: Furtivo
- Habilidade (hab): Golpe pelas costas: descarta 1 carta, o atacante recebe -2. 1x por combate. Furto: descarta 1 carta e rola d6; de 4 a 6 pega um item equipado de outro jogador com bônus +3 ou menor, de 1 a 3 perde 1 Nível. 1x por turno.
- Itens compatíveis (+1 cada, até +3): Adaga, Capa, Botas da Velocidade, Anel do Poder
- Texto da carta: Golpe pelas costas: descarte 1 carta e o atacante recebe -2, na janela do combate de outro jogador (1 vez por combate). Furto: descarte 1 carta e role d6; de 4 a 6 você pega um item equipado de outro jogador com bônus +3 ou menor, de 1 a 3 você perde 1 Nível (1 vez por turno, fora de combate).
- Detalhes novos:

### C004 Bardo

- Tipo: Classe | Faixa: 1 | Cópias: 1
- Grupo: Furtivo
- Habilidade (hab): Inspirar: descarta 1 carta, +2 para o lado que enfrenta o monstro. 1x por combate.
- Itens compatíveis (+1 cada, até +3): Capa, Anel do Poder, Coroa dos Reis, Espada Curta
- Texto da carta: Inspirar: descarte 1 carta e dê +2 ao lado que enfrenta o monstro, em qualquer combate, dentro da janela. 1 vez por combate.
- Detalhes novos:

### C005 Patrulheiro

- Tipo: Classe | Faixa: 1 | Cópias: 1
- Grupo: Batedor
- Habilidade (hab): Rastrear: olha a carta do topo da Porta e pode mandá-la para o fundo. 1x por turno.
- Itens compatíveis (+1 cada, até +3): Espada Curta, Armadura de Couro, Botas da Velocidade, Capa
- Texto da carta: Rastrear: veja a carta do topo da pilha de Portas e, se quiser, mande-a para o fundo. 1 vez por turno, antes de abrir a Porta.
- Detalhes novos:

### C006 Caçador

- Tipo: Classe | Faixa: 1 | Cópias: 1
- Grupo: Batedor
- Habilidade (hab): Presa escolhida: +3 nos combates que ele mesmo provocou com provoke. Passiva.
- Itens compatíveis (+1 cada, até +3): Machado de Batalha, Mata-Dragões, Armadura de Couro, Botas do Chute
- Texto da carta: Presa escolhida: +3 nos combates que você mesmo provocou com provoke. Habilidade passiva.
- Detalhes novos:

### C007 Mago

- Tipo: Classe | Faixa: 1 | Cópias: 1
- Grupo: Arcano
- Habilidade (hab): Banir: descarta a mão inteira (mínimo 3 cartas), o monstro vai embora; recebe os Tesouros, mas não sobe de nível. 1x por turno.
- Itens compatíveis (+1 cada, até +3): Varinha de Faíscas, Cajado do Relâmpago, Cajado do Arquimago, Manto Encantado
- Texto da carta: Banir: descarte a mão inteira (mínimo 3 cartas) e o monstro vai embora. Você recebe os Tesouros, mas não sobe de nível. 1 vez por turno, no seu próprio combate.
- Detalhes novos:

### C008 Bruxo

- Tipo: Classe | Faixa: 1 | Cópias: 1
- Grupo: Arcano
- Habilidade (hab): Pacto: perde 1 Nível (não pode no Nível 1) e ganha +4. 1x por combate. Praga: maldição que tira Níveis, lançada por ele, tira 1 a mais.
- Itens compatíveis (+1 cada, até +3): Amuleto Lendário, Anel do Poder, Manto Encantado, Cajado do Relâmpago
- Texto da carta: Pacto: perca 1 Nível (não vale no Nível 1) e ganhe +4, no seu próprio combate (1 vez por combate). Praga: a maldição que tira Níveis, lançada por você, tira 1 a mais.
- Detalhes novos:

### C009 Clérigo

- Tipo: Classe | Faixa: 1 | Cópias: 1
- Grupo: Divino
- Habilidade (hab): Expulsar mortos-vivos: contra monstro morto-vivo, descarta até 3 cartas, +3 por carta. 1x por combate.
- Itens compatíveis (+1 cada, até +3): Escudo de Madeira, Escudo de Cristal, Escudo de Aço, Escudo de Torre, Cota de Malha, Elmo Encantado, Amuleto da Invencibilidade
- Texto da carta: Expulsar mortos-vivos: contra um monstro morto-vivo, descarte até 3 cartas e ganhe +3 por carta descartada. 1 vez por combate, no seu próprio combate.
- Detalhes novos:

### C010 Xamã

- Tipo: Classe | Faixa: 1 | Cópias: 1
- Grupo: Divino
- Habilidade (hab): Ancestrais: +3 nos próprios combates enquanto for o jogador de menor Nível (empate conta). Passiva.
- Itens compatíveis (+1 cada, até +3): Cajado do Relâmpago, Amuleto Lendário, Amuleto da Invencibilidade, Capa
- Texto da carta: Ancestrais: +3 nos seus próprios combates enquanto você for o jogador de menor Nível (empate conta). Habilidade passiva.
- Detalhes novos:

## Porta: Monstros Lendários (`door_04`)

### D601 Hidra de Três Cabeças

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 15
- Tesouros ao vencer: 4
- Recompensa (o número vira Níveis): +2 Níveis
- Penalidade (só texto): Descarte 3 cartas.
- Texto da carta: Corte uma cabeça e as outras duas discutem de quem é a vez de morder.
- Fala do Mestre ao sair na Porta: A porta se abre para três pescoços ao mesmo tempo: a Hidra de Três Cabeças discute entre si quem vai morder {jogador} primeiro.
- Detalhes novos:

### D602 Gigante das Colinas

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 16
- Tesouros ao vencer: 4
- Recompensa (o número vira Níveis): +2 Níveis
- Penalidade (só texto): Perca 2 itens.
- Texto da carta: Usa carvalhos como palito de dente e aldeias como brinquedo.
- Fala do Mestre ao sair na Porta: O chão treme: o Gigante das Colinas agacha atrás da porta, olha para {jogador} e coça a barriga com uma clava.
- Detalhes novos:

### D603 Basilisco Míope

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 17
- Tesouros ao vencer: 4
- Recompensa (o número vira Níveis): +2 Níveis
- Penalidade (só texto): Perca 1 item e descarte 2 cartas.
- Texto da carta: Seu olhar petrifica, mas ele nunca acerta quem está olhando.
- Fala do Mestre ao sair na Porta: O Basilisco Míope aperta os olhos, erra a direção e encara um vaso. Depois vira a cabeça para {jogador}. Cuidado com o olhar.
- Detalhes novos:

### D604 Dragão de Fogo Adulto

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 18
- Tesouros ao vencer: 5
- Recompensa (o número vira Níveis): +3 Níveis
- Penalidade (só texto): Descarte a mão inteira.
- Texto da carta: Dorme sobre uma montanha de ouro e acorda de péssimo humor.
- Fala do Mestre ao sair na Porta: Calor de forno: o Dragão de Fogo Adulto se ergue sobre o tesouro e inspira fundo, de olho em {jogador}.
- Detalhes novos:

### D605 Titã de Ferro

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 19
- Tesouros ao vencer: 5
- Recompensa (o número vira Níveis): +3 Níveis
- Penalidade (só texto): Perca todos os itens equipados.
- Texto da carta: Forjado por um deus esquecido, nunca aprendeu a parar.
- Fala do Mestre ao sair na Porta: Rangendo ferrugem, o Titã de Ferro desce do pedestal e marcha na direção de {jogador} sem pressa nenhuma.
- Detalhes novos:

### D606 Devorador de Masmorras

- Tipo: Monstro | Faixa: 3 | Cópias: 1
- Nível: 20
- Tesouros ao vencer: 5
- Recompensa (o número vira Níveis): +3 Níveis
- Penalidade (só texto): Volte ao Nível 1.
- Texto da carta: Come paredes, armadilhas e aventureiros. A masmorra inteira é o jantar.
- Fala do Mestre ao sair na Porta: A masmorra inteira ronca e a porta vira boca: o Devorador de Masmorras se abre diante de {jogador} e ainda está com fome.
- Detalhes novos:

## Tesouro: Tesouros Clássicos (`treasure_01`)

### T001 Adaga +2

- Tipo: Item | Faixa: 1 | Cópias: 2
- Bônus: +2
- Espaço: Mão
- Texto da carta: Uma lâmina pequena, mas afiada.
- Detalhes novos:

### T002 Espada Curta +3

- Tipo: Item | Faixa: 1 | Cópias: 2
- Bônus: +3
- Espaço: Mão
- Texto da carta: A arma padrão de todo aventureiro.
- Detalhes novos:

### T003 Armadura de Couro +1

- Tipo: Item | Faixa: 1 | Cópias: 2
- Bônus: +1
- Espaço: Corpo
- Texto da carta: Proteção básica.
- Detalhes novos:

### T004 Escudo de Madeira +2

- Tipo: Item | Faixa: 1 | Cópias: 1
- Bônus: +2
- Espaço: Mão
- Texto da carta: Bloqueia alguns golpes.
- Detalhes novos:

### T005 Elmo de Ferro +1

- Tipo: Item | Faixa: 1 | Cópias: 1
- Bônus: +1
- Espaço: Cabeça
- Texto da carta: Protege o seu coco.
- Detalhes novos:

### T006 Botas da Velocidade +1

- Tipo: Item | Faixa: 1 | Cópias: 1
- Bônus: +1
- Espaço: Pés
- Texto da carta: Corra mais rápido, lute melhor.
- Detalhes novos:

### T007 Anel da Força +1

- Tipo: Item | Faixa: 1 | Cópias: 2
- Bônus: +1
- Espaço: Acessório
- Texto da carta: Dá uma sensação de poder.
- Detalhes novos:

### T008 Capa +1

- Tipo: Item | Faixa: 1 | Cópias: 1
- Bônus: +1
- Espaço: Acessório
- Texto da carta: Estilosa e protetora.
- Detalhes novos:

### T020 Poção de Cura +2

- Tipo: Instantâneo | Faixa: 1 | Cópias: 2
- Efeito: Use em combate: +2 para o lado que enfrenta o Monstro.
- Bônus para quem enfrenta o Monstro: 2
- Texto da carta: Tem gosto de cereja.
- Detalhes novos:

### T021 Pergaminho de Fogo +3

- Tipo: Instantâneo | Faixa: 1 | Cópias: 1
- Efeito: Use em combate: +3 para o lado que enfrenta o Monstro.
- Bônus para quem enfrenta o Monstro: 3
- Texto da carta: Fogo neles!
- Detalhes novos:

### T022 Armadilha de Graxa

- Tipo: Instantâneo | Faixa: 1 | Cópias: 1
- Efeito: Use em combate: o Monstro recebe -2 (máx. 1 modificador por Monstro).
- Muda o Monstro em: -2
- Texto da carta: Cuidado: piso escorregadio.
- Detalhes novos:

### T030 Suba um Nível

- Tipo: Subir de Nível | Faixa: 1 | Cópias: 3
- Efeito: +1 Nível (máx. 1 por turno).
- Texto da carta: Ding!
- Detalhes novos:

### T100 Espada Longa +7

- Tipo: Item | Faixa: 2 | Cópias: 2
- Bônus: +7
- Espaço: Duas mãos
- Texto da carta: Uma lâmina finamente forjada.
- Detalhes novos:

### T101 Machado de Batalha +8

- Tipo: Item | Faixa: 2 | Cópias: 1
- Bônus: +8
- Espaço: Duas mãos
- Texto da carta: Pesado e devastador.
- Detalhes novos:

### T102 Cota de Malha +3

- Tipo: Item | Faixa: 2 | Cópias: 1
- Bônus: +3
- Espaço: Corpo
- Texto da carta: Proteção de metal maciço.
- Detalhes novos:

### T103 Escudo de Aço +4

- Tipo: Item | Faixa: 2 | Cópias: 1
- Bônus: +4
- Espaço: Mão
- Texto da carta: Desvia danos sérios.
- Detalhes novos:

### T104 Elmo Encantado +3

- Tipo: Item | Faixa: 2 | Cópias: 1
- Bônus: +3
- Espaço: Cabeça
- Texto da carta: Brilha de tanta magia.
- Detalhes novos:

### T105 Botas do Chute +3

- Tipo: Item | Faixa: 2 | Cópias: 1
- Bônus: +3
- Espaço: Pés
- Texto da carta: Para quando é hora de distribuir chutes.
- Detalhes novos:

### T106 Anel do Poder +2

- Tipo: Item | Faixa: 2 | Cópias: 2
- Bônus: +2
- Espaço: Acessório
- Texto da carta: Não é O anel, mas ainda é bom.
- Detalhes novos:

### T107 Manoplas da Força +3

- Tipo: Item | Faixa: 2 | Cópias: 1
- Bônus: +3
- Espaço: Acessório
- Texto da carta: Aperto esmagador incluso.
- Detalhes novos:

### T120 Superpoção +4

- Tipo: Instantâneo | Faixa: 2 | Cópias: 1
- Efeito: Use em combate: +4 para o lado que enfrenta o Monstro.
- Bônus para quem enfrenta o Monstro: 4
- Texto da carta: Que sensação ótima!
- Detalhes novos:

### T121 Relâmpago +5

- Tipo: Instantâneo | Faixa: 2 | Cópias: 1
- Efeito: Use em combate: +5 para o lado que enfrenta o Monstro.
- Bônus para quem enfrenta o Monstro: 5
- Texto da carta: Chocante!
- Detalhes novos:

### T122 Feitiço da Confusão

- Tipo: Instantâneo | Faixa: 2 | Cópias: 1
- Efeito: Use em combate: o Monstro recebe -4 (máx. 1 modificador por Monstro).
- Muda o Monstro em: -4
- Texto da carta: O monstro esquece como se luta.
- Detalhes novos:

### T123 Fuga por Teleporte

- Tipo: Instantâneo | Faixa: 2 | Cópias: 1
- Efeito: Use em combate: o atacante escapa do combate.
- Fuga garantida: sim
- Texto da carta: Me teleporta, Scotty!
- Detalhes novos:

### T130 Suba um Nível

- Tipo: Subir de Nível | Faixa: 2 | Cópias: 2
- Efeito: +1 Nível (máx. 1 por turno).
- Texto da carta: Você está ficando mais forte!
- Detalhes novos:

### T200 Espada Lendária +10

- Tipo: Item | Faixa: 3 | Cópias: 1
- Bônus: +10
- Espaço: Duas mãos
- Texto da carta: Só os dignos podem empunhá-la.
- Detalhes novos:

### T201 Mata-Dragões +11

- Tipo: Item | Faixa: 3 | Cópias: 1
- Bônus: +11
- Espaço: Duas mãos
- Texto da carta: Forjada para matar dragões.
- Detalhes novos:

### T202 Armadura de Placas +5

- Tipo: Item | Faixa: 3 | Cópias: 1
- Bônus: +5
- Espaço: Corpo
- Texto da carta: A melhor proteção que o dinheiro pode comprar.
- Detalhes novos:

### T203 Escudo de Torre +6

- Tipo: Item | Faixa: 3 | Cópias: 1
- Bônus: +6
- Espaço: Mão
- Texto da carta: Uma fortaleza ambulante.
- Detalhes novos:

### T204 Coroa dos Reis +4

- Tipo: Item | Faixa: 3 | Cópias: 1
- Bônus: +4
- Espaço: Cabeça
- Texto da carta: Liderança e poder.
- Detalhes novos:

### T205 Botas da Levitação +4

- Tipo: Item | Faixa: 3 | Cópias: 1
- Bônus: +4
- Espaço: Pés
- Texto da carta: Ande no ar.
- Detalhes novos:

### T206 Amuleto da Invencibilidade +5

- Tipo: Item | Faixa: 3 | Cópias: 1
- Bônus: +5
- Espaço: Acessório
- Texto da carta: Deixa você quase imparável.
- Detalhes novos:

### T220 Megapoção +6

- Tipo: Instantâneo | Faixa: 3 | Cópias: 1
- Efeito: Use em combate: +6 para o lado que enfrenta o Monstro.
- Bônus para quem enfrenta o Monstro: 6
- Texto da carta: A cura definitiva!
- Detalhes novos:

### T221 Impacto de Meteoro +8

- Tipo: Instantâneo | Faixa: 3 | Cópias: 1
- Efeito: Use em combate: +8 para o lado que enfrenta o Monstro.
- Bônus para quem enfrenta o Monstro: 8
- Texto da carta: Direto dos céus!
- Detalhes novos:

### T222 Banimento

- Tipo: Instantâneo | Faixa: 3 | Cópias: 1
- Efeito: Use em combate: o Monstro recebe -6 (máx. 1 modificador por Monstro).
- Muda o Monstro em: -6
- Texto da carta: Some daqui, criatura imunda!
- Detalhes novos:

### T223 Escudo Divino

- Tipo: Instantâneo | Faixa: 3 | Cópias: 1
- Efeito: Use em combate: o atacante vence um Monstro de Nível 12 ou menor.
- Vence Monstros de Nível até: 12
- Texto da carta: Nada pode tocar em você!
- Detalhes novos:

### T230 Suba um Nível

- Tipo: Subir de Nível | Faixa: 3 | Cópias: 2
- Efeito: +1 Nível (máx. 1 por turno).
- Texto da carta: Quase no nível máximo!
- Detalhes novos:

## Tesouro: Artefatos Mágicos (`treasure_02`)

### T301 Varinha de Faíscas

- Tipo: Item | Faixa: 1 | Cópias: 2
- Bônus: +2
- Espaço: Mão
- Tamanho (o jogo ignora hoje): small
- Texto da carta: Uma varinha simples que solta faíscas.
- Detalhes novos:

### T302 Manto Encantado

- Tipo: Item | Faixa: 1 | Cópias: 2
- Bônus: +1
- Espaço: Acessório
- Tamanho (o jogo ignora hoje): big
- Texto da carta: Proteção mágica e leve.
- Detalhes novos:

### T303 Poção da Força

- Tipo: Instantâneo | Faixa: 1 | Cópias: 3
- Efeito: Use em combate: +3 para o lado que enfrenta o Monstro.
- Bônus para quem enfrenta o Monstro: 3
- Texto da carta: +3 de poder em um único combate.
- Detalhes novos:

### T304 Pergaminho do Poder

- Tipo: Subir de Nível | Faixa: 1 | Cópias: 2
- Efeito: +1 Nível (máx. 1 por turno).
- Texto da carta: Suba 1 Nível.
- Detalhes novos:

### T305 Cajado do Relâmpago

- Tipo: Item | Faixa: 2 | Cópias: 2
- Bônus: +7
- Espaço: Duas mãos
- Tamanho (o jogo ignora hoje): big
- Texto da carta: Canaliza o poder das tempestades.
- Detalhes novos:

### T306 Escudo de Cristal

- Tipo: Item | Faixa: 2 | Cópias: 1
- Bônus: +3
- Espaço: Mão
- Tamanho (o jogo ignora hoje): big
- Texto da carta: Escudo mágico feito de cristal puro.
- Detalhes novos:

### T307 Elixir do Poderio

- Tipo: Instantâneo | Faixa: 2 | Cópias: 2
- Efeito: Use em combate: +5 para o lado que enfrenta o Monstro.
- Bônus para quem enfrenta o Monstro: 5
- Texto da carta: +5 de poder em um combate.
- Detalhes novos:

### T308 Cajado do Arquimago

- Tipo: Item | Faixa: 3 | Cópias: 1
- Bônus: +9
- Espaço: Duas mãos
- Tamanho (o jogo ignora hoje): big
- Texto da carta: A arma mágica definitiva.
- Detalhes novos:

### T309 Amuleto Lendário

- Tipo: Item | Faixa: 3 | Cópias: 1
- Bônus: +4
- Espaço: Acessório
- Tamanho (o jogo ignora hoje): small
- Texto da carta: Artefato antigo de imenso poder.
- Detalhes novos:

### T310 Tomo Antigo

- Tipo: Subir de Nível | Faixa: 3 | Cópias: 1
- Efeito: +2 Níveis (máx. 1 por turno).
- Níveis: 2
- Texto da carta: Suba 2 Níveis.
- Detalhes novos:
