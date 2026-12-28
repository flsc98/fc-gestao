/* FC TECH Gestão — roteiros do guia de diagnóstico: só o conteúdo (causas, testes e problemas) e a conta das causas.
   Para acrescentar um defeito: crie o problema em PROBLEMAS com as causas (peso inicial = o quanto é comum) e os testes, na ordem de fazer.
   Cada resposta soma ou tira pontos das causas. Os ids ficam gravados nas OS: não renomear. */
const O = (id, t, p = {}) => ({ id, t, p });
// g: 1 = por fora, 2 = aparelho aberto, 3 = na placa
const T = (g, nome, como, ops, extra = {}) => ({ g, nome, como, ops, ...extra });
const N = (g, nome, como, un, faixas, extra = {}) => ({ g, nome, como, un, faixas: faixas.map(([ate, t, p = {}]) => ({ ate, t, p })), ...extra });
const M = (g, nome, como, ops) => ({ g, nome, como, ops, multi: true });
export const ehApple = c => /apple|iphone|ipad/i.test(`${c.marca || ""} ${c.modelo || ""}`);
export const GRUPOS = { 1: "Por fora, sem abrir", 2: "Com o aparelho aberto", 3: "Na placa" };
const INF = Infinity;

/* ================= celular e tablet ================= */
const cel = {
  causas: {
    bat: ["Bateria descarregada demais ou com defeito", "Teste com outra bateria boa, ou ligue pela fonte de bancada com cabo de boot. Se ligar, troque a bateria."],
    cabo: ["Carregador ou cabo", "Teste com um conjunto que você sabe que está bom."],
    carga: ["Conector de carga, flex ou subplaca", "Limpe a porta e teste com outro conector, flex ou subplaca antes de mexer na placa."],
    cicarga: ["Circuito de carga na placa (CI de carga e proteção)", "Confira se os 5 V do carregador chegam ao CI de carga e se ele entrega a linha principal (cerca de 3 a 4,2 V)."],
    botao: ["Botão power, flex do botão ou a linha dele", "Encoste o contato do botão no terra, no conector do flex, conferindo o ponto no esquema. Se ligar, o defeito é no botão ou no flex."],
    tela: ["Tela com defeito", "Ligue com outra tela de teste, sem colar."],
    contela: ["Circuito da tela na placa (conector, filtros, luz de fundo, touch)", "Compare as medidas em diodo do conector da tela com as do esquema ou de uma placa boa. No iPhone, o iBridge de tela facilita."],
    soft: ["Sistema travado ou corrompido", "Tente a reinicialização forçada e o modo de recuperação. Regravar pode apagar os dados: combine antes com o cliente."],
    vbat: ["Curto na linha da bateria (VBAT)", "Sem a bateria, meça em diodo o positivo do conector dela. Em curto, aplique tensão baixa (comece em 1 V, com limite de corrente) e procure o que esquenta."],
    vph: ["Curto ou fuga na linha principal (VPH_PWR, ou PP_VDD_MAIN no iPhone)", "Meça a linha em diodo e procure o capacitor ou CI que esquenta. Nunca aplique mais do que a tensão normal da linha."],
    sec: ["Curto numa linha secundária (depois do CI de energia)", "Meça em diodo as bobinas em volta do CI de energia. As do processador têm valor naturalmente baixo: compare com o esquema."],
    pmic: ["CI de energia (PMIC) ou o cristal dele", "Confira se a linha principal chega ao CI e se as saídas aparecem ao apertar o power. Entrada boa e nenhuma saída, sem curto nelas, aponta para o CI."],
    cpu: ["Processador ou memória (solda solta ou defeito)", "Veja se o PC reconhece o aparelho em modo de serviço e se o consumo muda ao apertar de leve a região. Reparo de alto risco para os dados: avise o cliente."],
    perif: ["Peça ligada à placa em curto (câmera, sensor, flex, tela)", "Desligue os flex um por um e veja em qual a fuga some ou o aparelho volta a ligar."],
    oxid: ["Oxidação por umidade", "Desligue a bateria, tire as blindagens que der e limpe com álcool isopropílico antes de ligar de novo. Depois refaça as medidas."],
    app: ["Aplicativo ou sistema consumindo demais", "Veja o consumo por aplicativo nos ajustes e teste em modo seguro."],
    rede: ["Operadora, chip ou aparelho bloqueado", "Teste o chip em outro aparelho e consulte a situação do IMEI."],
    leitor: ["Leitor ou bandeja do chip", "Confira os pinos do leitor e a bandeja. Teste com outra."],
    antena: ["Antena, cabo coaxial ou contatos da carcaça", "Confira o encaixe do cabo coaxial e os contatos. Aparelho já aberto costuma ficar com ele solto."],
    radio: ["Circuito de rede ou Wi-Fi na placa", "Veja se o IMEI, a banda base ou o endereço do Wi-Fi aparecem nos ajustes. Se não aparecem, o defeito é na placa."],
    som: ["Alto-falante, auricular ou microfone", "Teste a peça de outro aparelho ou meça a bobina: alto-falante e auricular costumam dar de 4 a 32 Ω."],
    ciaudio: ["Circuito de áudio na placa", "Se a peça nova não resolve e o flex está bom, meça as linhas de áudio e compare com o esquema."],
    sujeira: ["Sujeira na tela de proteção ou na porta", "Limpe com escova macia e refaça o teste."],
    cam: ["Câmera com defeito", "Teste com outra câmera do mesmo modelo."],
    concam: ["Conector ou alimentação da câmera na placa", "Confira os pinos do conector e as tensões da câmera. No iPhone 6 a 7 Plus, o iBridge de câmera ajuda."]
  },
  testes: {
    hist: M(1, "O que aconteceu antes do defeito?", "Pergunte ao cliente. Pode marcar mais de um.", [
      O("queda", "Caiu ou levou pancada", { tela: 2, contela: 1, cpu: 2, perif: 1, antena: 1, cam: 1 }), O("agua", "Molhou ou pegou umidade", { oxid: 5, vph: 1, vbat: 1, carga: 1 }),
      O("atualizou", "Atualizou ou travou antes", { soft: 4 }), O("carregando", "Parou enquanto carregava", { cicarga: 2, carga: 1, vbat: 1, vph: 1 }),
      O("reparo", "Já foi aberto ou consertado", { contela: 2, perif: 2, botao: 1, antena: 2, vph: 1 }), O("parado", "Ficou muito tempo guardado", { bat: 4 }),
      O("bateria", "A bateria já durava pouco ou estufou", { bat: 4 }), O("nada", "Parou do nada", { pmic: 1, cpu: 1 })]),
    sinais: T(1, "O aparelho dá algum sinal de vida?", "Ligue no carregador por alguns minutos. Escute sons, sinta a vibração e tente ligar para o número.", [
      O("nada", "Nada", { bat: 1, pmic: 1, vph: 1, tela: -2 }), O("vibra", "Vibra, toca ou faz som, sem imagem", { tela: 5, contela: 3, bat: -3, pmic: -4, vbat: -5, vph: -4, botao: -4, cpu: -2, sec: -2 }),
      O("logo", "Mostra a marca e trava ou reinicia", { soft: 4, cpu: 2, bat: 1, perif: 1, tela: -4, contela: -4, vbat: -5, botao: -2 }), O("icone", "Só mostra o símbolo de bateria", { bat: 4, carga: 2, cicarga: 2, tela: -5, vbat: -4, cpu: -2, botao: 1 })]),
    forcado: T(1, "Reinicialização forçada", "Com alguma carga, segure power e volume para baixo por 10 a 20 segundos. No iPhone 8 em diante: volume +, volume −, e segure o lateral.", [
      O("ligou", "Ligou", { soft: 5, bat: 1, pmic: -4, cpu: -2, vbat: -5, vph: -4, tela: -3 }), O("nada", "Não mudou nada", { soft: -1 })]),
    usb: N(1, "Consumo no carregador", "Use um testador USB ou a fonte em 5 V, com cabo bom. Olhe depois de uns 2 minutos.", "A", [
      [0.03, "Não puxa corrente: a energia nem entra no circuito de carga", { carga: 3, cabo: 2, cicarga: 2, bat: 1 }], [0.25, "Puxa pouco: pode ser bateria muito baixa ou o circuito de carga", { bat: 2, cicarga: 2, vph: 1, carga: 1 }],
      [INF, "Puxa corrente normal: o caminho da carga funciona", { carga: -3, cabo: -3, cicarga: -2, tela: 1, bat: 1 }]]),
    trocacabo: T(1, "Com outro carregador e outro cabo", "Use um conjunto que carrega outro aparelho normalmente.", [O("resolve", "Resolveu", { cabo: 7, carga: -4, cicarga: -4, bat: -3 }), O("mexe", "Só funciona mexendo no cabo", { carga: 6, cabo: 1, cicarga: -3, bat: -2 }), O("igual", "Continua igual", { cabo: -5 })]),
    porta: T(1, "Como está a porta de carga?", "Olhe com luz ou no microscópio.", [O("suja", "Suja, com fiapos", { carga: 4 }), O("ruim", "Pinos tortos, gastos ou oxidados", { carga: 5, oxid: 1 }), O("boa", "Limpa e firme", { carga: -1 })]),
    pc: T(1, "O computador reconhece o aparelho?", "Ligue no PC com cabo de dados e olhe o Gerenciador de Dispositivos, ou o iTunes / app Dispositivos no iPhone.", [
      O("normal", "Reconhece como celular normal", { tela: 4, contela: 3, bat: -3, pmic: -5, cpu: -4, vbat: -5, vph: -5, botao: -2 }), O("servico", "Porta de serviço (Qualcomm 9008, MediaTek, Exynos)", { cpu: 4, soft: 3, pmic: -2, vbat: -4, vph: -3, tela: -3, botao: -2 }),
      O("dfu", "iPhone em recuperação ou DFU", { soft: 4, cpu: 2, pmic: -2, vbat: -4, vph: -3, tela: -1 }), O("nada", "Nada aparece", { pmic: 1, carga: 1, tela: -1 })]),
    molhou: T(2, "Sinais de umidade", "Olhe o indicador (branco ficou vermelho ou rosa), os conectores e as blindagens.", [O("oxid", "Tem oxidação visível", { oxid: 6, carga: 1 }), O("indic", "Só o indicador mudou de cor", { oxid: 3 }), O("nao", "Tudo limpo", { oxid: -4 })]),
    batv: N(2, "Tensão da bateria", "Multímetro em tensão contínua (V⎓), com a bateria desligada da placa. Meça no conector dela, sem encostar uma ponta na outra.", "V", [
      [2.8, "Zerada ou com a proteção aberta. Se estufou, não recarregue", { bat: 5, vbat: 1, vph: 1 }], [3.4, "Baixa demais para ligar. Carregue e meça de novo", { bat: 3, carga: 1, cicarga: 1 }],
      [4.7, "Tensão boa. Ela ainda pode cair ao ligar, então teste com carga", { bat: -2 }], [9.5, "Normal só em bateria de duas células (7 a 9 V)", { bat: -1 }], [INF, "Alta demais para bateria de celular. Confira a medida"]]),
    batnova: T(2, "Com outra bateria boa", "Ou com cabo de boot na fonte de bancada.", [O("liga", "Funciona normal", { bat: 7, pmic: -5, vbat: -5, vph: -4, cpu: -4, tela: -4, botao: -5, cicarga: 1, sec: -4 }), O("igual", "Continua igual", { bat: -6 })]),
    telanova: T(2, "Com outra tela de teste", "Desligue a bateria antes de soltar ou encaixar a tela, para não queimar a luz de fundo.", [O("resolve", "Resolveu", { tela: 8, contela: -5, pmic: -5, cpu: -4, soft: -4 }), O("igual", "Continua igual", { tela: -6, contela: 2 })]),
    luz: T(1, "Aponte uma lanterna para a tela", "Em tela LCD, a imagem fraquinha aparece quando só a luz de fundo queimou.", [O("fraca", "Vejo uma imagem bem fraca", { contela: 4, tela: 2 }), O("nada", "Não vejo nada", { tela: 1 })]),
    ibcarga: T(2, "iBridge ou testador na linha de carga", "No conector de carga, confira a entrada de 5 V (VBUS), os dados (D+ e D−) e os CC, no tipo C. Compare com os valores impressos na placa do iBridge.", [
      O("ok", "Linhas normais e 5 V chegando à placa", { carga: -5, cabo: -3, cicarga: 3, bat: 1 }), O("semvbus", "Falta 5 V ou há linha aberta", { carga: 5, cicarga: -1 }), O("curto", "Linha de carga em curto", { cicarga: 4, carga: 3, oxid: 1 }), O("dados", "5 V bom, mas D+/D− ou CC fora do valor", { carga: 3, cicarga: 3 })]),
    botaot: T(2, "Botão power", "Meça a continuidade do botão apertado, ou acione pelo conector do flex.", [O("aciona", "Pelo conector o aparelho liga", { botao: 8, pmic: -5, cpu: -5, bat: -4, vbat: -5, vph: -5 }), O("aberto", "O botão não fecha contato", { botao: 6 }), O("preso", "Fica sempre acionado", { botao: 5 }), O("ok", "Botão bom e nada muda", { botao: -5, pmic: 1 })]),
    diodo: T(3, "Positivo da bateria na placa, em diodo", "Bateria desligada. Ponta vermelha no terra e preta no positivo do conector da bateria, na placa.", [
      O("curto", "Perto de 0,000 (apita)", { vbat: 6, cicarga: 2, bat: -1, botao: -4, soft: -5, tela: -5 }), O("baixo", "De 0,050 a 0,200", { vph: 3, vbat: 3, oxid: 1, cicarga: 1 }), O("bom", "De 0,200 a 0,800", { vbat: -5, vph: -1 }), O("ol", "Aberto (OL)", { cicarga: 2, vbat: -5 })]),
    antes: N(3, "Fonte de bancada ANTES de apertar o power", "Fonte em 4,0 V com limite de 1 a 2 A, no lugar da bateria, com cabo de boot. Confira a polaridade. Não aperte nada e anote o consumo. Se a medida em diodo deu curto, não ligue em 4 V: comece em 1 V.", "A", [
      [0.005, "Sem fuga: as linhas da bateria e principal não estão em curto direto", { vbat: -5, vph: -4, perif: -1, oxid: -1 }], [0.03, "Fuga pequena", { vph: 2, perif: 2, oxid: 2, pmic: 1 }],
      [0.3, "Fuga antes do power: suspeite da linha principal", { vph: 5, perif: 2, cicarga: 2, oxid: 1, botao: -3, soft: -4, tela: -2 }], [INF, "Consumo alto sem ligar: curto antes do power", { vbat: 5, vph: 4, cicarga: 3, botao: -5, soft: -5, tela: -3, cpu: -2 }]]),
    depois: N(3, "Fonte de bancada DEPOIS de apertar o power", "Aperte e anote o maior valor em uns 10 segundos, descontando o que já consumia antes.", "A", [
      [0.005, "O aparelho nem percebeu o botão", { botao: 4, pmic: 3, soft: -4, tela: -5, contela: -4, sec: -3, cpu: -1 }], [0.08, "Começa e para cedo: faltam alimentações ou o processador não responde", { pmic: 3, sec: 2, cpu: 2, tela: -4, botao: -4, soft: -1 }],
      [0.25, "Liga as tensões, mas não carrega o sistema", { cpu: 4, soft: 2, sec: 1, pmic: 1, tela: -2, botao: -5, vbat: -3 }], [1.5, "Consumo de aparelho ligando: olhe a tela e o sistema", { tela: 3, contela: 2, soft: 2, pmic: -4, botao: -6, vbat: -5, vph: -3, cpu: -1 }],
      [INF, "Dispara ao ligar: curto numa linha que só recebe energia depois do power", { sec: 6, vph: 1, perif: 2, tela: -2, botao: -6, soft: -4, vbat: -3 }]], { se: r => lerMedida(r.antes, "A") !== null }),
    comp: T(3, "Como o consumo se comporta ao ligar?", "Olhe o ponteiro ou o gráfico da fonte.", [
      O("parado", "Sobe e fica parado num valor", { cpu: 2, pmic: 2, soft: 1 }), O("cai", "Sobe e volta a zero ao soltar", { cpu: 2, pmic: 3 }), O("ciclo", "Sobe e cai em ciclos", { soft: 3, cpu: 2, perif: 2, tela: -2 }), O("varia", "Varia bastante, como um aparelho ligando", { tela: 4, contela: 3, soft: 1, cpu: -3, pmic: -4, sec: -3 })]),
    flex: T(3, "Desligando os flex um por um", "Deixe só a placa na fonte e repita as medidas. Ligue de volta uma peça de cada vez.", [O("some", "O problema some sem uma das peças", { perif: 8, vph: -4, vbat: -4, sec: -3, cpu: -4, pmic: -4 }), O("fica", "Continua só com a placa", { perif: -6, tela: -3 })]),
    calor: T(3, "O que esquenta?", "Com o consumo alto, use câmera térmica, álcool isopropílico ou breu. Aplique tensão baixa e com limite de corrente.", [
      O("carga", "CI de carga", { cicarga: 6, vbat: 1 }), O("cap", "Um capacitor", { vph: 4, vbat: 2, sec: 1 }), O("pmic", "CI de energia", { pmic: 4, sec: 3 }), O("cpu", "Processador ou memória", { cpu: 4, sec: 2 }), O("rf", "Amplificador de sinal", { vbat: 4, vph: 2 }), O("nada", "Nada esquenta", { vbat: -2, vph: -1, sec: -1 })], { se: r => lerMedida(r.antes, "A") > 0.005 || lerMedida(r.depois, "A") > 1.5 || lerMedida(r.repouso, "A") > 0.005 || ["curto", "baixo"].includes(r.diodo) || r.ibcarga === "curto" }),
    tensao: T(3, "Linha principal (VPH_PWR / PP_VDD_MAIN)", "Com a fonte ou o carregador, meça num capacitor da linha. O normal é acompanhar a bateria, de 3 a 4,2 V.", [O("ok", "Presente e firme", { vph: -4, cicarga: -3, pmic: 3, cpu: 1 }), O("falta", "Ausente", { cicarga: 4, vph: 3, pmic: -1 }), O("oscila", "Aparece e cai", { vph: 3, sec: 2, cicarga: 1 })]),
    pmicv: T(3, "Saídas do CI de energia ao apertar o power", "Meça nas bobinas em volta do CI de energia (por exemplo, a linha de 1,8 V).", [O("nenhuma", "Nenhuma aparece", { pmic: 5, botao: 1, cpu: -2 }), O("parte", "Só algumas aparecem", { sec: 4, pmic: 3 }), O("todas", "Todas aparecem", { cpu: 5, pmic: -5, soft: 1, sec: -4 })]),
    modoseg: T(1, "Em modo seguro ou sem aplicativos", "Android: segure Desligar até aparecer o modo seguro. iPhone: veja em Ajustes → Bateria.", [O("melhora", "Melhora", { app: 6, soft: 2, bat: -2 }), O("igual", "Continua igual", { app: -4 })]),
    saude: T(1, "Saúde da bateria", "iPhone: Ajustes → Bateria. Android: aplicativo do fabricante ou de medição.", [O("boa", "Acima de 85%", { bat: -2 }), O("media", "De 75% a 85%", { bat: 2 }), O("ruim", "Abaixo de 75% ou pede manutenção", { bat: 5 })]),
    quando: T(1, "Quando ele desliga ou reinicia?", "", [O("carga", "Com a bateria em 20% a 60%, ou abrindo a câmera", { bat: 5 }), O("ciclo", "No iPhone, a cada 3 minutos mais ou menos", { perif: 6, carga: 2 }), O("quente", "Quando esquenta", { bat: 2, cpu: 2, app: 1 }), O("mexe", "Quando torce ou aperta", { cpu: 5, bat: 1 }), O("sempre", "Logo depois de ligar", { soft: 3, cpu: 1, perif: 1 })]),
    repouso: N(3, "Consumo desligado, na fonte", "Fonte em 4,0 V no lugar da bateria, aparelho desligado.", "A", [[0.005, "Sem fuga", { vph: -4, perif: -2, oxid: -1 }], [INF, "Fuga com o aparelho desligado: é na placa ou numa peça", { vph: 5, perif: 3, oxid: 2, bat: -2, app: -4 }]]),
    toque: T(1, "Como o toque falha?", "Teste desenhando na tela inteira. Tire a película e a capinha antes.", [O("faixa", "Falha numa faixa ou região", { tela: 5 }), O("sozinho", "Toca sozinho", { tela: 3, carga: 1, cabo: 1 }), O("todo", "Não responde em nada", { tela: 2, contela: 3, soft: 1 }), O("carregando", "Só falha carregando", { cabo: 7, tela: -2 })]),
    chip: T(1, "Com outro chip", "Use um chip que funciona em outro aparelho.", [O("ok", "Funciona", { rede: 7, leitor: -4, radio: -5, antena: -4 }), O("nao", "Não lê nenhum chip", { leitor: 5, radio: 2, rede: -3 }), O("sem", "Lê o chip, mas fica sem sinal", { antena: 3, radio: 3, leitor: -4, rede: 1 })]),
    imei: T(1, "IMEI nos ajustes ou em *#06#", "Compare com o da bandeja ou da caixa.", [O("ok", "Aparece certo", { radio: -2, rede: 1, antena: 1 }), O("nao", "Vazio, zerado ou diferente", { radio: 7, rede: -3, antena: -3, leitor: -3 })]),
    wifi: T(1, "Wi-Fi e Bluetooth", "Teste perto do roteador.", [O("ok", "Os dois funcionam", { radio: -1 }), O("fraco", "Só pega perto do roteador", { antena: 6 }), O("cinza", "O botão não liga ou fica cinza", { radio: 6, antena: -4, soft: 1 })]),
    somt: M(1, "Onde falta som?", "Grave um áudio, faça uma ligação no viva-voz e use um fone Bluetooth.", [O("alto", "Alto-falante", { som: 3, sujeira: 2 }), O("auric", "Auricular, na ligação", { som: 3, sujeira: 3 }), O("mic", "Microfone", { som: 2, sujeira: 2, carga: 2 }), O("tudo", "Tudo ao mesmo tempo", { ciaudio: 5, som: -3, soft: 1 }), O("bt", "Até no fone Bluetooth", { soft: 5, som: -5 })]),
    somnovo: T(2, "Com a peça de som nova, ou medindo a antiga", "", [O("resolve", "Resolveu, ou a antiga estava aberta", { som: 7, ciaudio: -5 }), O("igual", "Continua sem som", { som: -5, ciaudio: 5 })]),
    camt: T(1, "Como a câmera falha?", "Teste todas as câmeras e a lanterna, também por outro aplicativo.", [O("uma", "Só uma câmera falha", { cam: 4, soft: -2 }), O("todas", "Todas falham", { concam: 3, soft: 3, cam: -1 }), O("foco", "Treme ou não foca", { cam: 6 }), O("mancha", "Mancha ou embaçado", { cam: 3, oxid: 2 })]),
    camnova: T(2, "Com outra câmera de teste", "", [O("resolve", "Resolveu", { cam: 8, concam: -5 }), O("igual", "Continua igual", { cam: -6, concam: 5 })])
  },
  problemas: [
    { id: "naoliga", nome: "Não liga", re: /nao (esta )?(lig|inici)|sem ligar|morto|apagou|nao da sinal|desligou e/, causas: { bat: 2, tela: 1, carga: 1, vph: 1, pmic: 0, cpu: 0, soft: 1, botao: 0, vbat: 0, cicarga: 0, sec: 0, perif: 0, oxid: 0, contela: 0 },
      testes: ["hist", "sinais", "forcado", "usb", "pc", "molhou", "batv", "batnova", "ibcarga", "telanova", "botaot", "diodo", "antes", "depois", "comp", "flex", "calor", "tensao", "pmicv"],
      lembrar: ["Carregar por 30 minutos com carregador bom antes de abrir", "Perguntar se há dados importantes e avisar do risco", "Conferir se a bateria está estufada", "Fotografar a placa e a posição dos parafusos", "Desligar a bateria antes de mexer em qualquer conector"] },
    { id: "naocarrega", nome: "Não carrega", re: /(^|[^s])carreg|conector|\bcarga|usb/, causas: { carga: 3, cabo: 2, bat: 1, cicarga: 1, oxid: 0, soft: 0, vph: 0 }, testes: ["trocacabo", "porta", "hist", "usb", "saude", "molhou", "ibcarga", "batv", "batnova", "tensao", "calor"],
      lembrar: ["Testar também com carregador sem fio, se o modelo tiver", "Limpar a porta com o aparelho desligado", "Conferir se a bateria está estufada"] },
    { id: "touch", nome: "Toque não funciona ou toca sozinho", re: /touch|toque|toca sozinh|fantasma/, causas: { tela: 3, contela: 1, soft: 0, cabo: 0, carga: 0, oxid: 0 }, testes: ["toque", "hist", "forcado", "molhou", "telanova"], lembrar: ["Tirar película e capinha antes de testar", "Limpar a tela e testar sem carregador"] },
    { id: "semimagem", nome: "Liga, mas sem imagem", re: /sem imagem|tela (preta|escura|apagada|branca|verde)|nao da (imagem|video)|display|listra|mancha|trinc|quebr|frontal|\btela\b/, causas: { tela: 3, contela: 1, oxid: 0, soft: 0, cpu: 0 }, testes: ["hist", "sinais", "luz", "forcado", "pc", "molhou", "telanova"],
      lembrar: ["Conferir se tela, brilho e sensor de proximidade estão livres de película", "Conferir se a nova tela é da versão certa do modelo", "Desligar a bateria antes de trocar a tela"] },
    { id: "bateria", nome: "Descarrega rápido ou esquenta", re: /descarreg|bateria|esquent|aquec|dura pouco/, causas: { bat: 3, app: 1, vph: 0, perif: 0, oxid: 0, soft: 0, cicarga: 0 }, testes: ["saude", "modoseg", "hist", "batv", "molhou", "batnova", "repouso", "flex", "calor"], lembrar: ["Conferir se a bateria está estufada: se estiver, não aperte nem recarregue", "Ver quantas horas de tela o cliente usa por dia"] },
    { id: "reinicia", nome: "Reinicia ou desliga sozinho", re: /reinici|desliga sozinh|loop|trav(a|ando) (na|no) (logo|marca)|fica (na|no) (logo|marca)/, causas: { bat: 2, soft: 2, cpu: 0, perif: 0, carga: 0, app: 0, oxid: 0, botao: 0, sec: 0 }, testes: ["quando", "hist", "saude", "modoseg", "forcado", "molhou", "batnova", "botaot", "flex", "comp"], lembrar: ["Conferir se há espaço livre na memória", "Fazer cópia dos dados antes de regravar o sistema"] },
    { id: "sinal", nome: "Sem sinal ou não lê o chip", re: /sinal|chip|sim ?card|rede|sem servico|operadora|imei/, causas: { rede: 2, leitor: 1, antena: 1, radio: 1, soft: 0, oxid: 0 }, testes: ["chip", "imei", "wifi", "hist", "forcado", "molhou"], lembrar: ["Desligar o modo avião e redefinir as redes", "Consultar se o IMEI tem bloqueio"] },
    { id: "wifi", nome: "Wi-Fi ou Bluetooth com defeito", re: /wi-?fi|bluetooth|internet/, causas: { antena: 1, radio: 1, soft: 2, oxid: 0 }, testes: ["wifi", "hist", "forcado", "molhou"], lembrar: ["Testar em outra rede Wi-Fi", "Redefinir as configurações de rede"] },
    { id: "som", nome: "Sem som ou microfone ruim", re: /\bsom\b|audio|alto.?falante|auricular|microfone|nao (ouve|escuta)|mudo/, causas: { som: 2, sujeira: 2, ciaudio: 0, carga: 0, soft: 1, oxid: 0 }, testes: ["somt", "hist", "forcado", "molhou", "somnovo"], lembrar: ["Conferir a chave de silencioso, o volume e o modo Não perturbe", "Limpar as telinhas de proteção"] },
    { id: "camera", nome: "Câmera com defeito", re: /camera|foto|lanterna|flash|foco/, causas: { cam: 2, soft: 1, concam: 0, oxid: 0 }, testes: ["camt", "hist", "forcado", "molhou", "camnova"], lembrar: ["Limpar a lente e tirar a capinha", "Testar em outro aplicativo"] },
    { id: "molhou", nome: "Molhou", re: /molh|agua|umid|oxid|caiu no mar|piscina/, causas: { oxid: 4, vph: 1, vbat: 0, bat: 1, tela: 1, carga: 1, perif: 0, cicarga: 0, cpu: 0 }, testes: ["molhou", "sinais", "batv", "diodo", "antes", "depois", "flex", "calor"], lembrar: ["Não carregar nem ligar antes de limpar", "Desligar a bateria primeiro", "Perguntar se foi água doce, do mar ou outra bebida, e há quanto tempo", "Avisar que podem surgir defeitos depois"] }
  ]
};

/* ================= notebook ================= */
const note = {
  causas: {
    fonte: ["Carregador (fonte) com defeito", "Meça a saída e teste com outra fonte da mesma tensão, com potência igual ou maior."],
    jack: ["Conector de energia (jack ou USB-C)", "Meça se a tensão chega na placa, logo depois do conector, mexendo no plugue."],
    bat: ["Bateria", "Teste sem a bateria, só na fonte. Depois compare com outra."],
    ram: ["Memória RAM ou mau contato no encaixe", "Limpe os contatos e teste um pente por vez, em cada encaixe."],
    tela: ["Tela ou cabo flat da tela", "Teste em monitor externo. Se der imagem fora, confira o flat e depois a tela."],
    entrada: ["Entrada de energia na placa (proteção, MOSFETs ou CI de carga)", "Siga a tensão da fonte pelos dois primeiros MOSFETs e pelo resistor de medição de corrente."],
    curto: ["Curto na linha principal (19 V)", "Com tudo desligado, meça a resistência da linha para o terra. Aplique tensão baixa com limite de corrente e procure o que esquenta."],
    alw: ["Tensões fixas de 3,3 V e 5 V", "Meça nas bobinas do conversor de 3 V e 5 V. Se faltarem, confira a alimentação e o sinal que liga o CI."],
    ec: ["Controlador da placa (EC) ou BIOS", "Com 3,3 V e 5 V presentes, veja se o botão chega ao EC e se ele responde. Guarde uma cópia da BIOS antes de regravar."],
    botao: ["Botão liga/desliga ou o flat dele", "Acione pelo conector do botão."],
    cpu: ["Processador, chipset ou vídeo na placa", "Confira as tensões do processador. A bobina dele tem resistência naturalmente baixa: não confunda com curto."],
    calor: ["Sujeira, pasta térmica seca ou ventoinha", "Limpe, troque a pasta térmica e confira se a ventoinha gira."],
    disco: ["SSD ou HD com defeito", "Veja a saúde do disco (CrystalDiskInfo). Copie os dados antes de tudo."],
    soft: ["Windows, driver ou vírus", "Teste com um pendrive de inicialização. Se funcionar bem nele, o defeito é no sistema."],
    pouca: ["Pouca memória ou HD antigo", "Veja o uso de memória e disco no Gerenciador de Tarefas. SSD e mais memória costumam resolver."],
    teclado: ["Teclado ou touchpad", "Teste com teclado e mouse USB. Confira o encaixe do flat antes de trocar."],
    oxid: ["Líquido ou oxidação", "Desligue a bateria e limpe com álcool isopropílico antes de ligar."]
  },
  testes: {
    hist: M(1, "O que aconteceu antes?", "Pergunte ao cliente. Pode marcar mais de um.", [O("queda", "Caiu ou levou pancada", { tela: 2, disco: 2, jack: 1, ram: 1 }), O("agua", "Caiu líquido", { oxid: 5, teclado: 2, curto: 1 }), O("raio", "Queda de energia ou raio", { fonte: 3, entrada: 3, curto: 1 }), O("aberto", "Foi aberto ou trocou peça", { ram: 3, tela: 1, botao: 1, teclado: 1 }), O("atualizou", "Atualizou o Windows ou a BIOS", { soft: 3, ec: 2 }), O("quente", "Andava esquentando", { calor: 4, cpu: 1 })]),
    sinais: T(1, "Que sinais ele dá ao ligar?", "Olhe os LEDs, escute a ventoinha e bipes.", [O("nada", "Nada, nem LED", { fonte: 2, entrada: 2, jack: 2, alw: 1, tela: -5, ram: -3 }), O("led", "Só o LED de carga acende", { ec: 2, botao: 2, alw: 1, fonte: -3, jack: -2, tela: -3 }), O("gira", "LEDs e ventoinha, sem imagem", { ram: 4, tela: 3, cpu: 1, fonte: -5, jack: -5, entrada: -4, botao: -5, curto: -4, alw: -3 }), O("cai", "Liga e apaga em segundos", { ram: 2, curto: 1, cpu: 2, calor: 1, ec: 1 }), O("bipe", "Bipa ou pisca em sequência", { ram: 4, cpu: 1, fonte: -4 })]),
    fontev: N(1, "Tensão do carregador, fora do notebook", "Multímetro em V⎓, no plugue. O normal é a tensão da etiqueta, em geral 18,5 a 20 V. Fonte USB-C só entrega 5 V até conversar com o aparelho.", "V", [[4, "Sem saída: fonte ruim", { fonte: 7 }], [5.6, "Normal em USB-C sem carga. Teste com medidor USB-C ou outra fonte"], [17.5, "Abaixo do comum. Compare com a etiqueta", { fonte: 3 }], [21, "Tensão boa. Ela ainda pode cair com carga", { fonte: -4 }], [INF, "Acima do comum. Compare com a etiqueta"]]),
    fonte2: T(1, "Com outra fonte igual", "", [O("resolve", "Resolveu", { fonte: 8, jack: -3, entrada: -4, bat: -3 }), O("mexe", "Só funciona mexendo no plugue", { jack: 7, fonte: 1 }), O("igual", "Continua igual", { fonte: -6 })]),
    reset: T(1, "Descarga de energia residual", "Tire a fonte e a bateria (se sair), segure o botão por 30 segundos e ligue só com a fonte.", [O("ligou", "Ligou", { ec: 3, bat: 3, soft: 1, curto: -5, entrada: -4, cpu: -3 }), O("igual", "Continua igual", {})]),
    externo: T(1, "Monitor externo (HDMI)", "Pode precisar de Windows + P para mudar a tela.", [O("imagem", "Dá imagem fora", { tela: 7, ram: -5, cpu: -4 }), O("nada", "Também sem imagem", { tela: -3, ram: 2, cpu: 2 })]),
    luz: T(1, "Lanterna na tela", "Procure uma imagem bem fraca.", [O("fraca", "Vejo imagem fraca", { tela: 5, ram: -4 }), O("nada", "Não vejo nada")]),
    sembat: T(2, "Sem a bateria, só na fonte", "Desligue o conector da bateria na placa.", [O("ligou", "Funcionou", { bat: 7, curto: -4, entrada: -4 }), O("igual", "Continua igual", { bat: -4 })]),
    ramt: T(2, "Memória: um pente por vez", "Limpe os contatos com borracha e álcool isopropílico.", [O("resolve", "Voltou a funcionar", { ram: 8, cpu: -4, tela: -4 }), O("igual", "Continua igual", { ram: -4 }), O("fixa", "Memória soldada, não deu para testar")]),
    molhou: T(2, "Sinais de líquido", "Olhe embaixo do teclado e na placa.", [O("sim", "Tem manchas ou oxidação", { oxid: 6, teclado: 1 }), O("nao", "Tudo limpo", { oxid: -4 })]),
    botaot: T(2, "Botão pelo conector", "Acione os contatos do botão na placa, conferindo no esquema.", [O("liga", "Ligou", { botao: 8, ec: -4, alw: -4 }), O("igual", "Nada muda", { botao: -5 })]),
    linha: T(3, "Resistência da linha principal para o terra", "Sem fonte e sem bateria, multímetro em ohms, depois dos primeiros MOSFETs.", [O("curto", "Menos de 10 Ω", { curto: 7, entrada: 1, fonte: -2, ec: -3, botao: -4 }), O("baixa", "De 10 Ω a 1 kΩ", { curto: 3 }), O("alta", "Acima de 1 kΩ", { curto: -5 })]),
    bancada: N(3, "Consumo na fonte de bancada, desligado", "Use a tensão da etiqueta (em geral 19 V), limite de 1 a 2 A, sem bateria. Alguns modelos só aceitam a fonte original.", "A", [[0.003, "Não consome nada: a energia não passa da entrada", { entrada: 4, jack: 3, curto: -3, alw: 1 }], [0.06, "Consumo de repouso normal: as tensões fixas devem estar presentes", { ec: 2, botao: 2, entrada: -3, curto: -5, jack: -4, alw: -2 }], [0.3, "Consumo parado acima do repouso: possível fuga", { curto: 2, alw: 2, ec: 1 }], [INF, "Consumo alto sem ligar: curto", { curto: 6, botao: -4, ec: -2 }]]),
    fixas: T(3, "Tensões de 3,3 V e 5 V com a fonte ligada", "Meça nas bobinas do conversor, sem apertar o botão. Em alguns modelos o 5 V só aparece depois.", [O("ok", "Presentes", { ec: 4, cpu: 1, alw: -6, entrada: -5, curto: -4 }), O("falta", "Faltam, mas os 19 V chegam", { alw: 6, entrada: -3, ec: -1 }), O("sem19", "Nem os 19 V chegam", { entrada: 6, jack: 2, alw: -2, ec: -3 })]),
    temp: T(1, "Temperatura do processador", "Use HWMonitor ou similar, com uso pesado.", [O("alta", "Passa de 90 °C", { calor: 6 }), O("ok", "Fica abaixo de 85 °C", { calor: -4, soft: 1 })]),
    pend: T(1, "Com pendrive de inicialização (Linux ou Windows)", "", [O("ok", "Funciona bem", { soft: 4, disco: 4, ram: -3, cpu: -3 }), O("igual", "O defeito continua", { soft: -5, ram: 3, cpu: 2, calor: 1, disco: -3 })]),
    smart: T(1, "Saúde do disco", "CrystalDiskInfo, no Windows ou pelo pendrive.", [O("ruim", "Alerta ou setores ruins", { disco: 7 }), O("hd", "Bom, mas é HD comum", { pouca: 4, disco: -2 }), O("bom", "SSD bom", { disco: -4, pouca: -1 }), O("some", "O disco não aparece", { disco: 6, soft: -3 })]),
    uso: T(1, "Gerenciador de Tarefas parado", "Espere 5 minutos depois de ligar.", [O("mem", "Memória acima de 80%", { pouca: 5 }), O("disco", "Disco em 100%", { pouca: 3, disco: 3 }), O("cpu", "Processador alto", { soft: 5, calor: 1 }), O("ok", "Tudo baixo", { calor: 2 })]),
    tec: T(1, "Com teclado ou mouse USB", "", [O("ok", "O externo funciona bem", { teclado: 5, soft: -1 }), O("nao", "O externo também falha", { soft: 4, teclado: -5, ec: 1 })])
  },
  problemas: [
    { id: "naoliga", nome: "Não liga", re: /nao (esta )?(lig|inici)|sem ligar|morto|apagou/, causas: { fonte: 2, ram: 1, jack: 1, bat: 1, entrada: 1, curto: 0, alw: 0, ec: 0, botao: 0, cpu: 0, oxid: 0, tela: 0 }, testes: ["hist", "sinais", "fontev", "fonte2", "reset", "externo", "sembat", "ramt", "molhou", "botaot", "linha", "bancada", "fixas"], lembrar: ["Conferir se a fonte é a original, com tensão e potência certas", "Perguntar por dados importantes e pela senha do BitLocker", "Desligar a bateria antes de mexer na placa"] },
    { id: "semimagem", nome: "Liga sem imagem", re: /sem imagem|tela (preta|escura|apagada)|nao da (imagem|video)|listra|tela/, causas: { ram: 2, tela: 2, cpu: 0, ec: 0, oxid: 0 }, testes: ["hist", "sinais", "luz", "externo", "reset", "ramt", "molhou"], lembrar: ["Testar o brilho pelo teclado", "Conferir se a imagem falha ao mexer na tampa"] },
    { id: "naocarrega", nome: "Não carrega", re: /carreg|bateria|conector|jack/, causas: { fonte: 2, jack: 2, bat: 2, entrada: 0, ec: 0, soft: 0, oxid: 0 }, testes: ["fontev", "fonte2", "hist", "reset", "sembat", "molhou", "bancada"], lembrar: ["Conferir se há limite de carga (80%) ligado no aplicativo do fabricante", "Conferir se a bateria está estufada", "Gerar o relatório: powercfg /batteryreport"] },
    { id: "desliga", nome: "Esquenta, desliga ou reinicia", re: /esquent|aquec|desliga|reinici|tela azul|trav|barulh|cooler/, causas: { calor: 3, ram: 1, soft: 1, disco: 1, bat: 0, cpu: 0, fonte: 0 }, testes: ["hist", "temp", "pend", "smart", "fonte2", "sembat", "ramt"], lembrar: ["Conferir se a ventoinha gira e se a saída de ar está livre", "Anotar o código da tela azul, se houver"] },
    { id: "lento", nome: "Lento", re: /lent|demora|virus|format/, causas: { pouca: 3, soft: 2, disco: 1, calor: 1 }, testes: ["uso", "smart", "temp", "pend"], lembrar: ["Conferir quanta memória e qual disco ele tem", "Ver os programas que iniciam com o Windows", "Fazer cópia dos dados antes de formatar"] },
    { id: "teclado", nome: "Teclado ou touchpad", re: /tecla|touchpad|mouse/, causas: { teclado: 3, soft: 1, oxid: 0, ec: 0, bat: 0 }, testes: ["tec", "hist", "molhou", "reset"], lembrar: ["Conferir se o touchpad não foi desligado por atalho", "Conferir se a bateria estufou e empurra o touchpad"] }
  ]
};

/* ================= PC ================= */
const pc = {
  causas: {
    tomada: ["Tomada, cabo de força ou chave da fonte", "Teste outra tomada, outro cabo e a chave I/O atrás da fonte. Confira também 110/220 V."],
    fonte: ["Fonte (PSU)", "Teste com outra fonte. Não abra a fonte: os capacitores dela guardam carga perigosa."],
    painel: ["Botão do gabinete ou fios do painel", "Encoste os dois pinos PWR_SW da placa-mãe com uma chave de fenda."],
    ram: ["Memória RAM", "Limpe os contatos e teste um pente por vez, no encaixe indicado pelo manual."],
    gpu: ["Placa de vídeo", "Teste sem ela, com o vídeo da placa-mãe (se o processador tiver), ou com outra placa."],
    mae: ["Placa-mãe", "Monte fora do gabinete só com processador, um pente e fonte. Se continuar, teste outra placa."],
    cpu: ["Processador ou pinos do soquete", "Olhe os pinos com lupa e confira se a BIOS aceita esse processador."],
    cmos: ["Configuração da BIOS ou pilha CMOS", "Com a força desligada, limpe a CMOS e troque a pilha CR2032."],
    curto: ["Curto por peça, USB ou parafuso solto", "Desligue tudo que não é essencial e volte uma peça de cada vez."],
    calor: ["Superaquecimento", "Confira o encaixe do cooler, a pasta térmica e se as ventoinhas giram."],
    disco: ["SSD ou HD com defeito", "Veja a saúde do disco (CrystalDiskInfo) e copie os dados antes."],
    soft: ["Windows, driver ou vírus", "Teste por um pendrive de inicialização."],
    monitor: ["Monitor, cabo ou entrada errada", "Teste outro cabo e outro monitor. O cabo deve ir na placa de vídeo, não na placa-mãe."],
    pouca: ["Pouca memória ou HD antigo", "SSD e mais memória costumam resolver."]
  },
  testes: {
    hist: M(1, "O que aconteceu antes?", "Pode marcar mais de um.", [O("raio", "Queda de energia ou raio", { fonte: 4, mae: 1 }), O("montou", "Foi montado, limpo ou trocou peça", { ram: 2, painel: 2, cpu: 1, curto: 2, cmos: 1 }), O("transporte", "Foi transportado", { ram: 3, gpu: 2 }), O("bios", "Mexeu na BIOS ou overclock", { cmos: 5 }), O("cheiro", "Cheiro de queimado ou estalo", { fonte: 4, mae: 2, gpu: 1 }), O("atualizou", "Atualizou driver ou Windows", { soft: 4 })]),
    sinais: T(1, "O que acontece ao ligar?", "", [O("nada", "Nada", { fonte: 3, tomada: 3, painel: 2, mae: 1, monitor: -5, ram: -4, gpu: -3 }), O("pulsa", "Mexe a ventoinha e para", { curto: 4, fonte: 3, mae: 1, cpu: 1, tomada: -4, painel: -4 }), O("gira", "Tudo gira, sem imagem", { ram: 4, gpu: 3, monitor: 2, cmos: 1, cpu: 1, tomada: -5, painel: -5 }), O("reinicia", "Fica ligando e desligando", { ram: 3, cmos: 2, fonte: 1, cpu: 1, tomada: -5 })]),
    tomt: T(1, "Tomada, cabo e chave da fonte", "", [O("resolve", "Era isso", { tomada: 9 }), O("ok", "Tudo certo", { tomada: -5 })]),
    led: T(1, "LEDs de diagnóstico da placa-mãe ou bipes", "Placas novas têm luzes CPU, DRAM, VGA e BOOT.", [O("dram", "DRAM / bipes longos", { ram: 6 }), O("vga", "VGA", { gpu: 6, monitor: 1 }), O("cpu", "CPU", { cpu: 4, mae: 2, cmos: 1 }), O("boot", "BOOT", { disco: 5, soft: 3 }), O("sem", "Nenhum, ou a placa não tem")]),
    mont: T(1, "Outro monitor e outro cabo", "Confira a entrada escolhida no monitor.", [O("resolve", "Resolveu", { monitor: 8 }), O("igual", "Continua igual", { monitor: -5 })]),
    pwr: T(2, "Ligando pelos pinos PWR_SW", "Encoste os dois pinos por um segundo.", [O("liga", "Ligou", { painel: 8, fonte: -4, mae: -3 }), O("nada", "Nada", { painel: -5, fonte: 1, mae: 1 })]),
    clipe: T(2, "Fonte fora do PC, com ponte no cabo de 24 pinos", "Fora da tomada, ligue o fio verde (PS_ON, pino 16) num preto. Deixe uma ventoinha ligada nela e só então ponha na tomada.", [O("gira", "Liga", { fonte: -2, mae: 2 }), O("nada", "Não liga", { fonte: 7 })]),
    v12: N(2, "Tensão da linha de 12 V", "Fio amarelo com preto, V⎓, com a fonte ligada. O aceito é de 11,4 a 12,6 V.", "V", [[11.39, "Abaixo do aceito", { fonte: 6 }], [12.6, "Dentro do aceito. Ainda pode cair com carga", { fonte: -3 }], [INF, "Acima do aceito: não use essa fonte", { fonte: 6 }]]),
    ramt: T(2, "Memória: um pente por vez", "Limpe os contatos e aperte até travar.", [O("resolve", "Voltou", { ram: 8 }), O("igual", "Continua igual", { ram: -4 })]),
    gput: T(2, "Sem a placa de vídeo, ou com outra", "Processadores sem vídeo integrado não dão imagem pela placa-mãe.", [O("resolve", "Deu imagem", { gpu: 8, mae: -3 }), O("igual", "Continua igual", { gpu: -4, mae: 1 })]),
    cmost: T(2, "Limpar a CMOS", "Desligue da tomada e tire a pilha por 5 minutos, ou use o jumper.", [O("resolve", "Voltou", { cmos: 8 }), O("igual", "Continua igual", { cmos: -4 })]),
    minimo: T(2, "Só o essencial, fora do gabinete", "Placa-mãe, processador com cooler, um pente e fonte, sobre papelão.", [O("ok", "Funciona", { curto: 7, mae: -4, cpu: -4 }), O("igual", "Continua igual", { curto: -4, mae: 4, cpu: 2 })]),
    temp: T(1, "Temperatura com uso pesado", "HWMonitor ou similar. Veja processador e placa de vídeo.", [O("alta", "Passa de 90 °C", { calor: 6 }), O("ok", "Normal", { calor: -4 })]),
    quando: T(1, "Quando falha?", "", [O("jogo", "Em jogos ou uso pesado", { calor: 2, fonte: 3, gpu: 3 }), O("sempre", "A qualquer hora", { ram: 3, soft: 2, disco: 1 }), O("inicio", "Ao carregar o Windows", { soft: 3, disco: 3 })]),
    pend: T(1, "Com pendrive de inicialização", "", [O("ok", "Funciona bem", { soft: 4, disco: 4, ram: -2 }), O("igual", "O defeito continua", { soft: -5, disco: -3, ram: 3, mae: 1, gpu: 1 })]),
    mem: T(1, "Teste de memória (MemTest86)", "Pelo menos uma passada completa.", [O("erro", "Deu erro", { ram: 8 }), O("ok", "Sem erros", { ram: -4 })]),
    smart: T(1, "Saúde do disco", "CrystalDiskInfo.", [O("ruim", "Alerta ou setores ruins", { disco: 7 }), O("hd", "Bom, mas é HD comum", { pouca: 4, disco: -2 }), O("bom", "SSD bom", { disco: -4 })]),
    uso: T(1, "Gerenciador de Tarefas parado", "", [O("mem", "Memória acima de 80%", { pouca: 5 }), O("disco", "Disco em 100%", { pouca: 3, disco: 3 }), O("cpu", "Processador alto", { soft: 5 }), O("ok", "Tudo baixo", { calor: 2 })])
  },
  problemas: [
    { id: "naoliga", nome: "Não liga", re: /nao (esta )?(lig|inici)|sem ligar|morto/, causas: { fonte: 2, tomada: 1, painel: 1, curto: 1, mae: 1, cpu: 0, ram: 0 }, testes: ["hist", "sinais", "tomt", "pwr", "clipe", "v12", "ramt", "minimo"], lembrar: ["Conferir a chave 110/220 V da fonte", "Conferir os cabos de 24 pinos e de 8 pinos do processador", "Desligar da tomada antes de mexer"] },
    { id: "semimagem", nome: "Liga sem imagem", re: /sem imagem|nao da (imagem|video)|tela preta|bip/, causas: { ram: 3, gpu: 1, monitor: 1, cmos: 1, cpu: 0, mae: 0 }, testes: ["hist", "sinais", "led", "mont", "ramt", "gput", "cmost", "minimo"], lembrar: ["Cabo do monitor na placa de vídeo", "Conferir os cabos de energia da placa de vídeo"] },
    { id: "desliga", nome: "Desliga, reinicia, trava ou tela azul", re: /desliga|reinici|tela azul|trav|esquent|aquec/, causas: { calor: 1, ram: 2, fonte: 1, soft: 1, gpu: 1, disco: 0, mae: 0 }, testes: ["quando", "hist", "temp", "pend", "mem", "smart", "v12", "ramt", "gput"], lembrar: ["Anotar o código da tela azul", "Somar o consumo das peças e comparar com a fonte"] },
    { id: "lento", nome: "Lento", re: /lent|demora|virus|format/, causas: { pouca: 3, soft: 2, disco: 1, calor: 1 }, testes: ["uso", "smart", "temp", "pend"], lembrar: ["Ver os programas que iniciam com o Windows", "Fazer cópia dos dados antes de formatar"] }
  ]
};

/* ================= console ================= */
const con = {
  causas: {
    cabo: ["Cabo de força ou tomada", "Teste outro cabo e outra tomada."], fonte: ["Fonte do console", "Meça a saída ou teste outra fonte do mesmo modelo. Cuidado: a parte ligada à tomada guarda carga."],
    hdmi: ["Porta HDMI ou cabo", "Teste outro cabo e outra TV. Olhe os pinos da porta no microscópio."], cihdmi: ["Circuito de vídeo HDMI na placa", "Porta boa e sem imagem: meça em diodo as linhas do HDMI e compare com uma placa boa."],
    calor: ["Sujeira, ventoinha ou pasta térmica", "Limpe e troque a pasta. No PS5 há metal líquido: exige cuidado para não vazar."], curto: ["Curto na placa", "Meça as linhas principais para o terra sem energia e procure o que esquenta."],
    disco: ["HD ou SSD", "Teste em modo de segurança ou com outro disco."], leitor: ["Leitor de disco (lente ou mecanismo)", "Limpe a lente. Em vários modelos o leitor é casado com a placa: confira antes de trocar."],
    soft: ["Sistema corrompido", "Entre no modo de segurança e tente reconstruir ou reinstalar. Pode apagar os dados."], analog: ["Analógico gasto (drift)", "Recalibre e limpe. Se continuar, troque o módulo."], bat: ["Bateria ou porta de carga", "Teste outro cabo e meça a bateria."], cpu: ["Processador gráfico (solda ou defeito)", "Reparo de alto risco. Descarte antes fonte, HDMI e curto."]
  },
  testes: {
    hist: M(1, "O que aconteceu antes?", "Pode marcar mais de um.", [O("raio", "Queda de energia ou raio", { fonte: 4, cihdmi: 1, curto: 1 }), O("queda", "Caiu ou puxaram o cabo", { hdmi: 4, disco: 1, leitor: 1 }), O("quente", "Esquentava ou fazia barulho", { calor: 4, cpu: 1 }), O("agua", "Molhou", { curto: 3 }), O("atualizou", "Atualizou o sistema", { soft: 4 })]),
    sinais: T(1, "O que acontece ao ligar?", "", [O("nada", "Nada", { fonte: 3, cabo: 2, curto: 1, hdmi: -5, calor: -4 }), O("apaga", "Acende e apaga em seguida", { curto: 4, fonte: 3, cpu: 1, cabo: -4 }), O("luz", "Fica ligado, sem imagem", { hdmi: 5, cihdmi: 2, cpu: 1, fonte: -4, cabo: -5 }), O("tempo", "Funciona e desliga depois de um tempo", { calor: 6, fonte: 1, cabo: -4 })]),
    cabot: T(1, "Outro cabo de força e outra tomada", "", [O("resolve", "Resolveu", { cabo: 8 }), O("igual", "Continua igual", { cabo: -5 })]),
    tv: T(1, "Outro cabo HDMI e outra TV", "", [O("resolve", "Resolveu", { hdmi: 7, cihdmi: -5, cpu: -4 }), O("mexe", "Falha ao mexer no cabo", { hdmi: 7 }), O("igual", "Continua igual", { cihdmi: 1 })]),
    porta: T(1, "Porta HDMI no microscópio", "", [O("ruim", "Pinos tortos ou solda solta", { hdmi: 7 }), O("ok", "Perfeita", { hdmi: -3, cihdmi: 3 })]),
    seg: T(1, "Modo de segurança", "PS4/PS5: segure o botão até o segundo bipe.", [O("entra", "Entra", { soft: 4, disco: 3, fonte: -4, curto: -4, cpu: -3 }), O("nao", "Não entra", { soft: -1 })]),
    fontev: T(2, "Saída da fonte", "Cuidado com a parte de alta tensão. Meça só os pinos de saída, em V⎓, comparando com a etiqueta.", [O("ok", "Tensão certa", { fonte: -5, curto: 3 }), O("nao", "Sem tensão ou baixa", { fonte: 6 }), O("cai", "Certa fora da placa e cai ligada nela", { curto: 5, fonte: 1 })]),
    limpo: T(2, "Ventoinha e pó", "", [O("sujo", "Muito pó ou ventoinha parada", { calor: 5 }), O("ok", "Limpo e girando", { calor: -2 })]),
    leit: T(1, "Como falha com o disco?", "Teste com mais de um jogo.", [O("puxa", "Não puxa ou não ejeta", { leitor: 6 }), O("le", "Puxa, mas não lê", { leitor: 5, soft: 1 }), O("um", "Só um jogo falha: é o disco do jogo", { leitor: -4 })]),
    contr: T(1, "Qual é a falha do controle?", "", [O("drift", "Anda sozinho", { analog: 7, bat: -3 }), O("carga", "Não carrega ou desliga", { bat: 6, analog: -4 }), O("par", "Não conecta", { soft: 3, bat: 2 })])
  },
  problemas: [
    { id: "naoliga", nome: "Não liga", re: /nao (esta )?(lig|inici)|sem ligar|morto/, causas: { fonte: 2, cabo: 1, curto: 1, cpu: 0, hdmi: 0 }, testes: ["hist", "sinais", "cabot", "seg", "fontev"], lembrar: ["Conferir a tensão da tomada", "Deixar fora da tomada antes de abrir"] },
    { id: "semimagem", nome: "Liga sem imagem", re: /imagem|hdmi|video|tela/, causas: { hdmi: 3, cihdmi: 1, soft: 0, cpu: 0 }, testes: ["sinais", "hist", "tv", "porta", "seg"], lembrar: ["Testar em outra entrada da TV", "Redefinir a resolução pelo modo de segurança"] },
    { id: "esquenta", nome: "Esquenta, faz barulho ou desliga", re: /esquent|aquec|barulh|desliga/, causas: { calor: 4, fonte: 1, cpu: 0, disco: 0 }, testes: ["sinais", "hist", "limpo", "fontev"], lembrar: ["Conferir se o console fica em lugar fechado"] },
    { id: "disco", nome: "Não lê o disco ou trava", re: /disco|le jogo|leitor|trav|jogo/, causas: { leitor: 2, disco: 1, soft: 1 }, testes: ["leit", "seg", "hist"], lembrar: ["Limpar o disco do jogo", "Separar o que é jogo digital e o que é disco"] },
    { id: "controle", nome: "Controle", re: /controle|analogic|drift|joystick/, causas: { analog: 2, bat: 1, soft: 0 }, testes: ["contr"], lembrar: ["Atualizar e redefinir o controle", "Testar em outro console"] }
  ]
};

/* ================= smartwatch ================= */
const rel = {
  causas: { base: ["Carregador ou contatos sujos", "Limpe os contatos e teste outra base."], bat: ["Bateria", "Meça a tensão da bateria e teste outra."], tela: ["Tela", "Se vibra ou toca sem imagem, teste outra tela."], soft: ["Sistema travado", "Reinicie forçado e refaça o pareamento."], placa: ["Placa ou curto", "Meça o consumo na fonte de bancada e procure fuga."], oxid: ["Umidade", "Abra, desligue a bateria e limpe com álcool isopropílico."] },
  testes: {
    hist: M(1, "O que aconteceu antes?", "Pode marcar mais de um.", [O("agua", "Molhou", { oxid: 4, placa: 1 }), O("queda", "Bateu ou caiu", { tela: 4 }), O("parado", "Ficou guardado", { bat: 4 })]),
    sinais: T(1, "Dá sinal de vida?", "Deixe na base por 30 minutos.", [O("vibra", "Vibra ou toca sem imagem", { tela: 6, bat: -3, base: -3 }), O("logo", "Trava na marca", { soft: 5 }), O("nada", "Nada", { bat: 2, base: 2 })]),
    baset: T(1, "Com outra base e contatos limpos", "", [O("resolve", "Resolveu", { base: 8 }), O("igual", "Continua igual", { base: -4, bat: 1 })]),
    forcado: T(1, "Reinicialização forçada", "", [O("ligou", "Voltou", { soft: 7 }), O("nada", "Nada", { soft: -2 })]),
    molhou: T(2, "Umidade por dentro", "", [O("sim", "Tem sinais", { oxid: 6 }), O("nao", "Limpo", { oxid: -4 })]),
    batv: N(2, "Tensão da bateria", "Em V⎓, com ela desligada da placa.", "V", [[2.8, "Zerada", { bat: 5 }], [3.4, "Baixa demais", { bat: 3 }], [4.7, "Tensão boa", { bat: -3, placa: 1 }], [INF, "Confira a medida"]]),
    antes: N(3, "Consumo desligado, na fonte", "Fonte em 3,9 V com limite de 0,3 A.", "A", [[0.003, "Sem fuga", { placa: -2 }], [INF, "Tem fuga na placa", { placa: 6, oxid: 1 }]])
  },
  problemas: [{ id: "naoliga", nome: "Não liga ou não carrega", re: /lig|carreg|bateria/, causas: { bat: 2, base: 2, soft: 1, tela: 1, placa: 0, oxid: 0 }, testes: ["hist", "sinais", "baset", "forcado", "molhou", "batv", "antes"], lembrar: ["Confirmar o modelo da base de carga", "Avisar que a vedação contra água pode se perder ao abrir"] },
    { id: "tela", nome: "Tela ou toque", re: /tela|touch|toque|imagem/, causas: { tela: 3, soft: 1, oxid: 0 }, testes: ["hist", "sinais", "forcado", "molhou"], lembrar: ["Tirar a película antes de testar"] }]
};

/* ================= outros aparelhos ================= */
const out = {
  causas: { cabo: ["Cabo, tomada ou fonte externa", "Meça a saída e teste com outra."], fusivel: ["Fusível ou proteção de entrada", "Meça a continuidade fora da tomada. Fusível queimado quase sempre tem causa: procure o curto antes de trocar."], fonte: ["Fonte interna", "Meça as tensões de saída. A parte ligada à rede guarda carga mesmo desligada."], curto: ["Curto na placa", "Meça as linhas para o terra sem energia e procure o que esquenta."], botao: ["Botão, chave ou conector", "Teste a continuidade."], oxid: ["Umidade ou oxidação", "Limpe com álcool isopropílico e refaça os testes."], soft: ["Configuração ou sistema", "Volte ao padrão de fábrica, avisando o cliente."] },
  testes: {
    hist: M(1, "O que aconteceu antes?", "Pode marcar mais de um.", [O("raio", "Queda de energia ou raio", { fusivel: 4, fonte: 3 }), O("agua", "Molhou", { oxid: 5, curto: 1 }), O("queda", "Caiu", { botao: 2, cabo: 1 }), O("config", "Mexeram na configuração", { soft: 5 })]),
    sinais: T(1, "Dá sinal de vida?", "", [O("nada", "Nada", { cabo: 2, fusivel: 2, fonte: 2, soft: -4 }), O("liga", "Liga, mas não funciona direito", { soft: 3, botao: 1, cabo: -4, fusivel: -5 }), O("apaga", "Liga e apaga", { curto: 3, fonte: 3, fusivel: -4 })]),
    cabot: T(1, "Com outro cabo ou fonte externa", "Mesma tensão, mesma polaridade e corrente igual ou maior.", [O("resolve", "Resolveu", { cabo: 8 }), O("igual", "Continua igual", { cabo: -5 })]),
    fus: T(2, "Fusível", "Fora da tomada, em continuidade.", [O("aberto", "Queimado", { fusivel: 4, curto: 3, fonte: 2 }), O("bom", "Bom", { fusivel: -6 })]),
    molhou: T(2, "Umidade por dentro", "", [O("sim", "Tem sinais", { oxid: 6 }), O("nao", "Limpo", { oxid: -4 })]),
    saida: T(3, "Tensões de saída da fonte interna", "Compare com o que está escrito na placa.", [O("ok", "Certas", { fonte: -5, soft: 1 }), O("falta", "Faltam", { fonte: 5 }), O("cai", "Caem ao ligar a placa", { curto: 5 })])
  },
  problemas: [{ id: "naoliga", nome: "Não liga", re: /lig|morto/, causas: { cabo: 2, fusivel: 1, fonte: 1, curto: 0, botao: 0, oxid: 0 }, testes: ["hist", "sinais", "cabot", "fus", "molhou", "saida"], lembrar: ["Conferir a tensão da tomada (110/220 V)", "Deixar fora da tomada antes de abrir"] },
    { id: "falha", nome: "Funciona com falha", re: /./, causas: { soft: 1, botao: 1, cabo: 1, oxid: 0, fonte: 0, curto: 0 }, testes: ["hist", "sinais", "cabot", "molhou", "saida"], lembrar: ["Pedir ao cliente para mostrar a falha, ou um vídeo dela"] }]
};

const FAMILIAS = { "Celular": cel, "Tablet": cel, "Notebook": note, "PC / Desktop": pc, "Console": con, "Smartwatch": rel };
export const familia = tipo => FAMILIAS[tipo] || out;
const sem = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const problema = (tipo, id) => familia(tipo).problemas.find(p => p.id === id);
// palpite do problema pelo defeito escrito na OS; "" quando não dá para saber
export const sugerir = (tipo, defeito) => { const t = sem(defeito); return t ? familia(tipo).problemas.find(p => p.re.test(t))?.id || "" : ""; };

/* "0,05", "0.05" e "50" (mA) viram ampères; em volts, 3700 (mV) vira 3,7 */
export function lerMedida(v, un) {
  const n = Math.abs(parseFloat(String(v ?? "").replace(",", ".")));
  if (!isFinite(n)) return null;
  return un === "A" ? (n >= 10 ? n / 1000 : n) : n >= 400 ? n / 1000 : n;
}
// o que a resposta quer dizer: [{ t, p }]; vazio = não respondido
export function leitura(teste, resp) {
  if (resp === undefined || resp === null || resp === "") return [];
  if (teste.faixas) { const n = lerMedida(resp, teste.un); return n === null ? [] : [teste.faixas.find(f => n <= f.ate)]; }
  const l = Array.isArray(resp) ? resp : [resp];
  return teste.ops.filter(o => l.includes(o.id));
}
export const NIVEIS = [[7, "Muito provável", "st-pronto"], [4, "Provável", "st-reparo"], [0, "Possível", "st-recebido"], [-INF, "Pouco provável", "st-entregue"]];
/* pistas: o que veio do panic-full (panic.js), no formato [{ t, p }].
   Devolve as causas em ordem, com os motivos, e o teste que mais ajuda a decidir em seguida */
export function avaliar(tipo, probId, resp = {}, pistas = []) {
  const f = familia(tipo), pr = problema(tipo, probId);
  if (!pr) return { causas: [], proximo: null, feitos: 0 };
  const causas = Object.entries(pr.causas).map(([id, base]) => ({ id, nome: f.causas[id][0], confirmar: f.causas[id][1], pontos: base, favor: [], contra: [] }));
  const abertos = []; let feitos = 0;
  pr.testes.forEach((tid, ordem) => {
    const t = f.testes[tid]; if (t.se && !t.se(resp)) return;
    const ls = leitura(t, resp[tid]);
    if (!ls.length) { abertos.push({ tid, t, ordem }); return; }
    feitos++;
    for (const l of ls) for (const c of causas) {
      const p = l.p[c.id]; if (!p) continue;
      c.pontos += p; (p > 0 ? c.favor : c.contra).push(`${t.nome.replace(/\?$/, "")}: ${l.t}`);
    }
  });
  for (const l of pistas) for (const c of causas) if (l.p[c.id]) { c.pontos += l.p[c.id]; c.favor.push(`Panic full: ${l.t}`); }
  causas.sort((a, b) => b.pontos - a.pontos);
  for (const c of causas) [, c.nivel, c.cls] = NIVEIS.find(([min]) => c.pontos >= min);
  // o melhor teste é o que mais separa as primeiras causas; os mais simples (por fora) têm preferência
  const topo = causas.slice(0, 5).filter(c => c.pontos >= 0);
  let proximo = null, melhor = 0;
  for (const { tid, t, ordem } of abertos) {
    const ps = (t.faixas || t.ops).map(o => o.p);
    const separa = topo.reduce((s, c) => { const v = ps.map(p => p[c.id] || 0); return s + Math.max(...v, 0) - Math.min(...v, 0); }, 0);
    const nota = separa / (1 + (t.g - 1)) / (1 + 0.12 * ordem);
    if (nota > melhor) { melhor = nota; proximo = tid; }
  }
  return { causas, proximo, feitos };
}
