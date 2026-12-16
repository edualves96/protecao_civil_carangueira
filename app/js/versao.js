// Versão da app e o que mudou em cada uma ("Novidades", em Sobre a app).
// Ao publicar uma versão nova: mude VERSAO aqui e em sw.js, e junte uma entrada ao topo.
// A mesma história está em CHANGELOG.md, para quem mantém a app.

export const VERSAO = '0.17.0';

export const NOVIDADES = [
  {
    versao: '0.17.0',
    data: '15/12/2026',
    itens: [
      'Administração: os administradores podem acrescentar e remover outros administradores na própria app, com uma ligação de convite.',
    ],
  },
  {
    versao: '0.16.3',
    data: '02/12/2026',
    itens: [
      'Se o telemóvel não tiver a voz em português de Portugal, a primeira vez que tocar em "Ouvir a resposta" a app explica, passo a passo, como a instalar (no Android e no iPhone).',
    ],
  },
  {
    versao: '0.16.2',
    data: '02/12/2026',
    itens: [
      '"Ouvir a resposta" fala sempre em português: escolhe a voz de Portugal do telemóvel e diz os números de telefone algarismo a algarismo, como se dizem cá.',
      'Os números sugeridos pelo assistente também são lidos em voz alta.',
    ],
  },
  {
    versao: '0.16.1',
    data: '02/12/2026',
    itens: [
      'O assistente tem cara: um cão de resgate com capacete. Está sempre à mão no botão redondo ao lado do 112.',
      'No ecrã do assistente, a caixa para escrever é maior e o aviso sobre as respostas ocupa menos espaço.',
    ],
  },
  {
    versao: '0.16.0',
    data: '02/12/2026',
    itens: [
      'Perguntar ao assistente: escreva ou diga a sua pergunta (o que fazer num sismo, o que pôr na mochila, que número ligar) e receba uma resposta curta, com base no conteúdo da app, com ligações para os guias e números para tocar e ligar.',
      'A resposta pode ser lida em voz alta. Numa emergência, o assistente começa sempre por mandar ligar 112.',
      'Aparece no menu e no início da app quando a Unidade Local o ligar.',
    ],
  },
  {
    versao: '0.15.2',
    data: '01/12/2026',
    itens: [
      'Na primeira vez que abre a app, ela pergunta se quer receber avisos no telemóvel: basta tocar em "Ativar os avisos". No iPhone, pergunta outra vez quando abrir a app pelo ícone do ecrã principal.',
      'Se o telemóvel já tinha autorizado as notificações, ficam ligadas sozinhas.',
    ],
  },
  {
    versao: '0.15.1',
    data: '01/12/2026',
    itens: [
      'Os avisos da Unidade Local chegam aos telemóveis cerca de um minuto depois de enviados, uma única vez. O mesmo para a mudança de estado dos seus relatos.',
      'Os botões dos formulários (enviar um relato, uma sugestão, entrar) ficam mais afastados das caixas de texto, para não se tocar no sítio errado.',
    ],
  },
  {
    versao: '0.15.0',
    data: '01/12/2026',
    itens: [
      'Notificações no telemóvel, mesmo com a app fechada: incêndio a menos de 10 km, avisos do IPMA para o distrito de Leiria, chuva forte prevista em Caranguejeira, avisos da Unidade Local e o estado dos seus relatos. Escolha o que quer receber em "Notificações".',
      'Os avisos da Unidade Local aparecem também no início da app durante 3 dias.',
      'No iPhone e no iPad, as notificações funcionam com a app instalada no ecrã principal (iOS 16.4 ou mais recente).',
    ],
  },
  {
    versao: '0.14.0',
    data: '01/12/2026',
    itens: [
      'Reportar uma situação: envie à Unidade Local uma árvore caída, uma estrada obstruída, um terreno por limpar ou outra situação de risco, com uma fotografia tirada na app (com a data, a hora e o local escritos por cima) e o sítio no mapa.',
      'Sem rede, o relato fica guardado e segue sozinho quando a rede voltar. Pode acompanhar o estado dos seus relatos.',
      'Sugestões: diga o que gostava de ver na app. Depois de decididas, ficam à vista de todos, sem o nome de quem as fez.',
      'Estradas cortadas indicadas pela Unidade Local, no Mapa da freguesia.',
      'Nova página "Os seus dados", com o que sai do telemóvel e quem o vê. Na primeira vez que abre a app, um aviso curto resume-a.',
      'Antes de abrir a câmara ou de enviar a sua localização pela primeira vez, a app explica para que é e pergunta.',
      'Contactos úteis: Proteção Civil Municipal de Leiria, o número verde e a Câmara Municipal. Em Comunicar online, como receber os avisos da Proteção Civil de Leiria no WhatsApp.',
      'Tabela do vento com os níveis de aviso do IPMA para as rajadas.',
      'Fogos: o que quer dizer cada estado de uma ocorrência (em curso, em resolução, vigilância…).',
    ],
  },
  {
    versao: '0.13.0',
    data: '01/12/2026',
    itens: [
      'Mapa da freguesia: incêndios ativos, pontos de encontro e locais de referência num só mapa, com a chuva prevista para as próximas 12 horas.',
      'O mapa da freguesia fica guardado no telemóvel: sem internet, todos os mapas da app mostram as estradas, os caminhos, as ribeiras e os nomes dos lugares.',
      '"Avisar a família" e "SOS Ambiente" dizem onde está pelo nome do lugar mais perto, por exemplo "Perto de: Cardosos", mesmo sem internet.',
    ],
  },
  {
    versao: '0.12.0',
    data: '01/12/2026',
    itens: [
      'Guias de primeiros socorros: não respira, inconsciente mas a respirar, engasgamento, hemorragia, queimadura e fratura, com figuras novas.',
      'A previsão do tempo passa a ser para Caranguejeira, e não para a cidade de Leiria.',
      'Em cada hora da previsão, a chuva em milímetros e as rajadas de vento. Com chuva forte ou rajadas fortes, aparecem os cuidados a ter.',
      'O risco de incêndio de hoje no concelho de Leiria, calculado pelo IPMA, na página dos avisos. No início, aparece quando é elevado ou maior.',
      'Tabela da chuva: o que pode acontecer em cada nível e os cuidados a ter.',
      'Novos contactos: SOS Ambiente e Território (GNR), Associação Humanitária dos Cardosos, Posto da GNR de Leiria e SMAS de Leiria (avarias de água, 24 horas, e atendimento geral).',
      'Comunicar online: registar uma queima ou queimada, comunicar um ninho de vespa asiática e o plano Reerguer Leiria.',
      'Página do SOS Ambiente e Território: quando contactar o SEPNA, a linha e uma ajuda para preencher o formulário da GNR.',
    ],
  },
  {
    versao: '0.11.1',
    data: '26/11/2026',
    itens: [
      'Quando não há avisos nem incêndios perto, ou faltam dados recentes, o topo do início fica mais pequeno: o tempo de hoje aparece em grande e o estado numa só linha, com uma frase curta.',
      'Texto do topo mais fácil de ler, com mais contraste.',
    ],
  },
  {
    versao: '0.11.0',
    data: '24/11/2026',
    itens: [
      'A temperatura de hoje no topo do início: a máxima, a mínima, a probabilidade de chuva e um desenho do tempo, com a previsão do IPMA para Leiria.',
      'Na página dos avisos, um cartão para hoje e cada um dos 3 dias seguintes, com a máxima, a mínima, a chuva e o vento.',
      'Em cada dia, deslize a nuvem para ver a temperatura, o tempo e a chuva hora a hora. O fundo do cartão muda com o tempo: sol, nuvens, chuva, trovoada, nevoeiro ou neve, e de noite fica escuro, com lua e estrelas.',
      'A previsão fica guardada no telemóvel e continua a aparecer sem rede.',
    ],
  },
  {
    versao: '0.10.0',
    data: '17/11/2026',
    itens: [
      'Avisar a família: uma SMS a dizer que está bem (ou que precisa de ajuda) e onde está. Funciona sem internet, basta haver rede.',
      'O sítio vai em palavras, por exemplo "Perto de: Junta de Freguesia de Caranguejeira (300 m a norte)", e com uma ligação para o mapa.',
      'Quem recebe a SMS toca na ligação e vê onde a pessoa está, a que distância fica e como lá chegar.',
      'A localização só sai do telemóvel na mensagem que enviar. A app não a guarda nem a envia para nenhum servidor.',
    ],
  },
  {
    versao: '0.9.0',
    data: '16/11/2026',
    itens: [
      'O topo do início mostra o que é mais grave para Caranguejeira: um incêndio ativo a menos de 10 km, senão um aviso do IPMA, senão verde. Os incêndios noutros pontos do distrito passam para uma linha por baixo.',
      'Dados dos fogos com mais de uma hora deixam de aparecer como atuais, no início e na página dos fogos. A app diz se é falta de rede ou atraso do Fogos.pt.',
      'Nos mapas, um dedo volta a deslizar a página; para mover o mapa, use dois dedos.',
      'Tocar no mapa dos pontos de encontro pergunta antes de guardar, e trocar um ponto pode ser desfeito.',
      'Menu mais curto: os três kits, o plano com os pontos de encontro e o simulacro com o quiz ficam juntos, com separadores. Os contactos úteis sobem para o topo.',
    ],
  },
  {
    versao: '0.8.1',
    data: '14/11/2026',
    itens: [
      'O topo do início passa a mostrar os fogos: vermelho com um incêndio ativo perto de Caranguejeira, laranja com incêndios noutros pontos do distrito e verde sem incêndios.',
      'Os avisos do tempo do IPMA ficam numa linha logo a seguir.',
      'Em computadores com ecrã mais baixo, o menu lateral cabe inteiro, sem barra de deslizar.',
    ],
  },
  {
    versao: '0.8.0',
    data: '12/11/2026',
    itens: [
      'Kit do carro: o que ter no carro para esperar várias horas numa estrada cortada.',
      'O kit de emergência e o kit do carro perguntam quantas pessoas vivem consigo e calculam a água (por exemplo, 27 litros para 3 pessoas).',
      'Dois guias novos: "Ordem para sair de casa" e "Falta de água prolongada".',
      'Esta lista de novidades.',
    ],
  },
  {
    versao: '0.7.0',
    data: '12/11/2026',
    itens: [
      'Fogos: as ocorrências ativas no distrito de Leiria num mapa e numa lista, com dados do Fogos.pt, e um aviso no início se houver um incêndio ativo a menos de 10 km.',
      'Imprimir o kit, a mochila, os contactos e o plano da família numa folha A4.',
      'Itens opcionais (bebés, animais, extras) já não contam para acabar o kit e a mochila.',
      'Guardar uma cópia dos seus dados e repô-la noutro telemóvel.',
      'Simulacro: treinar a saída de casa com cronómetro.',
      'Quiz com 13 perguntas sobre autoproteção.',
    ],
  },
  {
    versao: '0.6.0',
    data: '12/11/2026',
    itens: [
      'Plano da família: quem vive em casa, contactos, pontos de encontro e como sair.',
      'Pontos de encontro num mapa de Caranguejeira, com "Onde estou" e "Como chegar".',
      'Prazos de validade da água, comida, medicamentos e pilhas, com aviso no início quando algo está a acabar.',
      'O início mostra quanto falta no kit, na mochila, no plano e nos pontos de encontro.',
    ],
  },
  {
    versao: '0.5.0',
    data: '12/11/2026',
    itens: [
      'Kit mochila de emergência, para 3 a 5 dias fora de casa.',
      'Guia "Como arrumar a mochila": a mochila desenhada enche-se à medida que se desce pelos passos.',
      'Ligações e botões mais fáceis de tocar, e o que falta sempre à vista.',
    ],
  },
  {
    versao: '0.4.1',
    data: '11/11/2026',
    itens: [
      'Kit de emergência com grupos que abrem e fecham, ícones e progresso por grupo.',
      'Sismos com o diagrama ao lado da lista nos ecrãs grandes.',
      'Nome oficial da unidade e lápis para quem gere a app editar o conteúdo.',
    ],
  },
  {
    versao: '0.4.0',
    data: '11/11/2026',
    itens: [
      'Novo endereço: upcc.pt.',
      'Avisos com uma linha do tempo dos próximos 3 dias.',
      'Sismos num diagrama com Caranguejeira ao centro.',
      'A Proteção Civil passa a poder editar o kit, os contactos e os guias.',
    ],
  },
  {
    versao: '0.3.0',
    data: '11/11/2026',
    itens: [
      'Avisos do IPMA para o distrito de Leiria, em direto e guardados para ver sem rede.',
      'Sismos recentes registados pelo IPMA perto de Caranguejeira.',
    ],
  },
  {
    versao: '0.2.0',
    data: '11/11/2026',
    itens: [
      'Guias "O que fazer se…" com figuras animadas para 9 riscos.',
      'Contactos úteis: toque para ligar, só números confirmados.',
      'Kit de emergência para 72 horas.',
    ],
  },
  {
    versao: '0.1.0',
    data: '11/11/2026',
    itens: [
      'Primeira versão: a app instala-se no telemóvel e funciona sem internet.',
    ],
  },
];
