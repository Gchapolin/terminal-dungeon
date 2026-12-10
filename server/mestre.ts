// ============================================================================
// MESTRE - One-line, light-hearted game master narration (pt-BR)
// ============================================================================

export type Momento =
  | "porta_monstro"
  | "porta_maldicao"
  | "porta_evento"
  | "porta_vazia"
  | "provocar_vence"
  | "provocar_arriscado"
  | "vitoria"
  | "derrota"
  | "fuga_ok"
  | "fuga_falhou"
  | "renascer"
  | "saque"
  | "maldicao_lancada"
  | "evento_da_mao"
  | "subir_nivel"
  | "doacao"
  | "descarte_excesso"
  | "fim_turno"
  | "vitoria_jogo"
  | "classe_jogada"
  | "classe_trocada"
  | "itens_fora_da_classe"
  | "classe_perdida"
  | "habilidade"
  | "janela"
  | "atrapalhou"
  | "monstro_extra"
  | "ajudou"
  | "empate_d20"
  | "derrota_niveis"
  | "morte"
  | "descarte_escolha";

export interface DadosNarracao {
  jogador: string;
  carta?: { id: string; name: string };
  alvo?: string;
  poder?: number;
  nivelMonstro?: number;
  niveis?: number;
  quantidade?: number;
  proximo?: string;
  classe?: string;
  classeAntiga?: string;
  dado?: number;
  dadoMonstro?: number;
  segundos?: number;
}

const LIMITE = 200;

// Placeholders: {jogador} {carta} {alvo} {poder} {nivelMonstro} {proximo},
// {classe} {classeAntiga} {dado} {dadoMonstro} {segundos},
// {niveis} -> "2 níveis", {quantidade} -> "3 cartas". Comments list the fields each moment needs.
const MODELOS: Record<Momento, string[]> = {
  // carta
  porta_monstro: [
    "{jogador} abre a porta e dá de cara com {carta}. Ninguém ali parece feliz com o encontro.",
    "A porta range, a tocha tremula e {carta} surge bem na frente de {jogador}.",
    "{jogador} chuta a porta. Do outro lado, {carta} já estava esperando.",
  ],
  // carta
  porta_maldicao: [
    "{jogador} abre a porta e leva uma maldição bem na testa: {carta}.",
    "Um vento gelado sai da porta e gruda em {jogador}. É {carta}.",
    "Nada de monstro: {jogador} só encontra {carta}, o que consegue ser pior.",
  ],
  // carta
  porta_evento: [
    "{jogador} abre a porta e algo inesperado acontece: {carta}.",
    "Atrás da porta não tem monstro, tem {carta}. {jogador} aproveita.",
    "O destino resolve brincar com {jogador}: {carta}.",
  ],
  porta_vazia: [
    "{jogador} procura mais uma porta, mas o baralho de Portas acabou. A masmorra fechou para balanço.",
    "{jogador} empurra a última porta e só acha parede. Não sobrou nenhuma carta de Porta.",
  ],
  // carta, poder, nivelMonstro
  provocar_vence: [
    "{jogador} tira {carta} da mão e provoca. Poder {poder} contra nível {nivelMonstro}: dá para atacar, e a luta se resolve na hora, sem digitar fight.",
    "{jogador} chama {carta} para a briga com poder {poder} contra nível {nivelMonstro}. Pode atacar: o combate se resolve agora, nada de fight.",
  ],
  // carta, poder, nivelMonstro
  provocar_arriscado: [
    "{jogador} provoca {carta}, mas é poder {poder} contra nível {nivelMonstro}. Reforce com uma instantânea (play <n> ou mod <n>) ou corra com flee.",
    "Ousadia pura: {carta} tem nível {nivelMonstro} e {jogador} só tem poder {poder}. Vale play <n>, mod <n> ou sair de fininho com flee.",
  ],
  // carta, niveis
  vitoria: [
    "{jogador} derruba {carta} e ganha {niveis}. Agora é digitar end; o que passar de 5 cartas vai para o jogador de menor nível.",
    "Vitória! {jogador} despacha {carta} e sobe {niveis}. Falta o end (passou de 5 cartas? o excesso vai para o de menor nível).",
    "{jogador} vence {carta} e leva {niveis}. Para fechar, end; acima de 5 cartas, o excesso vai para o jogador de menor nível.",
  ],
  // carta
  derrota: [
    "{jogador} perde para {carta}. Resta fugir com flee (d20 contra o d20 do Monstro; perder custa Níveis pela diferença) ou jogar play <n>.",
    "{jogador} apanha de {carta}. Saídas: flee (d20 contra o d20 do Monstro; se perder, perde Níveis pela diferença e morre se ela passar do Nível) ou play <n>.",
  ],
  fuga_ok: [
    "{jogador} corre como nunca e escapa. O monstro fica para trás, resmungando sozinho.",
    "Pernas para que te quero: {jogador} foge e chega ao outro lado sem um arranhão.",
    "{jogador} escapa por um triz e deixa o monstro abraçado com a porta.",
  ],
  fuga_falhou: [
    "{jogador} tropeça na fuga e o monstro não perdoa. Morte: perde os itens equipados e 1 nível, e volta no próximo turno.",
    "A fuga de {jogador} acaba numa poça de vergonha. Morreu: lá se vão os itens equipados e 1 nível. Renasce no próximo turno.",
  ],
  renascer: [
    "{jogador} volta dos mortos, sacode a poeira e recebe {quantidade} para recomeçar.",
    "O além devolve {jogador} com um leve cheiro de mofo e {quantidade} na mão.",
  ],
  saque: [
    "Sem monstro à vista, {jogador} saqueia a sala e pega uma carta de Porta virada para baixo.",
    "{jogador} revira os cantos da sala e embolsa uma carta de Porta sem mostrar para ninguém.",
  ],
  // carta, alvo
  maldicao_lancada: [
    "{jogador} lança {carta} em {alvo}. Amizade é bom, maldição é melhor.",
    "Com um sorriso torto, {jogador} joga {carta} em cima de {alvo}.",
    "{alvo} sente um arrepio na espinha: {jogador} acaba de lançar {carta}.",
  ],
  // carta
  evento_da_mao: [
    "{jogador} tira um evento da manga: {carta}.",
    "{jogador} joga {carta} da mão e a masmorra obedece.",
  ],
  subir_nivel: [
    "{jogador} sobe de nível e já anda pela masmorra de nariz empinado.",
    "Mais um degrau na escada da glória: {jogador} sobe de nível.",
  ],
  // quantidade, alvo
  doacao: [
    "{jogador} doa {quantidade} para {alvo}. Generosidade ou só falta de espaço na mochila?",
    "{alvo} recebe {quantidade} de presente de {jogador}. Ninguém pediu, mas tudo bem.",
  ],
  // quantidade
  descarte_excesso: [
    "A mochila de {jogador} não fecha: descarte de {quantidade} no ato.",
    "{jogador} passa do limite de 5 cartas e descarta {quantidade}. A mochila agradece.",
  ],
  // classe
  classe_jogada: [
    "{jogador} assume a classe {classe}. A masmorra ainda não sabe se deve rir ou temer.",
    "Nasce um novo {classe}: {jogador} veste o título e finge que sempre foi assim.",
  ],
  // classe, quantidade (itens que voltaram para a mão)
  itens_fora_da_classe: [
    "Aviso: {classe} não usa tudo o que {jogador} tinha nas mãos. Voltou para a mão: {quantidade}.",
    "{jogador} agora é {classe}, e o que a classe não empunha sai das mãos e volta para a mão ({quantidade}).",
  ],
  // classe, classeAntiga
  classe_trocada: [
    "{jogador} larga a vida de {classeAntiga} e vira {classe}. Currículo novo, mesmos problemas.",
    "Crise de identidade: {jogador} deixa de ser {classeAntiga} e passa a ser {classe}.",
  ],
  // classe
  classe_perdida: [
    "{jogador} perde a classe {classe} e volta a ser um aventureiro sem rótulo.",
    "Adeus, {classe}: {jogador} fica sem classe e sem a pose que vinha junto.",
  ],
  // classe
  habilidade: [
    "{jogador} usa a habilidade de {classe}. Dá para ouvir a plateia imaginária aplaudindo.",
    "Com pose de {classe}, {jogador} faz o truque da classe e a masmorra faz que não viu.",
  ],
  // carta, poder, nivelMonstro, segundos
  janela: [
    "{carta} (nível {nivelMonstro}) encara {jogador}, que tem poder {poder}. Em {segundos}s os outros podem atrapalhar <n> ou ajudar; quem não quer mexer diz passo.",
    "Janela aberta por {segundos}s: {jogador} (poder {poder}) contra {carta} (nível {nivelMonstro}). Use atrapalhar <n> para sabotar ou passo para deixar rolar.",
  ],
  // alvo, poder (bônus)
  atrapalhou: [
    "{jogador} dá uma ajudinha ao monstro e soma +{poder} contra {alvo}. Isso não é amizade.",
    "{alvo} quase tinha vencido, mas {jogador} reforça o monstro com +{poder}. Traição de primeira.",
  ],
  // alvo, carta (o monstro extra)
  monstro_extra: [
    "{jogador} solta {carta} na luta de {alvo}. Agora são dois monstros; se {alvo} vencer, leva o prêmio dos dois.",
    "{alvo} olha para o lado e dá de cara com {carta}, cortesia de {jogador}. Dois monstros, dois prêmios, o dobro do risco.",
  ],
  // alvo
  ajudou: [
    "{jogador} estende a mão a {alvo} e entra na briga. Nobre, ou só de olho no saque.",
    "{alvo} ganha reforço: {jogador} resolve ajudar. A masmorra anota.",
  ],
  // carta, dado, dadoMonstro
  empate_d20: [
    "Empate de poder! Para desempatar, rola o d20: {jogador} tira {dado} contra {dadoMonstro} de {carta}.",
    "Nem um nem outro cede: no d20, {jogador} faz {dado} e o lado de {carta} responde com {dadoMonstro}.",
  ],
  // carta, niveis
  derrota_niveis: [
    "Derrota para {carta}: {jogador} perde {niveis}. Dói no orgulho e no placar.",
    "{jogador} apanha de {carta} e desce {niveis}. A escada da glória tem mão dupla.",
  ],
  // carta
  morte: [
    "{carta} acaba com {jogador}. Morte: sem itens equipados, sem classe e sem nível, até a volta.",
    "{jogador} cai diante de {carta} e o personagem zera. Volta no próximo turno, mais humilde.",
  ],
  // quantidade
  descarte_escolha: [
    "{jogador} passa do limite de 5 cartas e escolhe o que descartar: {quantidade} saem da mão.",
    "A mochila de {jogador} estoura. Escolha {quantidade} para descartar e siga em frente.",
  ],
  // proximo
  fim_turno: [
    "{jogador} encerra o turno. Agora é a vez de {proximo}.",
    "{jogador} passa a vez. {proximo}, a masmorra é sua.",
    "Fim do turno de {jogador}. {proximo}, pode abrir a próxima porta.",
  ],
  vitoria_jogo: [
    "{jogador} vence o jogo! Os bardos já estão errando a letra da canção em sua homenagem.",
    "Fim de jogo: {jogador} chega ao topo e leva a vitória. O resto pode chorar no corredor.",
  ],
};

// Keyed by the ids the deck loader produces: cards with "repeat: 2" become <id>-1 and <id>-2.
const dupla = (id: string, linha: string) => ({ [`${id}-1`]: linha, [`${id}-2`]: linha });

export const NARRACAO_DAS_CARTAS: Record<string, string> = {
  // door_01 - monsters
  ...dupla("D001", "A porta range e um Goblin Mirrado pula na frente de {jogador}, estufando o peito magrelo como se fosse um dragão."),
  ...dupla("D002", "Da fresta da porta sai um Rato Gigante guinchando alto e encarando as botas de {jogador} como se fossem queijo."),
  D003: "Atrás da porta, um Bandido de lenço no rosto aponta a faca para {jogador} e já pergunta onde está o ouro.",
  D004: "Um Esqueleto se monta osso por osso diante de {jogador}, chacoalhando de um jeito que era para dar medo.",
  D005: "A porta voa longe: um Javali Selvagem raspa o casco no chão e mira as canelas de {jogador}.",
  D006: "Um Kobold Guerreiro do tamanho de uma bota sai gritando e ergue a lança contra {jogador}. O tamanho engana.",
  ...dupla("D100", "Um Orc Guerreiro arromba a porta por dentro, estala o pescoço e sorri para {jogador} com dentes demais."),
  D101: "Um Cubo Gelatinoso desliza porta afora, tremelicando. Lá dentro boia uma bota velha, e o cubo olha para {jogador}.",
  D102: "Um Minotauro bufa do outro lado da porta, raspa o casco e abaixa os chifres na direção de {jogador}.",
  D103: "Um Mago Sombrio surge numa nuvem de fumaça roxa, tosse um pouco e aponta o cajado para {jogador}.",
  D104: "Um Vampiro de capa engomada sai do caixão atrás da porta e olha para o pescoço de {jogador} com muito interesse.",
  D200: "O chão esquenta. Um Dragão Ancião enfia a cabeça pela porta, solta fumaça pelo nariz e encara {jogador}.",
  D201: "Uma coroa enferrujada brilha no escuro: o Rei Lich se levanta do trono e aponta um dedo ossudo para {jogador}.",
  D202: "Cheiro de enxofre: o Senhor Demônio atravessa a porta sem nem abrir e pergunta quem é {jogador}.",
  D203: "A porta dá para um lago, e do lago sobe um Kraken Gigante com tentáculos de sobra para {jogador}.",
  // door_01 - curses
  D020: "Um troll fecha a passagem e cobra o Pedágio do Troll: {jogador} entrega o melhor item equipado e segue mais leve.",
  D021: "Um pato encara {jogador} sem piscar. É o Pato da Perdição, e lá se vai 1 nível.",
  D022: "{jogador} tropeça no batente e pronto: Perdeu o Sapato. Mancando pela masmorra, perde também 1 nível.",
  D120: "A Maldição da Fraqueza pesa nos braços de {jogador}: -2 de poder no próximo combate. Até a espada parece de chumbo.",
  D121: "{jogador} leva Perdeu a Classe e fica sem nenhum bônus de classe. Se tivesse algum, ia doer.",
  D122: "Um Espelho Maligno mostra um reflexo de {jogador} rindo da sua cara. A vergonha custa 2 níveis.",
  D220: "A Maldição da Perdição cai sobre {jogador}: some o melhor item equipado, e quem não tem nenhum paga com 2 níveis.",
  D221: "Polimorfia! {jogador} vira um bicho de quatro patas por um minuto, e nenhum item equipado sobrevive à mudança.",
  // door_01 - events
  D030: "Um Mercador Andarilho abre a mochila para {jogador} e, num raro dia de bondade, dá 1 Tesouro de brinde.",
  D031: "Um Clérigo Amigável abençoa {jogador} com um tapinha nas costas e uma reza rápida: ganha 1 nível.",
  D130: "Atrás da porta há uma Pilha de Tesouros sem dono à vista. {jogador} enche os bolsos: 2 Tesouros.",
  D131: "Um raio de luz cai sobre {jogador}: Intervenção Divina. Ganha 1 nível e ainda 1 Tesouro de lembrança.",
  D230: "{jogador} acha o Esconderijo Épico de Tesouros atrás de um tijolo solto: 3 Tesouros de uma vez.",
  D231: "Uma fanfarra toca do nada: Subiu de Nível! {jogador} ganha 2 níveis e nem precisou suar.",
  // door_04 - legendary monsters
  D601: "A porta se abre para três pescoços ao mesmo tempo: a Hidra de Três Cabeças discute entre si quem vai morder {jogador} primeiro.",
  D602: "O chão treme: o Gigante das Colinas agacha atrás da porta, olha para {jogador} e coça a barriga com uma clava.",
  D603: "O Basilisco Míope aperta os olhos, erra a direção e encara um vaso. Depois vira a cabeça para {jogador}. Cuidado com o olhar.",
  D604: "Calor de forno: o Dragão de Fogo Adulto se ergue sobre o tesouro e inspira fundo, de olho em {jogador}.",
  D605: "Rangendo ferrugem, o Titã de Ferro desce do pedestal e marcha na direção de {jogador} sem pressa nenhuma.",
  D606: "A masmorra inteira ronca e a porta vira boca: o Devorador de Masmorras se abre diante de {jogador} e ainda está com fome.",
  // door_02 - monsters
  ...dupla("D501", "Um Zumbi arrasta o pé até a porta, geme alguma coisa sobre cérebros e vai, bem devagar, atrás de {jogador}."),
  ...dupla("D502", "Um Esqueleto Guerreiro bate a espada no escudo e chacoalha na direção de {jogador}, sem a menor vontade de descansar."),
  ...dupla("D504", "Uma Cria de Vampiro, ainda com dente de leite, salta da sombra querendo provar o sangue de {jogador}."),
  D505: "Um Carniçal fareja o ar, lambe os beiços e decide que {jogador} é o almoço de hoje.",
  D507: "Um Lich flutua porta afora folheando um grimório velho e escolhe um feitiço com o nome de {jogador}.",
  D508: "Cascos ecoam no corredor: um Cavaleiro da Morte de armadura negra baixa a viseira e aponta a lança para {jogador}.",
  // door_02 - curses
  D503: "Uma nuvem cinzenta envolve {jogador}: é a Maldição da Fraqueza, e 2 níveis escorrem pelo chão.",
  D506: "A Maldição da Tumba sopra um ar gelado sobre os itens de {jogador}. Amaldiçoados, eles pesam: -3 de poder no próximo combate.",
};

export function narrar(momento: Momento, dados: DadosNarracao, aleatorio: () => number = Math.random): string {
  const carta = dados.carta;
  const daCarta =
    momento.startsWith("porta_") && carta && Object.hasOwn(NARRACAO_DAS_CARTAS, carta.id)
      ? NARRACAO_DAS_CARTAS[carta.id]
      : undefined;
  const opcoes = MODELOS[momento];
  const modelo = daCarta ?? opcoes[Math.min(opcoes.length - 1, Math.floor(aleatorio() * opcoes.length))];

  const plural = (n: number | undefined, um: string, varios: string) =>
    n === undefined ? undefined : `${n} ${n === 1 ? um : varios}`;
  const valores: Record<string, string | undefined> = {
    jogador: dados.jogador,
    carta: carta?.name,
    alvo: dados.alvo,
    proximo: dados.proximo,
    poder: dados.poder?.toString(),
    nivelMonstro: dados.nivelMonstro?.toString(),
    niveis: plural(dados.niveis, "nível", "níveis"),
    quantidade: plural(dados.quantidade, "carta", "cartas"),
    classe: dados.classe,
    classeAntiga: dados.classeAntiga,
    dado: dados.dado?.toString(),
    dadoMonstro: dados.dadoMonstro?.toString(),
    segundos: dados.segundos?.toString(),
  };
  // Missing fields show "?" instead of a raw placeholder; whitespace collapse keeps it on one line.
  const linha = `Mestre: ${modelo.replace(/\{(\w+)\}/g, (_, chave: string) => valores[chave] ?? "?")}`.replace(/\s+/g, " ");
  return linha.length <= LIMITE ? linha : `${linha.slice(0, LIMITE - 3)}...`;
}
