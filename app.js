/* FC TECH Gestão — clientes e ordens de serviço (vendas, compras, estoque, contas e importação ficam no gestao.js).
    rotas por "#/...", dados ao vivo do Firestore (com cópia offline no aparelho). */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig, EMPRESA, DONOS } from "./firebase-config.js?v=1.0";
import { criarGestao } from "./gestao.js?v=2.19";
import { criarDiagnostico } from "./diagnostico.js?v=2.12";

const VERSAO = "2.19";
const LOGO = `<img class="logo-img" src="imagens/logo.png" width="1152" height="266" alt="FC TECH">`;
const LOGO_TOPO = `<img class="logo-topo" src="imagens/logo-topo.png" width="578" height="96" alt="FC TECH">`;
const VAZIO_IMG = `<img class="vazio-img" src="imagens/lista-vazia.png" width="606" height="391" alt="">`;
const $app = document.getElementById("app");
const configurado = !String(firebaseConfig.apiKey).includes("COLE_AQUI");

/* ================= constantes ================= */
const STATUS = [
  { id: "recebido", nome: "Recebido", cls: "st-recebido" },
  { id: "diagnostico", nome: "Diagnóstico", cls: "st-diagnostico" },
  { id: "aprovacao", nome: "Aguardando aprovação", cls: "st-aprovacao" },
  { id: "peca", nome: "Aguardando peça", cls: "st-peca" },
  { id: "reparo", nome: "Em reparo", cls: "st-reparo" },
  { id: "pronto", nome: "Pronto", cls: "st-pronto" },
  { id: "entregue", nome: "Entregue", cls: "st-entregue" }
];
const stNome = id => (STATUS.find(s => s.id === id) || STATUS[0]).nome;
const stIdx = id => Math.max(0, STATUS.findIndex(s => s.id === id));
const TIPOS = ["Celular", "Notebook", "PC / Desktop", "Tablet", "Console", "Smartwatch", "Outro"];
const ACESSORIOS = ["Carregador", "Cabo", "Fonte", "Capinha", "Película", "Chip", "Cartão de memória", "Caixa", "Mouse", "Teclado", "Bolsa / case"];
const LOCAIS = ["Balcão", "Domicílio – Itajaí", "Domicílio – região"];
const PAGAMENTOS = ["Pix", "Dinheiro", "Cartão de débito", "Cartão de crédito", "A receber (fiado)"];

// quando a FC TECH recusa o reparo: [id gravado na OS, nome, frase para o cliente]
const MOTIVOS_RECUSA = [
  ["sem_conserto", "Não tem conserto", "infelizmente ele não tem conserto"],
  ["inviavel", "Reparo inviável (não compensa)", "infelizmente o reparo não compensa pelo custo"],
  ["sem_peca", "Peça não encontrada", "infelizmente não encontrei a peça necessária para o reparo"],
  ["outro", "Outro motivo", "infelizmente não será possível fazer o reparo"]
];

const CFG_PADRAO = {
  nome: "FC TECH",
  fone: "(47) 99150-1957",
  cidade: "Itajaí-SC",
  endereco: "",
  documento: "",
  horaTecnica: 80,
  margem: 30,
  margemPC: 60,
  diagnostico: 50,
  domItajai: 30,
  domRegiao: 50,
  garantiaDias: 90,
  validadeOrc: 7,
  servicos: [
    { nome: "Troca de tela – celular linha básica", mao: 120, custo: 150, garantia: 90 },
    { nome: "Troca de tela – intermediário / OLED", mao: 150, custo: 350, garantia: 90 },
    { nome: "Troca de bateria – celular", mao: 80, custo: 60, garantia: 90 },
    { nome: "Troca de conector de carga", mao: 90, custo: 20, garantia: 90 },
    { nome: "Formatação + backup + drivers", mao: 120, custo: 0, garantia: 30 },
    { nome: "Limpeza interna + pasta térmica", mao: 120, custo: 15, garantia: 90 },
    { nome: "Troca de HD por SSD com clonagem", mao: 120, custo: 180, garantia: 90 },
    { nome: "Upgrade de memória RAM", mao: 40, custo: 150, garantia: 90 },
    { nome: "Montagem / upgrade de PC (peças do cliente)", mao: 160, custo: 0, garantia: 90 },
    { nome: "Remoção de vírus / otimização", mao: 80, custo: 0, garantia: 30 }
  ],
  condicoesEntrada:
`1. Se o orçamento for aprovado, o diagnóstico não é cobrado. Se for recusado, é cobrada a taxa de diagnóstico de {diagnostico}.
2. A FC TECH não se responsabiliza por dados (fotos, contatos, arquivos). Faça backup sempre que possível.
3. Aparelhos com sinais de umidade, oxidação ou já abertos por terceiros podem apresentar outros defeitos durante o reparo.
4. O cliente será avisado quando o aparelho estiver pronto. Após 90 dias do aviso, poderá ser cobrada taxa de armazenagem.`,
  termoGarantia:
`A FC TECH garante o serviço executado e as peças substituídas descritas neste termo pelo prazo indicado, contado a partir da data de entrega.

A garantia NÃO cobre: quedas, pancadas, trincas ou pressão na tela; contato com líquidos ou umidade; oxidação, mau uso ou descargas elétricas; aparelho aberto ou consertado por terceiros após a entrega; selo de garantia rompido; defeitos em peças ou funções que não fazem parte do serviço realizado; problemas de software, vírus ou perda de dados.

Para usar a garantia, apresente este termo ou informe o número da OS. O aparelho será avaliado e, se o defeito for coberto, o reparo será refeito sem custo. Este termo não substitui os direitos previstos no Código de Defesa do Consumidor.`
};

/* ================= utilidades ================= */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const isoDe = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const hoje = () => isoDe(new Date());
const parseIso = k => { const [y, m, d] = String(k).split("-").map(Number); return new Date(y, m - 1, d); };
const somaDias = (k, n) => { const d = parseIso(k); d.setDate(d.getDate() + n); return isoDe(d); };
const dataBR = k => k ? parseIso(k).toLocaleDateString("pt-BR") : "";
const dataHora = ms => ms ? new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
const num = v => { const n = parseFloat(String(v ?? "").replace(/\./g, "").replace(",", ".")); return isFinite(n) ? n : 0; };
const numIn = v => { const s = String(v ?? "").trim(); if (/^\d{1,3}(\.\d{3})+$/.test(s)) return parseFloat(s.replace(/\./g, "")); if (/^\d+([.,]\d+)?$/.test(s)) return parseFloat(s.replace(",", ".")); return num(s); };
const reais = v => (+v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const valIn = v => (Math.round((+v || 0) * 100) / 100).toString().replace(".", ",");
const ceil10 = v => Math.ceil((+v || 0) / 10) * 10;
const soDig = s => String(s || "").replace(/\D/g, "");
const foneWa = s => { const d = soDig(s); return d.length === 10 || d.length === 11 ? "55" + d : d; };
const fmtFone = s => { const d = soDig(s).replace(/^55(?=\d{10,11}$)/, ""); if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`; if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`; return s || ""; };
const numOS = n => "#" + String(n || 0).padStart(4, "0");
const limpo = o => JSON.parse(JSON.stringify(o));
const semAcento = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const aparelho = os => [os.tipo === "Outro" ? "" : os.tipo, os.marca, os.modelo].filter(Boolean).join(" ") || "aparelho";
const primeiroNome = n => String(n || "").trim().split(/\s+/)[0] || "";
const precoServico = s => ceil10(+s.mao + (+s.custo) * (1 + (+cfg.margem) / 100));

// valor por extenso (recibo)
const UN = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CEN = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
function ate999(n) {
  if (!n) return ""; if (n === 100) return "cem";
  const c = Math.floor(n / 100), r = n % 100, p = [];
  if (c) p.push(CEN[c]);
  if (r) p.push(r < 20 ? UN[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? " e " + UN[r % 10] : ""));
  return p.join(" e ");
}
function extenso(v) {
  const t = Math.round((+v || 0) * 100), rs = Math.floor(t / 100), ct = t % 100, partes = [];
  if (rs) {
    const mil = Math.floor(rs / 1000), r = rs % 1000;
    let s = mil ? (mil === 1 ? "mil" : ate999(mil) + " mil") : "";
    if (r) s += (s ? (r < 100 || r % 100 === 0 ? " e " : " ") : "") + ate999(r);
    partes.push(s + (rs === 1 ? " real" : " reais"));
  }
  if (ct) partes.push(ate999(ct) + (ct === 1 ? " centavo" : " centavos"));
  return partes.join(" e ") || "zero real";
}

/* ================= estado ================= */
let app = null, db = null, auth = null, base = null, colCli = null, colOS = null;
let user = null, cfg = { ...CFG_PADRAO }, clientes = [], oss = [];
let carregado = { cfg: false, cli: false, os: false }, erroDados = "";
let editando = false;           // em telas de formulário, os dados ao vivo não redesenham a tela
let parar = [];                 // cancelamento dos "ouvintes" do Firestore
let pedidoInstalar = null;      // convite de instalação do navegador (PWA)

if (configurado) {
  app = initializeApp(firebaseConfig);
  try { db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }); }
  catch (e) { db = getFirestore(app); }
  auth = getAuth(app);
  base = doc(db, "empresas", EMPRESA);
  colCli = collection(base, "clientes");
  colOS = collection(base, "os");
}
// vendas, compras, lucro, estoque, contas a receber e importação (gestao.js)
const gestao = configurado ? criarGestao({
  $app, topo, nav, esc, reais, numIn, valIn, dataBR, hoje, parseIso, isoDe, semAcento, soDig, fmtFone, limpo, toast, falha: e => falha(e), modal, fecharModal: () => fecharModal(),
  ir: h => ir(h), trocarPara: h => trocarPara(h), rota, dobra, listaLonga, campoQtd, linkWa, primeiroNome, numOS, aparelho, calc, VAZIO_IMG, PAGAMENTOS, base, db, fb: { collection, doc, writeBatch },
  cliPorId: id => cliPorId(id), cfg: () => cfg, oss: () => oss, clientes: () => clientes, editando: v => { editando = v; }
}) : null;

// guia de diagnóstico e leitura do panic full (diagnostico.js)
const guia = criarDiagnostico({
  $app, topo, esc, dobra, toast, modal, fecharModal: () => fecharModal(), falha: e => falha(e), ir: h => ir(h), numOS, aparelho, TIPOS,
  osPorId: id => osPorId(id), salvarOS: (id, d) => salvarOS(id, d), editando: v => { editando = v; }
});

const cliPorId = id => clientes.find(c => c.id === id);
const osPorId = id => oss.find(o => o.id === id);
const osDoCliente = id => oss.filter(o => o.clienteId === id).sort((a, b) => (b.num || 0) - (a.num || 0));

/* ================= mensagens rápidas ================= */
function toast(txt) {
  document.querySelector(".toast")?.remove();
  const t = document.createElement("div"); t.className = "toast"; t.textContent = txt;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}
function modal(html, ligar) {
  fecharModal();
  const f = document.createElement("div"); f.className = "fundo-modal";
  f.innerHTML = `<div class="modal" role="dialog">${html}</div>`;
  f.addEventListener("click", e => { if (e.target === f || e.target.closest("[data-fechar]")) setTimeout(fecharModal, 60); });
  document.body.appendChild(f);
  ligar?.(f.querySelector(".modal"));
  return f;
}
const fecharModal = () => document.querySelector(".fundo-modal")?.remove();
const falha = e => { console.error(e); toast("Erro: " + (e?.code || e?.message || e)); };

/* ================= quantidade com − e + ================= */
// attrs: atributos do input. min/max/passo valem só para os botões; digitar continua livre
function campoQtd(attrs, valor, { min = 1, max = "", passo = 1 } = {}) {
  return `<div class="qtd" data-min="${min}" data-max="${max}" data-valor-passo="${passo}"><button type="button" data-passo="-1" aria-label="Diminuir">−</button><input ${attrs} inputmode="decimal" value="${esc(valor)}"><button type="button" data-passo="1" aria-label="Aumentar">+</button></div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-passo]"); if (!b) return;
  const { min, max, valorPasso } = b.parentElement.dataset, inp = b.parentElement.querySelector("input");
  let v = numIn(inp.value) + b.dataset.passo * valorPasso;
  if (max !== "") v = Math.min(v, +max);
  inp.value = valIn(Math.max(v, +min));
  inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true }));
});

/* ================= expandir e encolher ================= */
// bloco que abre e fecha ao tocar; o app lembra o que estava aberto quando a tela é redesenhada
const dobras = new Map();
function dobra(chave, titulo, direita, conteudo, aberto = false) {
  return `<details class="card dobra" data-dobra="${esc(chave)}" ${dobras.get(chave) ?? aberto ? "open" : ""}><summary><span class="dt">${titulo}</span><span class="dd">${direita}</span></summary><div class="dobra-dentro">${conteudo}</div></details>`;
}
document.addEventListener("toggle", e => { const c = e.target.dataset?.dobra; if (c) dobras.set(c, e.target.open); }, true);
// mostra os primeiros itens e um botão para abrir o resto
function listaLonga(itens, n) {
  if (itens.length <= n + 2) return itens.join("");
  return itens.slice(0, n).join("") + `<div class="resto" hidden>${itens.slice(n).join("")}</div><button type="button" class="btn peq" data-resto="${itens.length - n}">Mostrar mais ${itens.length - n}</button>`;
}
// nome ou texto cortado ganha uma setinha para expandir e encolher
function marcarLongos() {
  for (const el of document.querySelectorAll(".item .l1:not([data-m]), .item .l2:not([data-m]), .longo:not([data-m]), .topo .tit:not([data-m])")) {
    if (!el.clientWidth) continue; // ainda escondido num bloco fechado: mede quando abrir
    el.dataset.m = "1";
    if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 2) continue;
    const dono = el.closest(".item") || el;
    if (dono !== el && dono.querySelector(":scope > .exp")) continue;
    const b = document.createElement("span"); b.className = "exp"; b.setAttribute("role", "button"); b.setAttribute("aria-label", "Expandir ou encolher"); b.textContent = "▾";
    if (dono === el) el.after(b); else dono.appendChild(b);
  }
}
let medindo = 0;
const medir = () => { cancelAnimationFrame(medindo); medindo = requestAnimationFrame(marcarLongos); };
new MutationObserver(medir).observe(document.body, { childList: true, subtree: true });
document.addEventListener("toggle", medir, true);
document.addEventListener("click", e => {
  const b = e.target.closest(".exp"), r = e.target.closest("[data-resto]");
  if (b) { // não abre o item, só mostra o texto inteiro
    e.preventDefault(); e.stopPropagation();
    const alvo = b.closest(".item") || b.previousElementSibling, on = alvo.classList.toggle("inteiro");
    b.textContent = on ? "▴" : "▾";
  } else if (r) {
    const resto = r.previousElementSibling; resto.hidden = !resto.hidden;
    r.textContent = resto.hidden ? `Mostrar mais ${r.dataset.resto}` : "Mostrar menos"; medir();
  }
}, true);

/* ================= cálculos da OS ================= */
function calc(os) {
  const o = os.orcamento || {}, itens = o.itens || [];
  if (o.situacao === "recusado") return { total: +o.taxaRecusa || 0, custo: 0, lucro: +o.taxaRecusa || 0 };
  const total = itens.reduce((s, i) => s + (+i.valor || 0), 0);
  const custo = itens.reduce((s, i) => s + (+i.custo || 0), 0);
  return { total, custo, lucro: total - custo };
}
// recusa: vale "cliente" nas OS antigas, que não têm o campo recusadoPor
const recusada = os => os.orcamento?.situacao === "recusado";
const recusaNossa = os => recusada(os) && os.orcamento.recusadoPor === "fctech";
const motivoRecusa = os => MOTIVOS_RECUSA.find(m => m[0] === os.orcamento?.motivoRecusa) || MOTIVOS_RECUSA[3];
const nomeRecusa = os => recusaNossa(os) ? "Reparo recusado" : "Cliente recusou";
const garantiaPadrao = os => {
  const g = (os.orcamento?.itens || []).map(i => +i.garantia || 0).filter(Boolean);
  return g.length ? Math.max(...g) : +cfg.garantiaDias || 90;
};
const tagSt = st => { const s = STATUS.find(x => x.id === st) || STATUS[0]; return `<span class="tag ${s.cls}">${esc(s.nome)}</span>`; };

/* ================= WhatsApp ================= */
function linkWa(fone, texto) { return `https://wa.me/${foneWa(fone)}?text=${encodeURIComponent(texto)}`; }
function textoWa(tipo, os) {
  const n = primeiroNome(os.clienteNome), ap = aparelho(os), nOS = numOS(os.num), { total } = calc(os);
  const ass = `\n\n${cfg.nome} · ${cfg.fone}`;
  const itens = (os.orcamento?.itens || []).map(i => `• ${i.desc}: ${reais(i.valor)}`).join("\n");
  switch (tipo) {
    case "recebido":
      return `Olá, ${n}! Recebemos seu *${ap}* na ${cfg.nome}.\n\n*OS ${nOS}*\nDefeito informado: ${os.defeito || "-"}\n\nVou fazer a avaliação e te passo o orçamento em breve.${ass}`;
    case "aprovacao":
      return `Olá, ${n}! Segue o orçamento do seu *${ap}* (OS ${nOS}):\n\n${itens || "-"}\n\n*Total: ${reais(total)}*\n${os.orcamento?.obs ? "\n" + os.orcamento.obs + "\n" : ""}\nGarantia de ${garantiaPadrao(os)} dias no serviço. Aprovando, o diagnóstico não é cobrado.\nOrçamento válido por ${cfg.validadeOrc || 7} dias.\n\nPosso seguir com o conserto? É só responder *SIM*.${ass}`;
    case "peca":
      return `Olá, ${n}! O orçamento do seu *${ap}* (OS ${nOS}) foi aprovado e a peça já foi encomendada.${os.previsao ? ` Previsão: ${dataBR(os.previsao)}.` : ""} Assim que chegar, faço o reparo e te aviso.${ass}`;
    case "reparo":
      return `Olá, ${n}! Seu *${ap}* (OS ${nOS}) já está em reparo. Te aviso assim que ficar pronto.${ass}`;
    case "pronto":
      return recusaNossa(os)
        ? `Olá, ${n}! Avaliei seu *${ap}* (OS ${nOS}) e ${motivoRecusa(os)[2]}. Ele já pode ser retirado.${total ? `\nTaxa de diagnóstico: *${reais(total)}*.` : "\nNão há nada a pagar."}\n\nMe avise o melhor horário para a retirada.${ass}`
        : recusada(os)
        ? `Olá, ${n}! Seu *${ap}* (OS ${nOS}) já pode ser retirado.${total ? `\nTaxa de diagnóstico: *${reais(total)}*.` : ""}\n\nMe avise o melhor horário para a retirada.${ass}`
        : `Olá, ${n}! Seu *${ap}* está *pronto*! (OS ${nOS})\n\n*Total: ${reais(total)}*\nFormas de pagamento: Pix, dinheiro ou cartão.\n\nMe avise o melhor horário para retirar${os.local?.startsWith("Domicílio") ? " ou para eu levar até você" : ""}.${ass}`;
    case "entregue": {
      const g = os.garantiaAte ? `\nSua garantia vale até *${dataBR(os.garantiaAte)}* (${os.garantiaDias} dias).` : "";
      return `Olá, ${n}! Obrigado por confiar na ${cfg.nome}!\n\nOS ${nOS} – ${ap} entregue em ${dataBR(os.entregueEm)}.${g}\nSe precisar, é só chamar por aqui.\n\nSe puder, deixe uma avaliação no Google. Ajuda muito!${ass}`;
    }
    default:
      return `Olá, ${n}! Sobre o seu ${ap} (OS ${nOS}): `;
  }
}
const TEMPLATES = [["recebido", "Recebimento"], ["aprovacao", "Orçamento"], ["peca", "Aguardando peça"], ["reparo", "Em reparo"], ["pronto", "Pronto"], ["entregue", "Entrega e garantia"], ["livre", "Mensagem livre"]];

/* ================= gravação ================= */
const agora = () => Date.now();
async function salvarOS(id, dados) { dados.atualizado = agora(); await updateDoc(doc(colOS, id), limpo(dados)); }
const opStatus = (os, st, extra) => ({ t: "upd", c: "os", id: os.id, d: { status: st, historico: [...(os.historico || []), { st, em: agora() }], ...extra, atualizado: agora() } });
async function mudarStatus(os, st, extra = {}) {
  const hist = [...(os.historico || []), { st, em: agora() }];
  await salvarOS(os.id, { status: st, historico: hist, ...extra });
}

/* ================= rotas ================= */
function rota() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
  const [caminho, q = ""] = h.split("?");
  return { partes: caminho.split("/").filter(Boolean), q: new URLSearchParams(q) };
}
const ir = h => { location.hash = h; };
const trocarPara = h => location.replace(h); // depois de salvar um formulário: o formulário não fica no "voltar"
addEventListener("hashchange", () => { fecharModal(); editando = false; render(); window.scrollTo(0, 0); });

function topo(titulo, voltar) {
  return `<div class="topo">${voltar ? `<button class="voltar" data-voltar="${esc(voltar)}" aria-label="Voltar">←</button>` : ""}
    <div class="tit">${titulo}</div></div>`;
}
function nav(ativo) {
  if (ativo === "clientes" || ativo === "ajustes") ativo = "mais";
  const it = [["inicio", "🏠", "Início"], ["os", "🛠️", "Ordens"], ["estoque", "📦", "Estoque"], ["faturamento", "📊", "Faturamento"], ["mais", "☰", "Mais"]];
  return `<nav class="nav">${it.map(([r, i, t]) => `<a href="#/${r}" class="${ativo === r ? "ativo" : ""}"><span>${i}</span>${t}</a>`).join("")}</nav>`;
}
document.addEventListener("click", e => {
  const v = e.target.closest("[data-voltar]");
  if (v) { e.preventDefault(); ir(v.dataset.voltar); }
});

function render() {
  if (!configurado) return telaConfig();
  if (user === undefined) { $app.innerHTML = `<div class="login"><div class="mut">Carregando…</div></div>`; return; }
  if (!user) return telaLogin();
  if (!DONOS.includes(user.email)) return telaSemAcesso();
  if (erroDados) { $app.innerHTML = topo(`${LOGO_TOPO}`) + `<div class="aviso erro">${esc(erroDados)}</div><button class="btn" id="sair">Sair</button>`; $app.querySelector("#sair").onclick = () => signOut(auth); return; }
  if (!carregado.cfg || !carregado.cli || !carregado.os || !gestao.COLECOES.every(c => carregado[c])) { $app.innerHTML = `<div class="login"><div class="mut">Carregando dados…</div></div>`; return; }

  const { partes: p, q } = rota();
  const [a, b, c] = p;
  editando = false;
  if (a === "os" && b === "nova") return telaFormOS(null, q);
  if (a === "os" && b && c === "editar") return telaFormOS(b, q);
  if (a === "os" && b && c === "orcamento") return telaOrcamento(b);
  if (a === "os" && b && c === "diagnostico") return guia.telaDaOS(b);
  if (a === "os" && b) return telaOS(b);
  if (a === "os") return telaListaOS(q);
  if (a === "clientes" && b === "novo") return telaFormCliente(null);
  if (a === "clientes" && b && c === "editar") return telaFormCliente(b);
  if (a === "clientes" && b) return telaCliente(b);
  if (a === "clientes") return telaClientes();
  if (a === "ajustes") return telaAjustes();
  if (a === "diagnostico") return guia.telaAvulsa();
  if (gestao.abrir(p, q)) return;
  return telaInicio();
}

/* ================= login ================= */
function telaConfig() {
  $app.innerHTML = `<div class="login"><div>${LOGO}<p class="mut">Gestão</p>
    <div class="aviso">Falta configurar o Firebase: cole os dados do projeto no arquivo <b>firebase-config.js</b> (veja o LEIAME.md).</div></div></div>`;
}
function telaLogin(erro = "") {
  $app.innerHTML = `<div class="login"><div style="max-width:340px">
    ${LOGO}<p class="mut" style="margin-top:0">Gestão da assistência</p>
    ${erro ? `<div class="aviso erro">${esc(erro)}</div>` : ""}
    <button class="btn pri bloco" id="entrar">Entrar com o Google</button>
    <p class="mut peq">Versão ${VERSAO}</p></div></div>`;
  $app.querySelector("#entrar").onclick = entrar;
}
async function entrar() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: "select_account" });
  try { await signInWithPopup(auth, p); }
  catch (e) {
    if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") return signInWithRedirect(auth, p);
    if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return;
    telaLogin(e.code === "auth/unauthorized-domain"
      ? "Este endereço ainda não está liberado no Firebase (Authentication → Configurações → Domínios autorizados)."
      : "Não foi possível entrar: " + (e.code || e.message));
  }
}
function telaSemAcesso() {
  $app.innerHTML = `<div class="login"><div style="max-width:360px">${LOGO}
    <div class="aviso erro">A conta ${esc(user.email)} não tem acesso a este app.</div>
    <button class="btn bloco" id="sair">Entrar com outra conta</button></div></div>`;
  $app.querySelector("#sair").onclick = () => signOut(auth);
}

/* ================= dados ao vivo ================= */
function ouvir() {
  parar.forEach(f => f()); parar = [];
  carregado = { cfg: false, cli: false, os: false }; erroDados = "";
  const erro = e => { erroDados = e.code === "permission-denied" ? "Sem permissão para ler os dados. Confira se as regras (firestore.rules) foram publicadas com o seu e-mail." : "Erro ao carregar: " + (e.code || e.message); render(); };
  const redesenhar = () => { if (!editando) render(); };
  parar.push(onSnapshot(base, s => { cfg = { ...CFG_PADRAO, ...(s.data()?.cfg || {}) }; carregado.cfg = true; redesenhar(); }, erro));
  parar.push(onSnapshot(colCli, s => { clientes = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => semAcento(a.nome).localeCompare(semAcento(b.nome))); carregado.cli = true; redesenhar(); }, erro));
  parar.push(onSnapshot(colOS, s => { oss = s.docs.map(d => ({ id: d.id, ...d.data() })); carregado.os = true; redesenhar(); }, erro));
  for (const c of gestao.COLECOES) parar.push(onSnapshot(collection(base, c), s => {
    gestao.D[c] = s.docs.map(d => ({ id: d.id, ...d.data() }));
    if (c === "produtos") gestao.D[c].sort((a, b) => semAcento(a.nome).localeCompare(semAcento(b.nome)));
    if (c === "movs") gestao.recalcular();
    carregado[c] = true; redesenhar();
  }, erro));
  // inventários: se não carregarem, o resto do app continua funcionando
  parar.push(onSnapshot(collection(base, "inventarios"), s => { gestao.D.inventarios = s.docs.map(d => ({ id: d.id, ...d.data() })); redesenhar(); }, e => console.warn("inventarios", e)));
}

/* ================= início ================= */
function itemOS(o) {
  const { total } = calc(o);
  return `<a class="item" href="#/os/${o.id}">
    <div class="num">${numOS(o.num)}</div>
    <div class="meio"><div class="l1">${esc(o.clienteNome || "Sem cliente")} · ${esc(aparelho(o))}</div>
      <div class="l2">${recusada(o) ? `${nomeRecusa(o)} · ` : ""}${esc(o.defeito || "")}</div></div>
    <div style="text-align:right">${tagSt(o.status)}<div class="peq mut" style="margin-top:4px">${total ? reais(total) : ""}</div></div></a>`;
}
function telaInicio() {
  const abertas = oss.filter(o => o.status !== "entregue");
  const mes = hoje().slice(0, 7);
  const entreguesMes = oss.filter(o => o.status === "entregue" && String(o.entregueEm || "").startsWith(mes));
  const fatMes = entreguesMes.reduce((s, o) => s + calc(o).total, 0);
  const lucroMes = entreguesMes.reduce((s, o) => s + calc(o).lucro, 0);
  const garantias = oss.filter(o => o.garantiaAte && o.garantiaAte >= hoje()).length;
  const ordem = ["pronto", "aprovacao", "peca", "reparo", "diagnostico", "recebido"];
  const lista = abertas.sort((a, b) => ordem.indexOf(a.status) - ordem.indexOf(b.status) || (b.atualizado || 0) - (a.atualizado || 0));
  $app.innerHTML = topo(`${LOGO_TOPO} <span class="mut peq">Gestão</span>`) + `
    <div class="stats">
      ${STATUS.filter(s => s.id !== "entregue").map(s => `<a class="stat" href="#/os?st=${s.id}" style="text-decoration:none;color:inherit"><b>${abertas.filter(o => o.status === s.id).length}</b><small>${s.nome}</small></a>`).join("")}
    </div>
    ${gestao.cartoesInicio()}
    <div class="card"><div class="entre"><div><div class="mut peq">Entregues em ${new Date().toLocaleDateString("pt-BR", { month: "long" })}</div><b>${entreguesMes.length} OS · ${reais(fatMes)}</b></div>
      <div style="text-align:right"><div class="mut peq">Lucro (serviço − peças)</div><b>${reais(lucroMes)}</b></div></div>
      <div class="mut peq" style="margin-top:6px">${garantias} aparelho(s) em garantia</div></div>
    <h3>Em andamento (${lista.length})</h3>
    <div class="lista">${listaLonga(lista.map(itemOS), 10) || `<div class="vazio">${VAZIO_IMG}Nenhuma OS aberta. Toque em <b>+</b> para registrar um aparelho.</div>`}</div>
    <button class="fab" onclick="location.hash='#/os/nova'" aria-label="Nova OS">+</button>` + nav("inicio");
}

/* ================= lista de OS ================= */
function telaListaOS(q) {
  let filtro = q.get("st") || "abertas", busca = "";
  const desenharLista = () => {
    const t = semAcento(busca), dig = soDig(busca);
    let l = oss.filter(o => filtro === "todas" ? true : filtro === "recusadas" ? recusada(o) : filtro === "abertas" ? o.status !== "entregue" : o.status === filtro);
    if (t) l = l.filter(o => semAcento([o.clienteNome, o.marca, o.modelo, o.tipo, o.defeito, o.serie, numOS(o.num)].join(" ")).includes(t) || (dig && (soDig(o.clienteFone).includes(dig) || String(o.num) === dig)));
    l.sort((a, b) => (b.num || 0) - (a.num || 0));
    $app.querySelector("#lista").innerHTML = listaLonga(l.map(itemOS), 25) || `<div class="vazio">${VAZIO_IMG}Nenhuma OS encontrada.</div>`;
  };
  const chips = [["abertas", "Abertas"], ...STATUS.map(s => [s.id, s.nome]), ["recusadas", "Recusadas"], ["todas", "Todas"]];
  $app.innerHTML = topo("Ordens de serviço") + `
    <input class="busca" id="busca" type="search" placeholder="Buscar por nº, cliente, telefone, modelo…">
    <div class="chips">${chips.map(([id, n]) => `<button class="chip ${filtro === id ? "sel" : ""}" data-f="${id}">${esc(n)}</button>`).join("")}</div>
    <div class="lista" id="lista"></div>
    <button class="fab" onclick="location.hash='#/os/nova'" aria-label="Nova OS">+</button>` + nav("os");
  $app.querySelector("#busca").oninput = e => { busca = e.target.value; desenharLista(); };
  $app.querySelectorAll("[data-f]").forEach(b => b.onclick = () => {
    filtro = b.dataset.f; $app.querySelectorAll("[data-f]").forEach(x => x.classList.toggle("sel", x === b));
    history.replaceState(null, "", "#/os?st=" + filtro); desenharLista();
  });
  desenharLista();
}

/* ================= formulário da OS ================= */
function htmlPadrao(seq, mini) {
  const s = seq || [];
  if (mini) return `<div class="padrao mini">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<span class="${s.includes(n) ? "on" : ""}">${s.includes(n) ? s.indexOf(n) + 1 : ""}</span>`).join("")}</div>`;
  return `<div class="padrao">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-p="${n}" class="${s.includes(n) ? "on" : ""}">${s.includes(n) ? s.indexOf(n) + 1 : ""}</button>`).join("")}</div>`;
}
function telaFormOS(id, q) {
  const os = id ? osPorId(id) : null;
  if (id && !os) return ir("#/os");
  editando = true;
  const cliIni = os ? cliPorId(os.clienteId) : cliPorId(q.get("cli"));
  const o = os || { tipo: "Celular", acessorios: [], local: "Balcão", padrao: [] };
  let clienteId = cliIni?.id || "", padrao = [...(o.padrao || [])];
  const outrosAc = (o.acessorios || []).filter(a => !ACESSORIOS.includes(a)).join(", ");

  $app.innerHTML = topo(os ? `Editar OS ${numOS(os.num)}` : "Nova OS", os ? `#/os/${os.id}` : "#/inicio") + `
  <form id="f" autocomplete="off">
    <div class="card"><h3>Cliente</h3>
      <label for="cnome">Nome</label>
      <input id="cnome" required value="${esc(cliIni?.nome || o.clienteNome || "")}" placeholder="Digite para buscar ou cadastrar">
      <div id="sug" class="lista" style="margin-top:6px"></div>
      <label for="cfone">WhatsApp</label>
      <input id="cfone" type="tel" inputmode="tel" value="${esc(fmtFone(cliIni?.fone || o.clienteFone || ""))}" placeholder="(47) 99999-9999">
      <div id="cinfo" class="peq mut" style="margin-top:6px">${clienteId ? "Cliente já cadastrado." : ""}</div>
    </div>

    <div class="card"><h3>Aparelho</h3>
      <div class="grade2">
        <div><label for="tipo">Tipo</label><select id="tipo">${TIPOS.map(t => `<option ${o.tipo === t ? "selected" : ""}>${t}</option>`).join("")}</select></div>
        <div><label for="marca">Marca</label><input id="marca" value="${esc(o.marca || "")}" placeholder="Samsung, Motorola, Dell…"></div>
        <div><label for="modelo">Modelo</label><input id="modelo" value="${esc(o.modelo || "")}" placeholder="Galaxy A32, Inspiron 15…"></div>
        <div><label for="cor">Cor</label><input id="cor" value="${esc(o.cor || "")}"></div>
      </div>
      <label for="serie">IMEI / nº de série</label><input id="serie" value="${esc(o.serie || "")}">
      <label for="defeito">Defeito informado pelo cliente</label><textarea id="defeito" required>${esc(o.defeito || "")}</textarea>
      <label for="estado">Estado do aparelho na entrada (riscos, trincas, amassados…)</label><textarea id="estado" placeholder="Ex.: tela trincada no canto, tampa riscada">${esc(o.estado || "")}</textarea>
    </div>

    <div class="card"><h3>Senha</h3>
      <label for="senha">Senha / PIN</label><input id="senha" value="${esc(o.senha || "")}" placeholder="Deixe em branco se não tiver">
      <label>Padrão de desbloqueio (toque na ordem)</label>
      <div id="padraoBox">${htmlPadrao(padrao)}</div>
      <button type="button" class="btn peq" id="limparPadrao">Limpar padrão</button>
    </div>

    <div class="card"><h3>Acessórios deixados</h3>
      <div class="checks">${ACESSORIOS.map(a => `<label class="check"><input type="checkbox" name="ac" value="${esc(a)}" ${(o.acessorios || []).includes(a) ? "checked" : ""}> ${esc(a)}</label>`).join("")}</div>
      <label for="acOutros">Outros</label><input id="acOutros" value="${esc(outrosAc)}" placeholder="Separe por vírgula">
    </div>

    <div class="card"><h3>Atendimento</h3>
      <div class="grade2">
        <div><label for="local">Local</label><select id="local">${LOCAIS.map(l => `<option ${o.local === l ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div><label for="previsao">Previsão de entrega</label><input id="previsao" type="date" value="${esc(o.previsao || "")}"></div>
        <div><label for="entrada">Data de entrada</label><input id="entrada" type="date" value="${esc(o.entrada || hoje())}"></div>
      </div>
      <label for="obs">Observações internas</label><textarea id="obs" placeholder="Só você vê">${esc(o.obs || "")}</textarea>
    </div>

    <button class="btn pri bloco" type="submit">${os ? "Salvar alterações" : "Registrar entrada"}</button>
  </form>`;

  const $ = s => $app.querySelector(s);
  // padrão de desbloqueio
  const desenharPadrao = () => { $("#padraoBox").innerHTML = htmlPadrao(padrao); };
  $("#padraoBox").addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return; const n = +b.dataset.p; if (!padrao.includes(n)) padrao.push(n); desenharPadrao(); });
  $("#limparPadrao").onclick = () => { padrao = []; desenharPadrao(); };

  // busca de cliente
  const sug = $("#sug");
  $("#cnome").addEventListener("input", e => {
    clienteId = ""; $("#cinfo").textContent = "";
    const t = semAcento(e.target.value.trim());
    if (t.length < 2) { sug.innerHTML = ""; return; }
    const l = clientes.filter(c => semAcento(c.nome).includes(t) || (soDig(t) && soDig(c.fone).includes(soDig(t)))).slice(0, 5);
    sug.innerHTML = l.map(c => `<button type="button" class="item" data-cli="${c.id}" style="text-align:left;font:inherit"><div class="meio"><div class="l1">${esc(c.nome)}</div><div class="l2">${esc(fmtFone(c.fone))}</div></div></button>`).join("")
      + (l.length ? "" : `<div class="peq mut">Cliente novo: será cadastrado ao registrar.</div>`);
  });
  sug.addEventListener("click", e => {
    const b = e.target.closest("[data-cli]"); if (!b) return;
    const c = cliPorId(b.dataset.cli); clienteId = c.id;
    $("#cnome").value = c.nome; $("#cfone").value = fmtFone(c.fone); sug.innerHTML = "";
    $("#cinfo").textContent = "Cliente já cadastrado.";
  });

  $("#f").onsubmit = async ev => {
    ev.preventDefault();
    const btn = ev.submitter; if (btn) btn.disabled = true;
    try {
      const nome = $("#cnome").value.trim(), fone = soDig($("#cfone").value);
      // cliente: o escolhido, ou um já cadastrado com o mesmo telefone, ou um novo
      if (!clienteId && fone) clienteId = clientes.find(c => soDig(c.fone) === fone)?.id || "";
      if (!clienteId) {
        const r = await addDoc(colCli, limpo({ nome, fone, criado: agora() }));
        clienteId = r.id;
      } else {
        const c = cliPorId(clienteId);
        if (c && fone && soDig(c.fone) !== fone && !c.fone) await updateDoc(doc(colCli, clienteId), { fone });
      }
      const acess = [...$app.querySelectorAll("[name=ac]:checked")].map(i => i.value)
        .concat($("#acOutros").value.split(",").map(s => s.trim()).filter(Boolean));
      const dados = {
        clienteId, clienteNome: nome, clienteFone: fone,
        tipo: $("#tipo").value, marca: $("#marca").value.trim(), modelo: $("#modelo").value.trim(), cor: $("#cor").value.trim(),
        serie: $("#serie").value.trim(), defeito: $("#defeito").value.trim(), estado: $("#estado").value.trim(),
        senha: $("#senha").value.trim(), padrao, acessorios: acess,
        local: $("#local").value, previsao: $("#previsao").value, entrada: $("#entrada").value || hoje(), obs: $("#obs").value.trim()
      };
      if (os) {
        await salvarOS(os.id, dados);
        toast("OS salva"); trocarPara(`#/os/${os.id}`);
      } else {
        const itens = [];
        if (dados.local === "Domicílio – Itajaí") itens.push({ desc: "Atendimento a domicílio – Itajaí", custo: 0, valor: +cfg.domItajai, tipo: "taxa" });
        if (dados.local === "Domicílio – região") itens.push({ desc: "Atendimento a domicílio – região", custo: 0, valor: +cfg.domRegiao, tipo: "taxa" });
        const n = oss.reduce((m, x) => Math.max(m, +x.num || 0), 0) + 1;
        const r = await addDoc(colOS, limpo({
          ...dados, num: n, status: "recebido", historico: [{ st: "recebido", em: agora() }],
          orcamento: { itens, situacao: "pendente", obs: "" }, criado: agora(), atualizado: agora()
        }));
        toast(`OS ${numOS(n)} registrada`);
        trocarPara(`#/os/${r.id}?nova=1`);
      }
    } catch (e) { falha(e); if (btn) btn.disabled = false; }
  };
}

/* ================= detalhe da OS ================= */
function telaOS(id) {
  const os = osPorId(id);
  if (!os) { $app.innerHTML = topo("OS", "#/os") + `<div class="vazio">OS não encontrada (pode ter sido excluída).</div>` + nav("os"); return; }
  carregarJsPDF().catch(() => {});
  const { total, custo, lucro } = calc(os), o = os.orcamento || { itens: [] };
  const cli = cliPorId(os.clienteId);
  const fone = cli?.fone || os.clienteFone;
  const garantiaAtiva = os.garantiaAte && os.garantiaAte >= hoje();
  const nova = rota().q.get("nova");

  $app.innerHTML = topo(`OS ${numOS(os.num)}`, "#/os") + `
    ${nova ? `<div class="aviso">OS registrada! <a href="${linkWa(fone, textoWa("recebido", os))}" target="_blank" rel="noopener">Avisar o cliente no WhatsApp</a> · <a href="#" data-pdf="entrada">Comprovante de entrada (PDF)</a></div>` : ""}
    <div class="card">
      <div class="entre"><div>${tagSt(os.status)}${recusada(os) ? ` <span class="tag st-peca">${nomeRecusa(os)}</span>` : ""}</div><div class="total">${reais(total)}</div></div>
      <div style="margin-top:12px" class="grade2">
        <div class="dado"><div class="r">Cliente</div><a href="#/clientes/${os.clienteId}" style="color:inherit"><b>${esc(os.clienteNome)}</b></a><div class="peq mut">${esc(fmtFone(fone))}</div></div>
        <div class="dado"><div class="r">Aparelho</div><b>${esc(aparelho(os))}</b>${os.cor ? `<div class="peq mut">${esc(os.cor)}</div>` : ""}${os.serie ? `<div class="peq mut">IMEI/série: ${esc(os.serie)}</div>` : ""}</div>
      </div>
      <div class="dado"><div class="r">Defeito informado</div><div class="longo">${esc(os.defeito)}</div></div>
      ${os.estado ? `<div class="dado"><div class="r">Estado na entrada</div><div class="longo">${esc(os.estado)}</div></div>` : ""}
      <div class="grade2">
        <div class="dado"><div class="r">Acessórios</div>${esc((os.acessorios || []).join(", ") || "Nenhum")}</div>
        <div class="dado"><div class="r">Atendimento</div>${esc(os.local || "Balcão")} · entrada ${dataBR(os.entrada)}${os.previsao ? `<br>Previsão: ${dataBR(os.previsao)}` : ""}</div>
      </div>
      ${os.senha || (os.padrao || []).length ? `<div class="dado"><div class="r">Senha</div>
        <button class="btn peq" id="verSenha">Mostrar senha</button>
        <div id="senhaBox" hidden>${os.senha ? `<div style="margin:6px 0">PIN/senha: <b>${esc(os.senha)}</b></div>` : ""}${(os.padrao || []).length ? htmlPadrao(os.padrao, true) + `<div class="peq mut">Ordem: ${os.padrao.join("-")}</div>` : ""}</div></div>` : ""}
      ${os.status === "entregue" ? `<div class="dado"><div class="r">Entrega</div>${dataBR(os.entregueEm)} · ${esc(os.pagamento?.forma || "")}${os.pagamento?.pago === false ? ` <span class="tag st-aprovacao">A receber</span>` : ""}
        <br>${os.garantiaAte ? `Garantia até <b>${dataBR(os.garantiaAte)}</b> ${garantiaAtiva ? `<span class="tag st-pronto">Ativa</span>` : `<span class="tag">Vencida</span>`}` : "Sem garantia"}</div>` : ""}
      ${os.obs ? `<div class="dado"><div class="r">Observações internas</div><div class="longo">${esc(os.obs)}</div></div>` : ""}
      <div class="acoes"><a class="btn wa" href="${linkWa(fone, textoWa("livre", os))}" target="_blank" rel="noopener">WhatsApp</a>
        ${fone ? `<a class="btn" href="tel:+${foneWa(fone)}">Ligar</a>` : ""}
        <a class="btn" href="#/os/${os.id}/editar">Editar</a></div>
    </div>

    <div class="card"><h3>Status</h3>
      <div class="chips" style="flex-wrap:wrap">${STATUS.map(s => `<button class="chip ${os.status === s.id ? "sel" : ""}" data-st="${s.id}">${esc(s.nome)}</button>`).join("")}</div>
    </div>

    ${guia.cartao(os)}

    ${recusada(os) ? `<div class="card"><h3>Recusa</h3><p style="margin-top:0"><b>${recusaNossa(os) ? `Reparo recusado pela ${esc(cfg.nome)}: ${esc(motivoRecusa(os)[1])}` : "O cliente recusou o reparo"}</b></p>
      ${o.detalheRecusa ? `<p class="longo">${esc(o.detalheRecusa)}</p>` : ""}<p>Cobrança da avaliação: <b>${reais(o.taxaRecusa)}</b></p>
      ${os.status !== "entregue" ? `<button class="btn peq" id="reabrir">Desfazer recusa</button>` : ""}</div>`
    : os.status !== "entregue" ? `<div class="card"><h3>Não vai ser consertado?</h3><div class="lin"><button class="btn perigo" data-recusar="fctech">Recusar reparo</button><button class="btn perigo" data-recusar="cliente">Cliente recusou</button></div>
      <p class="peq mut" style="margin-bottom:0">Recusar reparo é para quando não tem conserto ou não compensa. Nos dois casos, o aparelho fica pronto para devolver.</p></div>` : ""}

    <div class="card"><div class="entre"><h3 style="margin:0">Orçamento</h3>
      ${o.situacao === "aprovado" ? `<span class="tag st-pronto">Aprovado</span>` : o.situacao === "recusado" ? `<span class="tag st-peca">${nomeRecusa(os)}</span>` : `<span class="tag">Pendente</span>`}</div>
      ${(o.itens || []).length ? `<table class="tab" style="margin-top:8px"><tr><th>Item</th><th class="v">Valor</th></tr>
        ${o.itens.map(i => `<tr><td>${esc(i.desc)}${+i.custo ? `<div class="peq mut">custo ${reais(i.custo)}</div>` : ""}</td><td class="v">${reais(i.valor)}</td></tr>`).join("")}
        </table>` : `<p class="mut">Nenhum item ainda.</p>`}
      ${o.obs ? `<p class="peq">${esc(o.obs)}</p>` : ""}
      <div class="entre" style="margin-top:8px"><div class="peq mut">Custo ${reais(custo)} · Lucro <b style="color:var(--texto)">${reais(lucro)}</b></div><div class="total">${reais(total)}</div></div>
      <div class="acoes">
        ${os.status !== "entregue" ? `<a class="btn pri" href="#/os/${os.id}/orcamento">${(o.itens || []).length ? "Editar orçamento" : "Montar orçamento"}</a>` : ""}
        ${(o.itens || []).length && o.situacao === "pendente" && os.status !== "entregue" ? `<button class="btn ok" id="aprovar">Cliente aprovou</button>` : ""}
        ${o.situacao === "aprovado" && os.status !== "entregue" ? `<button class="btn peq" id="reabrir">Voltar para pendente</button>` : ""}
      </div>
    </div>

    <div class="card"><h3>Mensagens no WhatsApp</h3>
      <div class="lin">${TEMPLATES.map(([t, n]) => `<a class="btn peq ${t === os.status ? "wa" : ""}" href="${linkWa(fone, textoWa(t, os))}" target="_blank" rel="noopener">${n}</a>`).join("")}</div>
      ${fone ? "" : `<p class="aviso erro peq">Cliente sem telefone: cadastre o WhatsApp para enviar mensagens.</p>`}
    </div>

    <div class="card"><h3>Documentos em PDF</h3>
      <div class="lin"><button class="btn" data-pdf="entrada">Comprovante de entrada</button>
        <button class="btn" data-pdf="recibo">Recibo e termo de garantia</button></div>
      ${os.status !== "entregue" ? `<p class="peq mut">O recibo e a garantia ficam completos depois de registrar a entrega.</p>` : ""}
    </div>

    ${dobra("os-hist", "Histórico", `${(os.historico || []).length}`, `<div class="historico">
      ${(os.historico || []).slice().reverse().map(h => `<div>${dataHora(h.em)} · ${esc(h.txt || stNome(h.st))}</div>`).join("")}</div>`)}

    <button class="btn perigo" id="excluir">Excluir OS</button>` + nav("os");

  const $ = s => $app.querySelector(s);
  $("#verSenha")?.addEventListener("click", e => { $("#senhaBox").hidden = !$("#senhaBox").hidden; e.target.textContent = $("#senhaBox").hidden ? "Mostrar senha" : "Esconder senha"; });
  $app.querySelectorAll("[data-pdf]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); b.dataset.pdf === "entrada" ? pdfEntrada(os) : pdfRecibo(os); }));
  $app.querySelectorAll("[data-st]").forEach(b => b.onclick = () => trocarStatus(os, b.dataset.st));
  $("#aprovar")?.addEventListener("click", () => aprovar(os));
  $app.querySelectorAll("[data-recusar]").forEach(b => b.onclick = () => recusar(os, b.dataset.recusar));
  $("#reabrir")?.addEventListener("click", async () => {
    try {
      if (recusada(os)) { // volta ao status e à situação de antes da recusa
        const a = o.antesRecusa || {}, st = a.status || "diagnostico";
        await salvarOS(os.id, { "orcamento.situacao": a.situacao || "pendente", "orcamento.taxaRecusa": 0, "orcamento.recusadoPor": "", "orcamento.motivoRecusa": "", "orcamento.detalheRecusa": "", "orcamento.antesRecusa": null, status: st, prontoEm: a.prontoEm || null, historico: [...(os.historico || []), { st, txt: `Recusa desfeita: voltou para ${stNome(st)}`, em: agora() }] });
      } else await salvarOS(os.id, { "orcamento.situacao": "pendente", historico: [...(os.historico || []), { st: os.status, txt: "Orçamento voltou para pendente", em: agora() }] });
    } catch (e) { falha(e); }
  });
  $("#excluir").onclick = () => modal(`<h2>Excluir a OS ${numOS(os.num)}?</h2><p class="mut">Peças do estoque usadas nela voltam para o saldo e as parcelas a receber são apagadas. Isso não pode ser desfeito.</p>
    <div class="acoes"><button class="btn perigo" id="sim">Excluir</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
      m.querySelector("#sim").onclick = async () => { try { await gestao.gravar([{ t: "del", c: "os", id: os.id }, ...gestao.opsDesfazerOS(os.id)]); fecharModal(); toast("OS excluída"); ir("#/os"); } catch (e) { falha(e); } };
    });
}

function perguntarWa(os, tipo, titulo) {
  const fone = cliPorId(os.clienteId)?.fone || os.clienteFone;
  if (!fone) return toast(titulo);
  modal(`<h2>${esc(titulo)}</h2><p class="mut">Avisar o cliente no WhatsApp?</p>
    <div class="acoes"><a class="btn wa" href="${linkWa(fone, textoWa(tipo, os))}" target="_blank" rel="noopener" data-fechar>Enviar mensagem</a>
    <button class="btn" data-fechar>Agora não</button></div>`);
}

async function trocarStatus(os, st, confirmado) {
  if (st === os.status) return;
  if (recusada(os) && ["aprovacao", "peca", "reparo"].includes(st)) return toast(os.status === "entregue" ? "Desfaça a entrega primeiro: toque em Pronto" : "Toque em Desfazer recusa primeiro");
  const desfazer = os.status === "entregue" ? gestao.opsDesfazerOS(os.id) : [];
  if (desfazer.length && !confirmado) return modal(`<h2>Desfazer a entrega?</h2><p class="mut">As peças voltam para o estoque e as parcelas a receber desta OS são apagadas, inclusive as já pagas.</p>
    <div class="acoes"><button class="btn perigo" id="sim">Desfazer entrega</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
    m.querySelector("#sim").onclick = () => { fecharModal(); trocarStatus(os, st, true); };
  });
  if (st === "entregue") return modalEntrega(os);
  if (st === "aprovacao" && !(os.orcamento?.itens || []).length) { toast("Monte o orçamento primeiro"); return ir(`#/os/${os.id}/orcamento`); }
  try {
    const extra = {};
    if (os.status === "entregue") { extra.entregueEm = null; extra.garantiaAte = null; extra.garantiaDias = null; extra.pagamento = null; }
    if (st === "pronto") extra.prontoEm = hoje();
    await gestao.gravar([opStatus(os, st, extra), ...desfazer]);
    const atual = { ...os, status: st, ...extra };
    if (["aprovacao", "peca", "reparo", "pronto"].includes(st)) perguntarWa(atual, st, `Status: ${stNome(st)}`);
    else toast(`Status: ${stNome(st)}`);
  } catch (e) { falha(e); }
}

function aprovar(os) {
  modal(`<h2>Orçamento aprovado</h2><p class="mut">Qual o próximo passo?</p>
    <div class="acoes"><button class="btn" data-prox="peca">Encomendar peça</button><button class="btn pri" data-prox="reparo">Iniciar reparo</button></div>
    <div class="acoes"><button class="btn peq" data-fechar>Cancelar</button></div>`, m => {
    m.querySelectorAll("[data-prox]").forEach(b => b.onclick = async () => {
      try {
        const st = b.dataset.prox;
        const hist = [...(os.historico || []), { st: os.status, txt: "Orçamento aprovado", em: agora() }, { st, em: agora() }];
        await salvarOS(os.id, { "orcamento.situacao": "aprovado", "orcamento.aprovadoEm": hoje(), status: st, historico: hist });
        fecharModal();
        perguntarWa({ ...os, status: st }, st, `Status: ${stNome(st)}`);
      } catch (e) { falha(e); }
    });
  });
}
function recusar(os, por) {
  const nossa = por === "fctech", taxas = (os.orcamento?.itens || []).filter(i => i.tipo === "taxa").reduce((s, i) => s + (+i.valor || 0), 0);
  const avaliacao = +cfg.diagnostico + taxas, oQue = `diagnóstico${taxas ? " + taxa de domicílio" : ""}`;
  modal(`<h2>${nossa ? "Recusar reparo" : "Cliente recusou"}</h2>
    ${nossa ? `<label for="motivo">Motivo</label><select id="motivo">${MOTIVOS_RECUSA.map(([id, n]) => `<option value="${id}">${n}</option>`).join("")}</select>` : ""}
    <label for="detalhe">Detalhe (opcional, só aparece aqui na OS)</label><input id="detalhe" placeholder="${nossa ? "Ex.: placa oxidada" : "Ex.: achou caro"}">
    <label for="taxa">Valor a cobrar pela avaliação</label><input id="taxa" inputmode="decimal" value="${nossa ? 0 : valIn(avaliacao)}">
    <p class="peq mut">${nossa ? `Começa em 0. Se for cobrar o ${oQue}, são ${reais(avaliacao)}.` : `É o ${oQue}. Coloque 0 para não cobrar.`}</p>
    <div class="acoes"><button class="btn pri" id="ok">Confirmar</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
    m.querySelector("#ok").onclick = async ev => {
      ev.target.disabled = true;
      try {
        const d = { situacao: "recusado", taxaRecusa: Math.max(0, numIn(m.querySelector("#taxa").value)), recusadoPor: por, motivoRecusa: nossa ? m.querySelector("#motivo").value : "", detalheRecusa: m.querySelector("#detalhe").value.trim(),
          antesRecusa: { status: os.status, situacao: os.orcamento?.situacao || "pendente", prontoEm: os.prontoEm || "" } };
        const atual = { ...os, status: "pronto", orcamento: { ...os.orcamento, ...d } };
        const txt = nossa ? `Reparo recusado: ${motivoRecusa(atual)[1]}` : "Cliente recusou o reparo";
        const hist = [...(os.historico || []), { st: os.status, txt, em: agora() }, { st: "pronto", em: agora() }];
        await salvarOS(os.id, { ...Object.fromEntries(Object.entries(d).map(([c, v]) => ["orcamento." + c, v])), status: "pronto", prontoEm: hoje(), historico: hist });
        fecharModal();
        perguntarWa(atual, "pronto", "Pronto para devolver");
      } catch (e) { ev.target.disabled = false; falha(e); }
    };
  });
}

function modalEntrega(os) {
  const { total } = calc(os);
  const recusado = os.orcamento?.situacao === "recusado";
  modal(`<h2>Entregar OS ${numOS(os.num)}</h2>
    <div class="grade2">
      <div><label for="data">Data da entrega</label><input id="data" type="date" value="${hoje()}"></div>
      <div><label for="forma">Pagamento</label><select id="forma">${PAGAMENTOS.map(p => `<option>${p}</option>`).join("")}</select></div>
      <div><label for="valor">Valor (recebido ou a receber)</label><input id="valor" inputmode="decimal" value="${valIn(total)}"></div>
      <div><label for="dias">Garantia (dias)</label><input id="dias" inputmode="numeric" value="${recusado ? 0 : garantiaPadrao(os)}"></div>
    </div>
    <div id="fiado" hidden>${gestao.htmlParcelas()}</div>
    <p class="peq mut">Total da OS: ${reais(total)}. Com garantia 0, não sai termo de garantia.</p>
    <div class="acoes"><button class="btn ok" id="ok">Confirmar entrega</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
    m.querySelector("#forma").onchange = e => { m.querySelector("#fiado").hidden = !e.target.value.startsWith("A receber"); };
    m.querySelector("#ok").onclick = async () => {
      try {
        const data = m.querySelector("#data").value || hoje(), dias = Math.max(0, parseInt(m.querySelector("#dias").value) || 0);
        const forma = m.querySelector("#forma").value, valor = numIn(m.querySelector("#valor").value);
        const extra = {
          entregueEm: data, garantiaDias: dias, garantiaAte: dias ? somaDias(data, dias) : null,
          pagamento: { forma, valor, pago: !forma.startsWith("A receber") }
        };
        const parcelas = extra.pagamento.pago || valor <= 0 ? [] : gestao.lerParcelas(m, valor, data);
        if (parcelas.length && parcelas.every(p => p.pago)) extra.pagamento.pago = true;
        await gestao.gravar([opStatus(os, "entregue", extra), ...gestao.opsEntregaOS(os, data, valor, parcelas)]);
        const atual = { ...os, status: "entregue", ...extra };
        const fone = cliPorId(os.clienteId)?.fone || os.clienteFone;
        modal(`<h2>Entregue!</h2>${dias ? `<p>Garantia até <b>${dataBR(extra.garantiaAte)}</b>.</p>` : ""}
          <div class="acoes" style="flex-direction:column">
            <button class="btn pri bloco" id="pdf">Recibo e termo de garantia (PDF)</button>
            ${fone ? `<a class="btn wa bloco" href="${linkWa(fone, textoWa("entregue", atual))}" target="_blank" rel="noopener">Mensagem de agradecimento e garantia</a>` : ""}
            <button class="btn bloco" data-fechar>Fechar</button></div>`, m2 => {
          m2.querySelector("#pdf").onclick = () => pdfRecibo(atual);
        });
      } catch (e) { falha(e); }
    };
  });
}

/* ================= orçamento ================= */
function telaOrcamento(id) {
  const os = osPorId(id);
  if (!os) return ir("#/os");
  if (os.status === "entregue") return trocarPara(`#/os/${os.id}`); // depois da entrega, o orçamento já deu baixa no estoque
  editando = true;
  let itens = limpo(os.orcamento?.itens || []);
  const margem = (+cfg.margem || 0) / 100;

  $app.innerHTML = topo(`Orçamento ${numOS(os.num)}`, `#/os/${os.id}`) + `
    <div class="card"><div class="mut peq">${esc(os.clienteNome)} · ${esc(aparelho(os))}</div><div>${esc(os.defeito)}</div></div>
    <div class="card"><h3>Adicionar</h3>
      <div class="lin">
        <button class="btn" id="addServ">Serviço da tabela</button>
        <button class="btn" id="addEst">Peça do estoque</button>
        <button class="btn" id="addPeca">Outra peça</button>
        <button class="btn" id="addMao">Mão de obra</button>
        <button class="btn" id="addTaxa">Taxa de domicílio</button>
        <button class="btn" id="addLivre">Item livre</button>
        <button class="btn" id="addDesc">Desconto</button>
      </div>
      <p class="peq mut">Peça: o preço ao cliente sai do custo + ${cfg.margem}% de margem (dá para mudar). Mão de obra: ${reais(cfg.horaTecnica)} por hora. A peça do estoque dá baixa sozinha quando a OS é entregue; para usar duas iguais, adicione duas vezes.</p>
    </div>
    <div class="card"><h3>Itens</h3><div id="itens"></div>
      <div class="entre" style="margin-top:10px"><div class="peq mut" id="resumo"></div><div class="total" id="total"></div></div>
      <button class="btn peq" id="arred" style="margin-top:8px">Arredondar total para cima (dezena)</button>
    </div>
    <div class="card"><label for="oobs" style="margin-top:0">Observação para o cliente (prazo, peça original/paralela…)</label>
      <textarea id="oobs">${esc(os.orcamento?.obs || "")}</textarea></div>
    <div class="acoes"><button class="btn pri" id="salvar">Salvar orçamento</button>
      <button class="btn wa" id="salvarEnviar">Salvar e enviar no WhatsApp</button></div>`;

  const $ = s => $app.querySelector(s);
  const totais = () => {
    const t = itens.reduce((s, i) => s + (+i.valor || 0), 0), c = itens.reduce((s, i) => s + (+i.custo || 0), 0);
    $("#total").textContent = reais(t); $("#resumo").innerHTML = `Custo ${reais(c)} · Lucro <b>${reais(t - c)}</b>`;
  };
  const desenhar = () => {
    $("#itens").innerHTML = itens.length ? itens.map((i, k) => `
      <div style="border-bottom:1px solid var(--linha);padding:8px 0">
        <div class="lin"><input data-k="${k}" data-c="desc" value="${esc(i.desc)}" style="flex:1;min-width:180px">
          <button class="btn peq perigo" data-rem="${k}" aria-label="Remover">✕</button></div>
        <div class="grade2" style="grid-template-columns:1fr 1fr;margin-top:6px">
          <div><label style="margin-top:0">Custo (peça)</label><input data-k="${k}" data-c="custo" inputmode="decimal" value="${valIn(i.custo)}"></div>
          <div><label style="margin-top:0">Valor ao cliente</label><input data-k="${k}" data-c="valor" inputmode="decimal" value="${valIn(i.valor)}"></div>
        </div></div>`).join("") : `<p class="mut">Adicione serviços, peças ou mão de obra.</p>`;
    totais();
  };
  $("#itens").addEventListener("input", e => {
    const el = e.target, k = +el.dataset.k, c = el.dataset.c; if (!c) return;
    if (c === "desc") itens[k].desc = el.value;
    else {
      itens[k][c] = numIn(el.value);
      // peça: ao mudar o custo, recalcula o valor com a margem
      if (c === "custo" && itens[k].tipo === "peca") { itens[k].valor = Math.ceil(itens[k].custo * (1 + margem)); const v = $app.querySelector(`[data-k="${k}"][data-c="valor"]`); if (v) v.value = valIn(itens[k].valor); }
    }
    totais();
  });
  $("#itens").addEventListener("click", e => { const b = e.target.closest("[data-rem]"); if (!b) return; itens.splice(+b.dataset.rem, 1); desenhar(); });

  const adicionar = it => { itens.push(it); desenhar(); fecharModal(); };
  $("#addServ").onclick = () => modal(`<h2>Serviços da tabela</h2><div class="lista">${(cfg.servicos || []).map((s, k) => `
      <button class="item" data-s="${k}" style="text-align:left;font:inherit"><div class="meio"><div class="l1">${esc(s.nome)}</div>
      <div class="l2">mão de obra ${reais(s.mao)} + peça ${reais(s.custo)} · garantia ${s.garantia || cfg.garantiaDias} dias</div></div><b>${reais(precoServico(s))}</b></button>`).join("") || `<p class="mut">Cadastre serviços em Ajustes.</p>`}</div>
      <p class="peq mut">O custo da peça é o da tabela: ajuste depois para o valor real.</p>
      <div class="acoes"><button class="btn" data-fechar>Fechar</button></div>`, m => {
    m.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { const s = cfg.servicos[+b.dataset.s]; adicionar({ desc: s.nome, custo: +s.custo || 0, valor: precoServico(s), garantia: +s.garantia || +cfg.garantiaDias, tipo: "servico" }); });
  });
  $("#addPeca").onclick = () => modal(`<h2>Peça</h2><label for="d">Descrição</label><input id="d" placeholder="Ex.: Tela Galaxy A32 OLED">
      <label for="c">Custo da peça</label><input id="c" inputmode="decimal" placeholder="0,00">
      <p class="peq mut" id="pv"></p>
      <div class="acoes"><button class="btn pri" id="ok">Adicionar</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
    const pv = () => m.querySelector("#pv").textContent = "Preço ao cliente: " + reais(Math.ceil(numIn(m.querySelector("#c").value) * (1 + margem)));
    m.querySelector("#c").oninput = pv; pv(); m.querySelector("#d").focus();
    m.querySelector("#ok").onclick = () => { const c = numIn(m.querySelector("#c").value); adicionar({ desc: m.querySelector("#d").value.trim() || "Peça", custo: c, valor: Math.ceil(c * (1 + margem)), tipo: "peca" }); };
  });
  $("#addEst").onclick = () => gestao.escolherPeca((p, e) => {
    const c = Math.round(e.medio * 100) / 100;
    adicionar({ desc: gestao.nomeCap(p), custo: c, valor: Math.ceil(c * (1 + margem)), tipo: "peca", produtoId: p.id });
  });
  $("#addMao").onclick = () => modal(`<h2>Mão de obra</h2><label for="d">Descrição</label><input id="d" value="Mão de obra">
      <label for="h">Horas</label>${campoQtd(`id="h"`, 1, { min: 0.5, passo: 0.5 })}
      <p class="peq mut" id="pv"></p>
      <div class="acoes"><button class="btn pri" id="ok">Adicionar</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
    const pv = () => m.querySelector("#pv").textContent = reais(numIn(m.querySelector("#h").value) * cfg.horaTecnica);
    m.querySelector("#h").oninput = pv; pv();
    m.querySelector("#ok").onclick = () => adicionar({ desc: m.querySelector("#d").value.trim() || "Mão de obra", custo: 0, valor: Math.round(numIn(m.querySelector("#h").value) * cfg.horaTecnica * 100) / 100, tipo: "mao" });
  });
  $("#addTaxa").onclick = () => modal(`<h2>Taxa de domicílio</h2><div class="acoes" style="flex-direction:column">
      <button class="btn bloco" data-t="i">Itajaí – ${reais(cfg.domItajai)}</button><button class="btn bloco" data-t="r">Região – ${reais(cfg.domRegiao)}</button>
      <button class="btn bloco" data-fechar>Cancelar</button></div>`, m => {
    m.querySelectorAll("[data-t]").forEach(b => b.onclick = () => adicionar(b.dataset.t === "i"
      ? { desc: "Atendimento a domicílio – Itajaí", custo: 0, valor: +cfg.domItajai, tipo: "taxa" }
      : { desc: "Atendimento a domicílio – região", custo: 0, valor: +cfg.domRegiao, tipo: "taxa" }));
  });
  $("#addLivre").onclick = () => adicionar({ desc: "", custo: 0, valor: 0, tipo: "livre" });
  $("#addDesc").onclick = () => modal(`<h2>Desconto</h2><label for="v">Valor do desconto</label><input id="v" inputmode="decimal" placeholder="0,00">
      <div class="acoes"><button class="btn pri" id="ok">Adicionar</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
    m.querySelector("#ok").onclick = () => adicionar({ desc: "Desconto", custo: 0, valor: -Math.abs(numIn(m.querySelector("#v").value)), tipo: "desconto" });
  });
  $("#arred").onclick = () => {
    const t = itens.reduce((s, i) => s + (+i.valor || 0), 0), dif = ceil10(t) - t;
    if (dif <= 0.001) return toast("O total já está em dezena");
    const alvo = itens.find(i => i.tipo === "servico" || i.tipo === "mao") || itens.find(i => i.tipo !== "desconto");
    if (!alvo) return;
    alvo.valor = Math.round(((+alvo.valor || 0) + dif) * 100) / 100; desenhar();
  };

  const salvar = async () => {
    const lista = itens.filter(i => i.desc.trim() || +i.valor).map(i => ({ ...i, desc: i.desc.trim() || "Item" }));
    const hist = [...(os.historico || []), { st: os.status, txt: "Orçamento atualizado", em: agora() }];
    await salvarOS(os.id, { "orcamento.itens": lista, "orcamento.obs": $("#oobs").value.trim(), historico: hist });
    return { ...os, historico: hist, orcamento: { ...os.orcamento, itens: lista, obs: $("#oobs").value.trim() } };
  };
  $("#salvar").onclick = async () => { try { await salvar(); toast("Orçamento salvo"); trocarPara(`#/os/${os.id}`); } catch (e) { falha(e); } };
  $("#salvarEnviar").onclick = async () => {
    const fone = cliPorId(os.clienteId)?.fone || os.clienteFone;
    if (!fone) return toast("Cliente sem WhatsApp cadastrado");
    const w = window.open("about:blank", "_blank"); // abre já no toque (o celular bloqueia janelas abertas depois)
    try {
      const atual = await salvar();
      if (["recebido", "diagnostico"].includes(os.status)) await mudarStatus(atual, "aprovacao");
      const url = linkWa(fone, textoWa("aprovacao", atual));
      if (w) w.location.href = url; else location.href = url;
      trocarPara(`#/os/${os.id}`);
    } catch (e) { w?.close(); falha(e); }
  };
  desenhar();
}

/* ================= clientes ================= */
function telaClientes() {
  let busca = "";
  const desenhar = () => {
    const t = semAcento(busca), d = soDig(busca);
    const l = clientes.filter(c => !t || semAcento(c.nome).includes(t) || (d && soDig(c.fone).includes(d)));
    $app.querySelector("#lista").innerHTML = l.map(c => {
      const n = oss.filter(o => o.clienteId === c.id).length;
      return `<a class="item" href="#/clientes/${c.id}"><div class="meio"><div class="l1">${esc(c.nome)}</div><div class="l2">${esc(fmtFone(c.fone)) || "sem telefone"}</div></div><span class="mut peq">${n} OS</span></a>`;
    }).join("") || `<div class="vazio">${clientes.length ? "Nenhum cliente encontrado." : "Nenhum cliente ainda. Eles são cadastrados ao registrar uma OS, ou pelo +."}</div>`;
  };
  $app.innerHTML = topo(`Clientes (${clientes.length})`, "#/mais") + `
    <input class="busca" id="busca" type="search" placeholder="Buscar por nome ou telefone">
    <div class="lista" id="lista"></div>
    <button class="fab" onclick="location.hash='#/clientes/novo'" aria-label="Novo cliente">+</button>` + nav("clientes");
  $app.querySelector("#busca").oninput = e => { busca = e.target.value; desenhar(); };
  desenhar();
}
function telaCliente(id) {
  const c = cliPorId(id);
  if (!c) { $app.innerHTML = topo("Cliente", "#/clientes") + `<div class="vazio">Cliente não encontrado.</div>` + nav("clientes"); return; }
  const lista = osDoCliente(id);
  const gasto = lista.filter(o => o.status === "entregue").reduce((s, o) => s + calc(o).total, 0);
  $app.innerHTML = topo(esc(c.nome), "#/clientes") + `
    <div class="card">
      <div class="dado"><div class="r">WhatsApp</div>${esc(fmtFone(c.fone)) || "-"}</div>
      ${c.documento ? `<div class="dado"><div class="r">CPF/CNPJ</div>${esc(c.documento)}</div>` : ""}
      ${c.email ? `<div class="dado"><div class="r">E-mail</div>${esc(c.email)}</div>` : ""}
      ${c.endereco ? `<div class="dado"><div class="r">Endereço</div>${esc(c.endereco)} <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.endereco)}" target="_blank" rel="noopener">mapa</a></div>` : ""}
      ${c.obs ? `<div class="dado"><div class="r">Observações</div><div class="longo">${esc(c.obs)}</div></div>` : ""}
      <div class="dado"><div class="r">Já gastou (OS entregues)</div><b>${reais(gasto)}</b></div>
      <div class="acoes">
        ${c.fone ? `<a class="btn wa" href="${linkWa(c.fone, `Olá, ${primeiroNome(c.nome)}! `)}" target="_blank" rel="noopener">WhatsApp</a><a class="btn" href="tel:+${foneWa(c.fone)}">Ligar</a>` : ""}
        <a class="btn" href="#/clientes/${c.id}/editar">Editar</a>
        <a class="btn pri" href="#/os/nova?cli=${c.id}">Nova OS</a>
      </div>
    </div>
    <h3>Ordens de serviço (${lista.length})</h3>
    <div class="lista">${lista.map(itemOS).join("") || `<div class="vazio">Nenhuma OS.</div>`}</div>
    ${lista.length ? "" : `<button class="btn perigo" id="excluir" style="margin-top:14px">Excluir cliente</button>`}` + nav("clientes");
  $app.querySelector("#excluir")?.addEventListener("click", () => modal(`<h2>Excluir ${esc(c.nome)}?</h2>
    <div class="acoes"><button class="btn perigo" id="sim">Excluir</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
    m.querySelector("#sim").onclick = async () => { try { await deleteDoc(doc(colCli, c.id)); fecharModal(); ir("#/clientes"); } catch (e) { falha(e); } };
  }));
}
function telaFormCliente(id) {
  const c = id ? cliPorId(id) : {};
  if (id && !c) return ir("#/clientes");
  editando = true;
  $app.innerHTML = topo(id ? "Editar cliente" : "Novo cliente", id ? `#/clientes/${id}` : "#/clientes") + `
    <form id="f" class="card" autocomplete="off">
      <label for="nome">Nome</label><input id="nome" required value="${esc(c.nome || "")}">
      <label for="fone">WhatsApp</label><input id="fone" type="tel" inputmode="tel" value="${esc(fmtFone(c.fone || ""))}">
      <div class="grade2">
        <div><label for="documento">CPF/CNPJ (opcional)</label><input id="documento" value="${esc(c.documento || "")}"></div>
        <div><label for="email">E-mail (opcional)</label><input id="email" type="email" value="${esc(c.email || "")}"></div>
      </div>
      <label for="endereco">Endereço (para domicílio)</label><input id="endereco" value="${esc(c.endereco || "")}">
      <label for="obs">Observações</label><textarea id="obs">${esc(c.obs || "")}</textarea>
      <button class="btn pri bloco" type="submit" style="margin-top:14px">Salvar</button>
    </form>`;
  $app.querySelector("#f").onsubmit = async ev => {
    ev.preventDefault();
    const v = k => $app.querySelector("#" + k).value.trim();
    const dados = { nome: v("nome"), fone: soDig(v("fone")), documento: v("documento"), email: v("email"), endereco: v("endereco"), obs: v("obs") };
    const dup = dados.fone && clientes.find(x => x.id !== id && soDig(x.fone) === dados.fone);
    if (dup && !confirm(`Já existe um cliente com este telefone (${dup.nome}). Salvar mesmo assim?`)) return;
    try {
      if (id) {
        await updateDoc(doc(colCli, id), limpo(dados));
        // mantém o nome e o telefone atualizados nas OS deste cliente
        for (const o of oss.filter(x => x.clienteId === id && (x.clienteNome !== dados.nome || x.clienteFone !== dados.fone)))
          await updateDoc(doc(colOS, o.id), { clienteNome: dados.nome, clienteFone: dados.fone });
        trocarPara(`#/clientes/${id}`);
      } else {
        const r = await addDoc(colCli, limpo({ ...dados, criado: agora() }));
        trocarPara(`#/clientes/${r.id}`);
      }
      toast("Cliente salvo");
    } catch (e) { falha(e); }
  };
}

/* ================= ajustes ================= */
function telaAjustes() {
  editando = true;
  let servs = limpo(cfg.servicos || []);
  const campo = (id, rot, tipo = "text", extra = "") => `<div><label for="${id}">${rot}</label><input id="${id}" ${tipo === "num" ? 'inputmode="decimal"' : `type="${tipo}"`} value="${esc(tipo === "num" ? valIn(cfg[id]) : cfg[id] ?? "")}" ${extra}></div>`;
  $app.innerHTML = topo("Ajustes", "#/mais") + `
    <div class="card"><h3>Empresa</h3><div class="grade2">
      ${campo("nome", "Nome")}${campo("fone", "WhatsApp")}${campo("cidade", "Cidade")}${campo("documento", "CPF/CNPJ (sai nos PDFs)")}</div>
      ${campo("endereco", "Endereço (sai nos PDFs, opcional)")}</div>
    <div class="card"><h3>Preços</h3><div class="grade2">
      ${campo("horaTecnica", "Hora técnica (R$)", "num")}${campo("margem", "Margem sobre peças (%)", "num")}
      ${campo("margemPC", "Margem dos PCs montados (%)", "num")}
      ${campo("diagnostico", "Diagnóstico (R$)", "num")}${campo("garantiaDias", "Garantia padrão (dias)", "num")}
      ${campo("domItajai", "Domicílio – Itajaí (R$)", "num")}${campo("domRegiao", "Domicílio – região (R$)", "num")}
      ${campo("validadeOrc", "Validade do orçamento (dias)", "num")}</div></div>
    ${dobra("aj-serv", "Tabela de serviços", `${servs.length}`, `
      <p class="peq mut">Preço ao cliente = mão de obra + custo da peça com a margem, arredondado para cima na dezena.</p>
      <div id="servs"></div><button class="btn" id="addS" style="margin-top:8px">+ Serviço</button>`)}
    ${dobra("aj-textos", "Textos dos PDFs", "", `
      <label for="condicoesEntrada">Condições do comprovante de entrada ({diagnostico} vira o valor do diagnóstico)</label>
      <textarea id="condicoesEntrada" style="min-height:150px">${esc(cfg.condicoesEntrada)}</textarea>
      <label for="termoGarantia">Termo de garantia</label>
      <textarea id="termoGarantia" style="min-height:200px">${esc(cfg.termoGarantia)}</textarea>`)}
    <button class="btn pri bloco" id="salvar">Salvar ajustes</button>
    <div class="card" style="margin-top:14px"><h3>App</h3>
      <p class="peq">Conectado como <b>${esc(user.email)}</b> · versão ${VERSAO}</p>
      <div class="lin">
        <button class="btn" id="instalar" ${pedidoInstalar ? "" : "hidden"}>Instalar o app</button>
        <button class="btn" id="backup">Baixar cópia de segurança</button>
        <button class="btn perigo" id="sair">Sair</button></div>
      <p class="peq mut" id="dicaInst">${pedidoInstalar ? "" : "Para instalar: no Chrome do celular, menu ⋮ → Instalar app / Adicionar à tela inicial. No iPhone: Compartilhar → Adicionar à Tela de Início."}</p>
    </div>` + nav("ajustes");

  const $ = s => $app.querySelector(s);
  const desenharServs = () => {
    $("#servs").innerHTML = servs.map((s, k) => `<div style="border-bottom:1px solid var(--linha);padding:8px 0">
      <div class="lin"><input data-k="${k}" data-c="nome" value="${esc(s.nome)}" style="flex:1;min-width:180px" placeholder="Nome do serviço"><button class="btn peq perigo" data-rem="${k}">✕</button></div>
      <div class="grade2" style="grid-template-columns:repeat(3,1fr);margin-top:6px">
        <div><label style="margin-top:0">Mão de obra</label><input data-k="${k}" data-c="mao" inputmode="decimal" value="${valIn(s.mao)}"></div>
        <div><label style="margin-top:0">Peça (custo)</label><input data-k="${k}" data-c="custo" inputmode="decimal" value="${valIn(s.custo)}"></div>
        <div><label style="margin-top:0">Garantia (dias)</label><input data-k="${k}" data-c="garantia" inputmode="numeric" value="${s.garantia || ""}"></div>
      </div><div class="peq mut" data-preco="${k}">Preço: ${reais(precoServico(s))}</div></div>`).join("");
  };
  $("#servs").addEventListener("input", e => {
    const el = e.target, k = +el.dataset.k, c = el.dataset.c; if (!c) return;
    servs[k][c] = c === "nome" ? el.value : numIn(el.value);
    const p = $app.querySelector(`[data-preco="${k}"]`); if (p) p.textContent = "Preço: " + reais(precoServico(servs[k]));
  });
  $("#servs").addEventListener("click", e => { const b = e.target.closest("[data-rem]"); if (b) { servs.splice(+b.dataset.rem, 1); desenharServs(); } });
  $("#addS").onclick = () => { servs.push({ nome: "", mao: cfg.horaTecnica, custo: 0, garantia: cfg.garantiaDias }); desenharServs(); };
  desenharServs();

  $("#salvar").onclick = async () => {
    const novo = { ...cfg };
    ["nome", "fone", "cidade", "documento", "endereco"].forEach(k => novo[k] = $("#" + k).value.trim());
    ["horaTecnica", "margem", "margemPC", "diagnostico", "garantiaDias", "domItajai", "domRegiao", "validadeOrc"].forEach(k => novo[k] = numIn($("#" + k).value));
    novo.condicoesEntrada = $("#condicoesEntrada").value; novo.termoGarantia = $("#termoGarantia").value;
    novo.servicos = servs.filter(s => s.nome.trim()).map(s => ({ nome: s.nome.trim(), mao: +s.mao || 0, custo: +s.custo || 0, garantia: +s.garantia || +novo.garantiaDias }));
    try { await setDoc(base, { cfg: limpo(novo) }, { merge: true }); cfg = novo; toast("Ajustes salvos"); }
    catch (e) { falha(e); }
  };
  $("#sair").onclick = async () => { parar.forEach(f => f()); parar = []; await signOut(auth); };
  $("#instalar").onclick = async () => { if (!pedidoInstalar) return; pedidoInstalar.prompt(); await pedidoInstalar.userChoice.catch(() => {}); pedidoInstalar = null; $("#instalar").hidden = true; };
  $("#backup").onclick = () => {
    const blob = new Blob([JSON.stringify({ versao: VERSAO, geradoEm: new Date().toISOString(), cfg, clientes, os: oss, ...gestao.D }, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `fc-tech-backup-${hoje()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
}

/* ================= PDFs (jsPDF) ================= */
let jsPDFpromessa = null;
function carregarJsPDF() {
  if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
  if (!jsPDFpromessa) jsPDFpromessa = new Promise((ok, erro) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
    s.onload = () => ok(window.jspdf.jsPDF);
    s.onerror = () => { jsPDFpromessa = null; erro(new Error("Não foi possível carregar o gerador de PDF (sem internet?)")); };
    document.head.appendChild(s);
  });
  return jsPDFpromessa;
}

// Prepara uma imagem para o PDF: pinta o fundo e aplica a transparência. Se falhar, devolve null e o PDF sai sem ela.
const imagensPDF = {};
function imagemPDF(src, fundo, opacidade = 1) {
  return imagensPDF[src] ??= new Promise(ok => {
    const falhou = () => { delete imagensPDF[src]; ok(null); };
    const im = new Image();
    im.onload = () => {
      try {
        const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
        const x = c.getContext("2d");
        x.fillStyle = fundo; x.fillRect(0, 0, c.width, c.height);
        x.globalAlpha = opacidade; x.drawImage(im, 0, 0);
        ok({ dados: c.toDataURL("image/jpeg", 0.95), prop: c.height / c.width });
      } catch { falhou(); }
    };
    im.onerror = falhou;
    im.src = src;
  });
}
// Monta um PDF A4 com cabeçalho da marca e uma função "escrever" que quebra páginas sozinha.
async function novoPDF(titulo, subtitulo) {
  const [jsPDF, logo, marca] = await Promise.all([carregarJsPDF(), imagemPDF("imagens/logo.png", "#000000"), imagemPDF("imagens/marca-dagua.png", "#ffffff", 0.08)]);
  const d = new jsPDF({ unit: "mm", format: "a4" });
  const L = 15, R = 195, W = R - L;
  const cabecalho = () => {
    if (marca) { const w = 140, h = w * marca.prop; d.addImage(marca.dados, "JPEG", (210 - w) / 2, 155 - h / 2, w, h, "marca"); }
    d.setFillColor(0, 0, 0); d.rect(0, 0, 210, 28, "F");
    if (logo) { const w = 72, h = w * logo.prop; d.addImage(logo.dados, "JPEG", L, 14 - h / 2, w, h, "logo"); }
    else {
      d.setFont("helvetica", "bold"); d.setFontSize(22);
      d.setTextColor(255, 255, 255); d.text("FC", L, 18);
      d.setTextColor(26, 109, 255); d.text("TECH", L + d.getTextWidth("FC "), 18);
    }
    d.setFont("helvetica", "normal"); d.setFontSize(9); d.setTextColor(220, 225, 235);
    const info = [cfg.nome !== "FC TECH" ? cfg.nome : logo ? "" : "Assistência técnica", `WhatsApp ${cfg.fone}`, [cfg.endereco, cfg.cidade].filter(Boolean).join(" · "), cfg.documento ? "CPF/CNPJ " + cfg.documento : ""].filter(Boolean);
    info.forEach((t, i) => d.text(t, R, 9 + i * 4.2, { align: "right" }));
    d.setTextColor(20, 20, 20);
  };
  cabecalho();
  let y = 38;
  d.setFont("helvetica", "bold"); d.setFontSize(15); d.text(titulo, L, y);
  if (subtitulo) { d.setFont("helvetica", "normal"); d.setFontSize(10); d.setTextColor(90, 90, 90); d.text(subtitulo, R, y, { align: "right" }); d.setTextColor(20, 20, 20); }
  y += 8;
  const quebra = h => { if (y + h > 282) { d.addPage(); cabecalho(); y = 38; } };
  const api = {
    d, L, R, W,
    get y() { return y; }, set y(v) { y = v; },
    quebra,
    secao(t) { quebra(12); y += 3; d.setFillColor(235, 241, 255); d.rect(L, y - 4.5, W, 7, "F"); d.setFont("helvetica", "bold"); d.setFontSize(10.5); d.setTextColor(15, 60, 160); d.text(t.toUpperCase(), L + 2, y); d.setTextColor(20, 20, 20); y += 7; },
    texto(t, { tam = 10, neg = false, x = L, larg = W, cor } = {}) {
      d.setFont("helvetica", neg ? "bold" : "normal"); d.setFontSize(tam); if (cor) d.setTextColor(...cor);
      for (const par of String(t ?? "").split("\n")) {
        const linhas = d.splitTextToSize(par || " ", larg);
        for (const ln of linhas) { quebra(tam * 0.45); d.text(ln, x, y); y += tam * 0.45; }
      }
      d.setTextColor(20, 20, 20); y += 1;
    },
    par(rot, val) { // rótulo: valor numa linha
      quebra(6); d.setFont("helvetica", "bold"); d.setFontSize(10); d.text(rot + ":", L, y);
      const w = d.getTextWidth(rot + ": ");
      d.setFont("helvetica", "normal");
      const linhas = d.splitTextToSize(String(val || "-"), W - w);
      linhas.forEach((ln, i) => { if (i) { quebra(5); } d.text(ln, L + w, y); y += 4.6; });
    },
    assinaturas(a, b) {
      quebra(28); y += 18;
      d.setDrawColor(120); d.line(L, y, L + 80, y); d.line(R - 80, y, R, y);
      d.setFontSize(9); d.setFont("helvetica", "normal"); d.text(a, L + 40, y + 4.5, { align: "center" }); d.text(b, R - 40, y + 4.5, { align: "center" });
      y += 10;
    }
  };
  return api;
}
async function entregarPDF(d, nome) {
  const blob = d.output("blob");
  const arq = new File([blob], nome, { type: "application/pdf" });
  if (navigator.canShare?.({ files: [arq] })) {
    try { await navigator.share({ files: [arq], title: nome }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  d.save(nome);
}

async function pdfEntrada(os) {
  try {
    toast("Gerando PDF…");
    const p = await novoPDF(`Ordem de serviço ${numOS(os.num)}`, `Entrada: ${dataBR(os.entrada)}`);
    const cli = cliPorId(os.clienteId) || {};
    p.secao("Cliente");
    p.par("Nome", os.clienteNome); p.par("WhatsApp", fmtFone(cli.fone || os.clienteFone));
    if (cli.documento) p.par("CPF/CNPJ", cli.documento);
    if (cli.endereco) p.par("Endereço", cli.endereco);
    p.secao("Aparelho");
    p.par("Aparelho", aparelho(os)); if (os.cor) p.par("Cor", os.cor); if (os.serie) p.par("IMEI / nº de série", os.serie);
    p.par("Acessórios deixados", (os.acessorios || []).join(", ") || "Nenhum");
    p.par("Defeito informado", os.defeito);
    p.par("Estado na entrada", os.estado || "Sem observações");
    p.par("Atendimento", os.local || "Balcão");
    if (os.previsao) p.par("Previsão de entrega", dataBR(os.previsao));
    p.par("Senha informada", os.senha || (os.padrao || []).length ? "Sim (guardada com sigilo)" : "Não");
    if ((os.orcamento?.itens || []).length && os.orcamento.situacao !== "recusado") {
      p.secao("Orçamento"); os.orcamento.itens.forEach(i => p.par(i.desc, reais(i.valor))); p.texto(`Total: ${reais(calc(os).total)}`, { neg: true, tam: 11 });
    }
    p.secao("Condições");
    p.texto(String(cfg.condicoesEntrada || "").replaceAll("{diagnostico}", reais(cfg.diagnostico)), { tam: 9 });
    p.assinaturas("Cliente", cfg.nome);
    await entregarPDF(p.d, `OS ${String(os.num).padStart(4, "0")} - entrada - ${os.clienteNome}.pdf`.replace(/[\\/:*?"<>|]/g, ""));
  } catch (e) { falha(e); }
}

async function pdfRecibo(os) {
  try {
    toast("Gerando PDF…");
    const { total } = calc(os), recusado = os.orcamento?.situacao === "recusado";
    const pago = os.pagamento?.valor ?? total;
    const cli = cliPorId(os.clienteId) || {};
    const p = await novoPDF(`${recusado && !(+pago) ? "Devolução" : "Recibo"} – OS ${numOS(os.num)}`, os.entregueEm ? `Entrega: ${dataBR(os.entregueEm)}` : "");
    const semCobrar = recusado && !(+pago);
    if (semCobrar) p.texto(`Aparelho ${aparelho(os)}${os.serie ? ` (IMEI/série ${os.serie})` : ""} devolvido a ${os.clienteNome}${cli.documento ? `, CPF/CNPJ ${cli.documento},` : ""} sem reparo e sem cobrança.`, { tam: 10.5 });
    else p.texto(`Recebi de ${os.clienteNome}${cli.documento ? `, CPF/CNPJ ${cli.documento},` : ""} a quantia de ${reais(pago)} (${extenso(pago)}), referente ao serviço abaixo no aparelho ${aparelho(os)}${os.serie ? ` (IMEI/série ${os.serie})` : ""}.`, { tam: 10.5 });
    p.secao("Serviço");
    if (recusado) p.par(recusaNossa(os) ? `Avaliação técnica (reparo não realizado: ${motivoRecusa(os)[1].split(" (")[0].toLowerCase()})` : "Avaliação técnica (orçamento recusado)", reais(total));
    else (os.orcamento?.itens || []).forEach(i => p.par(i.desc, reais(i.valor)));
    p.y += 1; p.texto(`Total: ${reais(total)}`, { neg: true, tam: 12 });
    if (os.pagamento?.forma && !semCobrar) p.par("Forma de pagamento", os.pagamento.forma + (os.pagamento.pago === false ? " (pendente)" : ""));
    p.texto(`${cfg.cidade}, ${dataBR(os.entregueEm || hoje())}.`, { tam: 10 });
    p.assinaturas(cfg.nome, "Cliente");

    if (os.garantiaDias > 0 || (!os.entregueEm && !recusado)) {
      const dias = os.garantiaDias || garantiaPadrao(os);
      const ate = os.garantiaAte || (os.entregueEm ? somaDias(os.entregueEm, dias) : "");
      p.y += 4; p.secao("Termo de garantia");
      p.par("OS", numOS(os.num)); p.par("Cliente", os.clienteNome); p.par("Aparelho", aparelho(os) + (os.serie ? ` – ${os.serie}` : ""));
      p.par("Serviço garantido", (os.orcamento?.itens || []).filter(i => i.tipo !== "taxa" && i.tipo !== "desconto").map(i => i.desc).join("; ") || "-");
      p.par("Prazo", `${dias} dias${ate ? `, de ${dataBR(os.entregueEm)} até ${dataBR(ate)}` : " a partir da entrega"}`);
      p.y += 2; p.texto(cfg.termoGarantia, { tam: 9 });
      p.assinaturas(cfg.nome, "Cliente");
    }
    await entregarPDF(p.d, `OS ${String(os.num).padStart(4, "0")} - recibo e garantia - ${os.clienteNome}.pdf`.replace(/[\\/:*?"<>|]/g, ""));
  } catch (e) { falha(e); }
}

/* ================= instalação (PWA) e início ================= */
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
addEventListener("beforeinstallprompt", e => { e.preventDefault(); pedidoInstalar = e; const b = document.getElementById("instalar"); if (b) { b.hidden = false; document.getElementById("dicaInst").textContent = ""; } });

user = undefined;
render();
if (configurado) {
  getRedirectResult(auth).catch(e => { if (e.code !== "auth/no-auth-event") telaLogin("Não foi possível entrar: " + e.code); });
  onAuthStateChanged(auth, u => {
    user = u;
    if (u && DONOS.includes(u.email)) ouvir();
    else { parar.forEach(f => f()); parar = []; }
    render();
  });
}
