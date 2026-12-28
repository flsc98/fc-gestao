/* FC TECH Gestão — leitura do panic-full do iPhone. Só interpreta o texto colado: nada é enviado para fora.
   Fontes (dez/2026): wikis "iPhone Kernel Panics" e "iPhone SMC Panic" do iFixit, iPad Rehab, nopowerfix.com e checkpanicfull.com.
   Os códigos do SMC mudam de modelo para modelo. Onde as fontes discordam ou só uma cita, fica `duv` e a tela avisa. */
const MODELOS = {
  "iPhone9,1": "7", "iPhone9,3": "7", "iPhone9,2": "7 Plus", "iPhone9,4": "7 Plus", "iPhone10,1": "8", "iPhone10,4": "8", "iPhone10,2": "8 Plus", "iPhone10,5": "8 Plus", "iPhone10,3": "X", "iPhone10,6": "X",
  "iPhone11,2": "XS", "iPhone11,4": "XS Max", "iPhone11,6": "XS Max", "iPhone11,8": "XR", "iPhone12,1": "11", "iPhone12,3": "11 Pro", "iPhone12,5": "11 Pro Max", "iPhone12,8": "SE (2ª geração)",
  "iPhone13,1": "12 mini", "iPhone13,2": "12", "iPhone13,3": "12 Pro", "iPhone13,4": "12 Pro Max", "iPhone14,4": "13 mini", "iPhone14,5": "13", "iPhone14,2": "13 Pro", "iPhone14,3": "13 Pro Max", "iPhone14,6": "SE (3ª geração)",
  "iPhone14,7": "14", "iPhone14,8": "14 Plus", "iPhone15,2": "14 Pro", "iPhone15,3": "14 Pro Max", "iPhone15,4": "15", "iPhone15,5": "15 Plus", "iPhone16,1": "15 Pro", "iPhone16,2": "15 Pro Max",
  "iPhone17,1": "16 Pro", "iPhone17,2": "16 Pro Max", "iPhone17,3": "16", "iPhone17,4": "16 Plus", "iPhone17,5": "16e", "iPhone18,1": "17 Pro", "iPhone18,2": "17 Pro Max", "iPhone18,3": "17", "iPhone18,4": "Air"
};
// peça → [nome, o que fazer, causas do guia que ganham pontos]
const PECAS = {
  carga: ["Flex do conector de carga", "Teste com outro flex de carga. Flex paralelo pode vir sem o sensor, e aí o iPhone continua reiniciando mesmo com a peça nova.", ["carga"]],
  frontal: ["Flex dos sensores frontais (proximidade)", "Desligue o flex frontal e veja se o tempo entre os reinícios muda. Procure umidade ou rasgo. Em muitos modelos o Face ID depende da peça original.", ["perif"]],
  bateria: ["Bateria ou a comunicação com ela", "Confira o conector e teste com outra bateria de boa qualidade.", ["bat"]],
  power: ["Flex do botão power (com flash e microfone traseiro)", "Confira o encaixe do flex e teste com outro.", ["botao", "perif"]],
  semfio: ["Bobina de carga sem fio (traseira)", "Confira se o flex da bobina rasgou, o que é comum depois de trocar o vidro traseiro.", ["perif"]],
  placa: ["Placa (união das duas placas)", "O sensor fica na placa de baixo. Verifique a união das placas, principalmente depois de queda.", ["cpu"]],
  nand: ["Memória interna (NAND) ou a ligação dela", "Tente salvar os dados antes de tudo. Se continuar depois de restaurar, é reparo de placa.", ["cpu"]],
  soc: ["Alimentação do processador", "Costuma ser reparo de placa. Procure curto nas linhas ligadas ao CI de energia. Wi-Fi e áudio também podem causar.", ["pmic", "sec"]],
  sep: ["Chip de segurança (SEP)", "Reparo de placa, com risco alto para os dados.", ["cpu"]],
  aop: ["Sensores ligados ao processador auxiliar (AOP)", "Desligue os flex um por um, começando pelo de carga e pelo frontal.", ["perif", "carga"]],
  i2c: ["Comunicação com uma peça ou CI (i2c)", "Veja no texto o número do canal i2c e procure no esquema quem usa essa linha. Antes, desligue os flex um por um.", ["perif"]],
  wifi: ["Circuito de Wi-Fi e Bluetooth", "Teste com o Wi-Fi desligado. Se parar de reiniciar, é reparo de placa.", ["radio"]],
  modem: ["Circuito de rede celular (banda base)", "Teste em modo avião. Se parar de reiniciar, é reparo de placa.", ["radio"]],
  usb: ["Circuito de carga (porta e CI de USB)", "Teste outro cabo e outro flex de carga antes de mexer na placa.", ["carga", "cicarga"]],
  soft: ["Sistema (software)", "Atualize ou restaure pelo computador, com cópia dos dados. Se voltar depois disso, investigue a placa.", ["soft"]],
  sensor: ["Algum sensor de temperatura não respondeu", "O texto não diz qual. Teste nesta ordem: flex de carga, bateria e flex do botão power.", ["carga", "bat", "botao"]]
};
const smc13 = { 0x800: "carga", 0x1000: "frontal", 0x4000: "bateria" }, smc14 = { 0x100000: "carga", 0x200000: "frontal", 0x400000: "semfio", 0x500000: "bateria" };
const smc14p = { 0x40000: "carga", 0x80000: "frontal", 0x100000: "power", 0x20000: "placa", 0x41: "bateria" }, smc15 = { 0x80000: "carga", 0x100000: "frontal", 0x200000: "semfio", 0xa1: "bateria" };
const smc15p = { 0x300000: "carga", 0x100000: "carga?", 0x200000: "frontal?", 0x400000: "semfio", 0xa1: "bateria" }, smc16 = { 0x80000: "carga", 0x180000: "carga", 0x200000: "semfio?", 0x380000: "placa?", 0xa9: "bateria" };
const smc16p = { 0x300000: "carga", 0x100000: "carga?", 0x200000: "carga?", 0x400000: "semfio?", 0xa9: "bateria?" }, smc17p = { 0x600000: "carga?", 0x200000: "carga?", 0x800000: "semfio?", 0xa1: "bateria?" };
const SMC = { "13": smc13, "13 Pro": smc13, "13 Pro Max": smc13, "13 mini": { ...smc13, 0x400: "placa" }, "14": smc14, "14 Plus": smc14, "14 Pro": smc14p, "14 Pro Max": smc14p, "15": smc15, "15 Plus": smc15, "15 Pro": smc15p, "15 Pro Max": smc15p, "16": smc16, "16 Plus": smc16, "16 Pro": smc16p, "16 Pro Max": smc16p, "17 Pro": smc17p, "17 Pro Max": smc17p };
// só na primeira linha do panic: o resto do texto lista módulos que aparecem em qualquer iPhone
const PALAVRAS = [
  [/ANS2|\bnvme\b|\bnand\b/i, "nand"], [/AppleSocHot|SOC ?HOT/i, "soc"], [/\bSEP\b|sks request/i, "sep"], [/AOP.*(PressureController|K2|bosch)|(PressureController|bosch).*AOP/i, "carga"], [/AOP NMI POWER/i, "power?"], [/\bAOP\b/i, "aop?"],
  [/AppleBCMWLAN|\bwlan/i, "wifi"], [/baseband/i, "modem"], [/tristar|hydra|Apple ?PPM/i, "usb?"], [/\bi2c/i, "i2c"], [/undefined kernel instruction|kernel data abort|kernel instruction fetch/i, "soft?"]
];
const hex = n => "0x" + n.toString(16);
// "iPhone 13 Pro", "13 pro max"… → chave de SMC
export function modeloDoTexto(s) {
  const m = String(s || "").toLowerCase().match(/\b(1[1-7])\s*(pro\s*max|pro|plus|mini)?\b/);
  return m ? (m[1] + (m[2] ? " " + m[2].replace(/\s+/g, " ").replace("pro", "Pro").replace("max", "Max").replace("plus", "Plus") : "")) : "";
}
/* texto colado + modelo escrito na OS → { valido, modelo, modeloDaOS, ios, achados: [{cod, peca, nome, fazer, duv}], estranhos: [códigos sem tradução], linha } */
export function lerPanic(texto, modeloOS = "") {
  const bruto = String(texto || "").replace(/\\+n/g, "\n").replace(/\\+t/g, " ").replace(/\\+"/g, '"').replace(/\\+\//g, "/");
  const r = { valido: /panic|missing sensor|sensor array/i.test(bruto), modelo: "", modeloDaOS: false, ios: "", achados: [], estranhos: [], linha: "" };
  if (!r.valido) return r;
  const prod = bruto.match(/\b(iPhone|iPad)\d+,\d+/)?.[0] || "";
  let mod = MODELOS[prod] || "";
  if (!prod) { mod = modeloDoTexto(modeloOS); r.modeloDaOS = !!mod; }
  r.modelo = mod ? "iPhone " + mod : prod;
  r.ios = bruto.match(/iPhone OS ([\d.]+)/)?.[1] || "";
  const ini = bruto.search(/panic ?\(cpu/i), corpo = ini >= 0 ? bruto.slice(ini) : bruto;
  r.linha = corpo.split("\n")[0].slice(0, 400).trim();
  const achar = (cod, p) => {
    const duv = p.endsWith("?"), peca = duv ? p.slice(0, -1) : p;
    if (!r.achados.some(a => a.peca === peca && a.cod === cod)) r.achados.push({ cod, peca, nome: PECAS[peca][0], fazer: PECAS[peca][1], duv });
  };
  const estranho = c => { if (!r.estranhos.includes(c)) r.estranhos.push(c); };

  // 1. sensores com nome (até o iPhone 12)
  for (const m of corpo.matchAll(/missing sensor\(?s?\)?\s*:?\s*([^\n"}]*)/gi)) for (const s of m[1].split(/[\s,;]+/).filter(x => /^[a-z][a-z0-9_]{2,11}$/i.test(x))) {
    const n = s.toLowerCase();
    if (n === "prs0" || n === "mic1") achar(s, "carga");
    else if (n === "mic2") achar(s, "power");
    else if (/^t[gb]0[bv]$/.test(n)) { achar(s, "bateria"); if (n === "tg0v" && mod.startsWith("11 Pro")) achar(s, "carga?"); }
    else if (n === "eiger") achar(s, "carga?");
    else estranho(s);
  }
  if (/missing gas gauge|gas gauge temperature/i.test(corpo)) achar("gas gauge", "bateria");

  // 2. códigos do SMC (iPhone 13 em diante): "S.sensor array 0 - 4 is 0x0, 0x80000, 0x0…", em decimal nos mais novos
  const tab = SMC[mod];
  for (const m of corpo.matchAll(/\bS\.?\s*sensor array[^\n]*?\bis\s*:?\s*((?:0x[0-9a-f]+|\d+)(?:\s*,\s*(?:0x[0-9a-f]+|\d+))*)/gi)) for (const v of m[1].split(",")) {
    const n = Number(v.trim()); if (!n) continue;
    const cod = `${hex(n)} (${n})`;
    if (!tab) { estranho(cod); continue; }
    if (tab[n]) { achar(cod, tab[n]); continue; }
    // mais de uma peça: o código é a soma. 0x41, 0xa1 e 0xa9 só valem sozinhos
    let resto = n; const partes = [];
    for (const c of Object.keys(tab).map(Number).filter(c => c > 0xff).sort((a, b) => b - a)) if ((resto & c) === c) { partes.push(c); resto -= c; }
    if (!partes.length) { estranho(cod); continue; }
    partes.forEach(c => achar(`${hex(c)}, parte de ${cod}`, tab[c]));
    if (resto) estranho(`${hex(resto)}, parte de ${cod}`);
  }
  // 3. palavras na primeira linha
  if (!r.achados.length && !r.estranhos.length) {
    const serv = r.linha.match(/no (?:successful )?check-?ins? from (?:service:? )?([\w.]+)/i)?.[1];
    if (serv) achar(serv, /thermalmonitord/i.test(serv) ? "sensor?" : "soft?");
    else for (const [re, p] of PALAVRAS) { const m = r.linha.match(re); if (m) { achar(m[0].slice(0, 40), p); break; } }
  }
  return r;
}
// o que o panic soma nas causas do guia
export const pistasDoPanic = p => (p?.achados || []).filter((a, i, l) => PECAS[a.peca] && l.findIndex(x => x.peca === a.peca) === i).map(a => ({ t: `${a.nome}${a.duv ? " (código não confirmado)" : ""}`, p: Object.fromEntries(PECAS[a.peca][2].map((c, i) => [c, Math.max(1, (a.duv ? 3 : 6) - 2 * i)])) }));
