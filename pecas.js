/* FC TECH Gestão — capacidade das peças e autopreenchimento pela marca ou modelo.
   Só contas e listas: sem tela e sem banco. O que o app sugere pode sempre ser mudado na tela.
   Para acrescentar um modelo, basta uma linha em MODELOS. */
import { adivinhar, categoriaDe } from "./categorias.js?v=2.16";

const sem = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const palavras = s => sem(s).split(/[\s\-–/,.()]+/).filter(Boolean);

/* ================= capacidade ================= */
const ARMAZENA = ["64GB", "128GB", "256GB", "512GB", "1TB"];
const CAPS = {
  "SSD e HD": { rot: "Capacidade", ops: ["120GB", "128GB", "240GB", "256GB", "480GB", "500GB", "512GB", "1TB", "2TB"] },
  "Memória RAM": { rot: "Capacidade", ops: ["4GB", "8GB", "16GB", "32GB", "2x8GB", "2x16GB"] },
  "Placas de vídeo": { rot: "Memória de vídeo", ops: ["2GB", "4GB", "6GB", "8GB", "12GB", "16GB"] },
  "Fontes": { rot: "Potência", ops: ["400W", "500W", "550W", "600W", "650W", "750W", "850W"] },
  "Celulares": { rot: "Armazenamento", ops: ARMAZENA },
  "Tablets": { rot: "Armazenamento", ops: ARMAZENA },
  "Notebooks": { rot: "Armazenamento", ops: ["128GB", "240GB", "256GB", "480GB", "512GB", "1TB"] }
};
const BATERIA = { rot: "Capacidade", ops: [], un: "mAh" };
// o campo só existe onde faz sentido; em peças de celular e notebook, só para memória e bateria
export function infoCap(cat, nome) {
  if (CAPS[cat]) return CAPS[cat];
  if (cat !== "Peças de celular e notebook") return null;
  return /\b(memoria|ram)\b/.test(sem(nome)) ? CAPS["Memória RAM"] : /\bbateria\b/.test(sem(nome)) ? BATERIA : null;
}
const unidade = info => info === CAPS["Fontes"] ? "W" : info?.un || "GB";
export function arrumarCap(texto, cat, nome) { // "480" e "480 gb" viram "480GB"; em SSD e aparelho, "1" e "2" são TB
  const info = infoCap(cat, nome), t = String(texto || "").trim().replace(/\s+/g, " ");
  if (!info || !t) return "";
  const n = t.match(/^(\d+\s*x\s*)?(\d+(?:[.,]\d+)?)$/i);
  if (n) return (n[1] || "").replace(/\s/g, "").toLowerCase() + n[2] + (unidade(info) === "GB" && !n[1] && !["Memória RAM", "Placas de vídeo"].some(c => info === CAPS[c]) && parseFloat(n[2].replace(",", ".")) <= 8 ? "TB" : unidade(info));
  return t.replace(/(\d)\s*x\s*(\d)/gi, "$1x$2").replace(/(\d)\s*(gb|tb|mb|mah|wh|w)\b/gi, (_, d, u) => d + (/^mah$/i.test(u) ? "mAh" : /^wh$/i.test(u) ? "Wh" : u.toUpperCase()));
}
const emGB = c => { const m = c.match(/([\d.,]+)(GB|TB|MB)/i); return m ? parseFloat(m[1].replace(",", ".")) * ({ TB: 1000, GB: 1, MB: 0.001 }[m[2].toUpperCase()]) : 0; };
export function lerCapacidade(nome, cat) { // a capacidade escrita no nome: "SSD Kingston 480 gb" → 480GB
  const info = infoCap(cat, nome); if (!info) return "";
  const n = sem(nome), un = unidade(info);
  if (un !== "GB") { const m = n.match(un === "W" ? /(?<!\d)\d{3,4}\s*w\b/ : /(?<!\d)\d{3,5}\s*mah\b/); return m ? arrumarCap(m[0], cat, nome) : ""; }
  // "6Gb/s" é velocidade, não capacidade
  const l = [...n.matchAll(/(?<![\d.,])(?:\d+\s*x\s*)?\d+(?:[.,]\d+)?\s*(?:gb|tb)\b(?!\s*\/\s*s\b)/g)].map(m => arrumarCap(m[0], cat, nome));
  if (!l.length) return "";
  // memória: a primeira escrita. Armazenamento: a maior, porque "8GB 256GB" traz também a memória
  return info === CAPS["Memória RAM"] || info === CAPS["Placas de vídeo"] ? l[0] : l.sort((a, b) => emGB(b) - emGB(a))[0];
}
// produto sem o campo preenchido: vale a que está no nome, então o cadastro antigo não precisa de ajuste
export const capacidadeDe = p => !p || p.montagem ? "" : String(p.capacidade || "").trim() || lerCapacidade(p.nome, categoriaDe(p));
export const nomeTemCap = (nome, cap) => new RegExp(`(?<![\\dx])${sem(cap).replace(/[^a-z0-9]/g, "\\$&").replace(/(\d)(?=[a-z])/g, "$1\\s*")}(?![a-z])`).test(sem(nome));
export const capFora = p => { const c = capacidadeDe(p); return c && !nomeTemCap(p.nome, c) ? c : ""; };

/* ================= modelos conhecidos =================
   [categoria, começo do nome, marca, { modelo: capacidades }]. Marca vazia = varia conforme o fabricante (placa de vídeo). */
const G = (...n) => n.map(x => x >= 1000 ? `${x / 1000}TB` : `${x}GB`);
const MODELOS = [
  ["SSD e HD", "SSD", "Kingston", { "A400": G(120, 240, 480, 960), "KC600": G(256, 512, 1000, 2000), "NV1": G(250, 500, 1000, 2000), "NV2": G(250, 500, 1000, 2000, 4000), "NV3": G(500, 1000, 2000, 4000), "KC3000": G(512, 1000, 2000, 4000), "Fury Renegade": G(500, 1000, 2000, 4000) }],
  ["SSD e HD", "SSD", "Crucial", { "BX500": G(240, 480, 500, 1000, 2000), "MX500": G(250, 500, 1000, 2000, 4000), "P3": G(500, 1000, 2000, 4000), "P3 Plus": G(500, 1000, 2000, 4000) }],
  ["SSD e HD", "SSD", "Western Digital", { "WD Green": G(120, 240, 480, 1000), "WD Blue": G(250, 500, 1000, 2000), "SN350": G(240, 480, 500, 1000, 2000), "SN570": G(250, 500, 1000, 2000), "SN580": G(250, 500, 1000, 2000), "SN770": G(250, 500, 1000, 2000), "SN850X": G(1000, 2000, 4000) }],
  ["SSD e HD", "SSD", "Samsung", { "870 EVO": G(250, 500, 1000, 2000, 4000), "970 EVO Plus": G(250, 500, 1000, 2000), "980": G(250, 500, 1000), "980 PRO": G(250, 500, 1000, 2000), "990 PRO": G(1000, 2000, 4000) }],
  ["SSD e HD", "SSD", "SanDisk", { "SSD Plus": G(120, 240, 480, 1000, 2000) }],
  ["SSD e HD", "SSD", "Adata", { "SU650": G(120, 240, 256, 480, 512, 1000) }],
  ["SSD e HD", "HD", "Seagate", { "BarraCuda": G(500, 1000, 2000, 4000, 8000), "SkyHawk": G(1000, 2000, 4000, 6000, 8000) }],
  ["SSD e HD", "HD", "Western Digital", { "WD Purple": G(1000, 2000, 4000, 6000, 8000) }],
  ["SSD e HD", "HD", "Toshiba", { "P300": G(1000, 2000, 3000, 4000) }],
  ["Memória RAM", "Memória RAM", "Kingston", { "Fury Beast": G(4, 8, 16, 32), "Fury Impact": G(8, 16, 32), "HyperX Fury": G(4, 8, 16), "ValueRAM": G(4, 8, 16, 32) }],
  ["Memória RAM", "Memória RAM", "Corsair", { "Vengeance LPX": G(4, 8, 16, 32), "Vengeance RGB": G(8, 16, 32) }],
  ["Memória RAM", "Memória RAM", "XPG", { "Gammix D10": G(8, 16), "Gammix D30": G(8, 16, 32), "Spectrix D41": G(8, 16), "Spectrix D50": G(8, 16, 32) }],
  ["Memória RAM", "Memória RAM", "Crucial", { "Ballistix": G(4, 8, 16, 32) }],
  ["Memória RAM", "Memória RAM", "Team Group", { "T-Force Vulcan Z": G(4, 8, 16, 32), "T-Force Delta": G(8, 16, 32) }],
  ["Memória RAM", "Memória RAM", "G.Skill", { "Ripjaws V": G(4, 8, 16, 32), "Trident Z": G(8, 16, 32) }],
  ["Placas de vídeo", "Placa de vídeo", "", {
    "GT 210": G(1), "GT 710": G(1, 2), "GT 730": G(1, 2, 4), "GT 1030": G(2, 4), "GTX 750 Ti": G(2, 4), "GTX 960": G(2, 4), "GTX 970": G(4), "GTX 1050": G(2, 3), "GTX 1050 Ti": G(4), "GTX 1060": G(3, 6), "GTX 1070": G(8), "GTX 1070 Ti": G(8), "GTX 1080": G(8), "GTX 1080 Ti": G(11),
    "GTX 1650": G(4), "GTX 1650 Super": G(4), "GTX 1660": G(6), "GTX 1660 Super": G(6), "GTX 1660 Ti": G(6), "RTX 2060": G(6, 12), "RTX 2060 Super": G(8), "RTX 2070": G(8), "RTX 2070 Super": G(8), "RTX 2080": G(8), "RTX 2080 Super": G(8), "RTX 2080 Ti": G(11),
    "RTX 3050": G(6, 8), "RTX 3060": G(8, 12), "RTX 3060 Ti": G(8), "RTX 3070": G(8), "RTX 3070 Ti": G(8), "RTX 3080": G(10, 12), "RTX 3080 Ti": G(12), "RTX 3090": G(24), "RTX 4060": G(8), "RTX 4060 Ti": G(8, 16), "RTX 4070": G(12), "RTX 4070 Super": G(12), "RTX 4070 Ti": G(12), "RTX 4070 Ti Super": G(16), "RTX 4080": G(16), "RTX 4080 Super": G(16), "RTX 4090": G(24),
    "RTX 5050": G(8), "RTX 5060": G(8), "RTX 5060 Ti": G(8, 16), "RTX 5070": G(12), "RTX 5070 Ti": G(16), "RTX 5080": G(16), "RTX 5090": G(32),
    "RX 550": G(2, 4), "RX 560": G(2, 4), "RX 570": G(4, 8), "RX 580": G(4, 8), "RX 590": G(8), "RX 5500 XT": G(4, 8), "RX 5600 XT": G(6), "RX 5700": G(8), "RX 5700 XT": G(8), "RX 6400": G(4), "RX 6500 XT": G(4, 8), "RX 6600": G(8), "RX 6600 XT": G(8), "RX 6650 XT": G(8), "RX 6700 XT": G(12), "RX 6750 XT": G(12), "RX 6800": G(16), "RX 6800 XT": G(16), "RX 6900 XT": G(16), "RX 7600": G(8), "RX 7600 XT": G(16), "RX 7700 XT": G(12), "RX 7800 XT": G(16), "RX 7900 XT": G(20), "RX 7900 XTX": G(24), "RX 9060 XT": G(8, 16), "RX 9070": G(16), "RX 9070 XT": G(16) }],
  ["Fontes", "Fonte", "Corsair", { "CV450": ["450W"], "CV550": ["550W"], "CV650": ["650W"], "CX550": ["550W"], "CX650": ["650W"], "CX750": ["750W"] }],
  ["Fontes", "Fonte", "MSI", { "MAG A550BN": ["550W"], "MAG A650BN": ["650W"], "MAG A750BN": ["750W"] }],
  ["Fontes", "Fonte", "Cooler Master", { "MWE": ["450W", "500W", "550W", "600W", "650W", "750W", "850W"] }],
  ["Celulares", "", "Apple", {
    "iPhone 7": G(32, 128, 256), "iPhone 7 Plus": G(32, 128, 256), "iPhone 8": G(64, 128, 256), "iPhone 8 Plus": G(64, 128, 256), "iPhone SE": G(64, 128, 256), "iPhone X": G(64, 256), "iPhone XR": G(64, 128, 256), "iPhone XS": G(64, 256, 512), "iPhone XS Max": G(64, 256, 512),
    "iPhone 11": G(64, 128, 256), "iPhone 11 Pro": G(64, 256, 512), "iPhone 11 Pro Max": G(64, 256, 512), "iPhone 12": G(64, 128, 256), "iPhone 12 mini": G(64, 128, 256), "iPhone 12 Pro": G(128, 256, 512), "iPhone 12 Pro Max": G(128, 256, 512),
    "iPhone 13": G(128, 256, 512), "iPhone 13 mini": G(128, 256, 512), "iPhone 13 Pro": G(128, 256, 512, 1000), "iPhone 13 Pro Max": G(128, 256, 512, 1000), "iPhone 14": G(128, 256, 512), "iPhone 14 Plus": G(128, 256, 512), "iPhone 14 Pro": G(128, 256, 512, 1000), "iPhone 14 Pro Max": G(128, 256, 512, 1000),
    "iPhone 15": G(128, 256, 512), "iPhone 15 Plus": G(128, 256, 512), "iPhone 15 Pro": G(128, 256, 512, 1000), "iPhone 15 Pro Max": G(256, 512, 1000), "iPhone 16": G(128, 256, 512), "iPhone 16e": G(128, 256, 512), "iPhone 16 Plus": G(128, 256, 512), "iPhone 16 Pro": G(128, 256, 512, 1000), "iPhone 16 Pro Max": G(256, 512, 1000),
    "iPhone 17": G(256, 512), "iPhone Air": G(256, 512, 1000), "iPhone 17 Pro": G(256, 512, 1000), "iPhone 17 Pro Max": G(256, 512, 1000, 2000) }]
].flatMap(([categoria, tipo, marca, l]) => Object.entries(l).map(([modelo, caps]) => ({
  categoria, marca, modelo, caps, nome: modelo.startsWith(tipo) ? modelo : `${tipo} ${modelo}`, busca: palavras([categoria, tipo, marca, modelo].join(" ")),
  re: new RegExp(`(?<![a-z0-9])${palavras(modelo).join("[\\s\\-]*")}(?![a-z0-9])`)
}))).sort((a, b) => b.modelo.length - a.modelo.length); // o modelo mais completo ganha: "RTX 3060 Ti" antes de "RTX 3060"

// "Cabo para iPhone" não é um iPhone: o que vem depois de "para" não conta
const semPara = nome => sem(nome).replace(/\s(para|p\/)\s.*$/, "");
export function modeloDe(nome, cat = adivinhar(nome)) {
  const n = semPara(nome);
  return MODELOS.find(m => (cat === "Outros" || m.categoria === cat) && (!/^(980|P3|MWE)$/.test(m.modelo) || cat === m.categoria) && m.re.test(n));
}
export function opcoesCap(cat, nome) { return modeloDe(nome, cat)?.caps || infoCap(cat, nome)?.ops || []; }

/* ================= marcas ================= */
const MARCAS = ["Acer", "Adata", "AOC", "Apple", "ASRock", "Asus", "Aerocool", "BRX", "Biostar", "Colorful", "Cooler Master", "Corsair", "Crucial", "DeepCool", "Dell", "Duex", "EVGA", "Fortrek", "G.Skill", "Galax", "Gamemax", "Gigabyte", "Hikvision", "HP", "HyperX", "Husky", "Infinix", "Keepdata", "Kingston", "Knup", "Lenovo", "Lexar", "LG", "Logitech", "Mancer", "Motorola", "MSI", "Multilaser", "Palit", "Patriot", "PCYes", "Philips", "Pichau", "PNY", "Positivo", "PowerColor", "Realme", "Redragon", "Rise Mode", "Samsung", "SanDisk", "Sapphire", "Seagate", "Superframe", "Team Group", "Thermaltake", "Toshiba", "Western Digital", "XFX", "Xiaomi", "XPG", "Zotac"];
const APELIDOS = [[/\bwd\b/, "Western Digital"], [/\b(iphone|ipad|macbook)\b/, "Apple"], [/\b(redmi|poco)\b/, "Xiaomi"], [/\bmoto\b/, "Motorola"], [/\bgalaxy\b/, "Samsung"], [/\b(vivobook|zenbook)\b/, "Asus"], [/\bideapad\b/, "Lenovo"], [/\binspiron\b/, "Dell"], [/\baspire\b/, "Acer"]];
// nelas a marca escrita costuma ser a do aparelho em que a peça serve, e não a do produto
const SEM_MARCA = ["Peças de celular e notebook", "PCs montados", "Kits de placa e processador"];
export function marcaDoNome(nome, proprias = []) {
  const cat = adivinhar(nome), n = semPara(nome);
  if (SEM_MARCA.includes(cat)) return "";
  if (cat === "Processadores") return /\b(intel|xeon|pentium|celeron)\b|\bi[3579][- ]?\d/.test(n) ? "Intel" : /\b(amd|ryzen|athlon)\b/.test(n) ? "AMD" : "";
  const tem = m => { const p = palavras(m); return p.length && p.join("").length > 1 && new RegExp(`(?<![a-z0-9])${p.join("[\\s\\-.]*")}(?![a-z0-9])`).test(n); };
  const chip = m => /^(intel|amd|nvidia)$/.test(sem(m)); // em placa-mãe e placa de vídeo é o chip, não o fabricante
  return proprias.find(m => !chip(m) && tem(m)) || MARCAS.find(tem) || modeloDe(nome, cat)?.marca || (APELIDOS.find(([r]) => r.test(n)) || [])[1]
    || (cat === "Celulares" && /^[asmj]\d{2}[a-z+]*\b/.test(n) ? "Samsung" : "");
}

/* ================= autopreenchimento ================= */
// o que dá para tirar do nome digitado
export function deduzir(nome, proprias = []) {
  const palpite = adivinhar(nome), m = modeloDe(nome, palpite), categoria = palpite === "Outros" && m ? m.categoria : palpite;
  return { categoria, marca: marcaDoNome(nome, proprias), capacidade: lerCapacidade(nome, categoria) || (m?.caps.length === 1 ? m.caps[0] : "") };
}
/* sugestões para o que foi digitado em Nome e Marca: primeiro os produtos já cadastrados, depois os modelos conhecidos.
   Cada palavra digitada precisa ser o começo de alguma palavra do produto. */
export function sugestoes(nome, marca, produtos, { proprios = 4, modelos = 6 } = {}) {
  const tn = palavras(nome).filter(t => !["de", "para", "com"].includes(t)), tm = palavras(marca);
  if ([...tn, ...tm].join("").length < 2) return [];
  const casa = (ts, ws) => ts.every(t => ws.some(w => w.startsWith(t)));
  const igual = s => sem(s.nome) === sem(nome) && (!s.marca || sem(s.marca) === sem(marca)), vistos = new Set(), meus = [];
  for (const p of produtos) {
    if (p.montagem || meus.length >= proprios) continue;
    const s = { nome: p.nome, marca: String(p.marca || "").trim(), categoria: categoriaDe(p), capacidade: capacidadeDe(p), condicao: p.condicao, meu: true };
    const ch = [s.nome, s.marca, s.capacidade].map(sem).join("|");
    if (vistos.has(ch) || igual(s) || !casa(tm, palavras(s.marca)) || !casa(tn, palavras([s.nome, s.marca, s.categoria, s.capacidade].join(" ")))) continue;
    vistos.add(ch); meus.push(s);
  }
  // a capacidade digitada não faz parte do modelo; ela é aproveitada ao escolher
  const limpoNome = sem(nome).replace(/(?<!\S)(?:\d+\s*x\s*)?\d+\s*(gb|tb|w)\b/g, " "), tc = palavras(limpoNome).filter(t => !["de", "para", "com"].includes(t));
  const capDe = m => lerCapacidade(nome, m.categoria);
  const conhecidos = [...tc, ...tm].join("").length < 2 ? [] : MODELOS.filter(m => casa(tm, palavras(m.marca)) && casa(tc, m.busca) && !igual(m) && (!/^\d+[GT]B$/.test(capDe(m)) || m.caps.includes(capDe(m))))
    .sort((a, b) => a.modelo.length - b.modelo.length)
    .filter((m, n, l) => tc.length || l.filter((x, i) => i < n && x.categoria === m.categoria).length < 3) // só a marca digitada: um pouco de cada categoria
    .slice(0, modelos).map(m => ({ nome: m.nome, marca: m.marca, categoria: m.categoria, capacidade: capDe(m) || (m.caps.length === 1 ? m.caps[0] : "") }));
  return [...meus, ...conhecidos];
}
