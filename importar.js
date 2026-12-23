/* FC TECH Gestão — leitura das planilhas antigas (sem tela e sem banco: só transforma as abas em registros).
   Cada registro ganha um código tirado do próprio conteúdo, então importar de novo não duplica nada. */
export const norm = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
export const chaveProduto = s => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const pad = n => String(n).padStart(2, "0");
const cent = v => Math.round((+v || 0) * 100) / 100;
const txt = v => String(v ?? "").trim();
function numero(v) {
  if (typeof v === "number") return isFinite(v) ? v : 0;
  let s = String(v ?? "").replace(/[^\d,.-]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(s); return isFinite(n) ? n : 0;
}
// data que veio como número de série do Excel, ou como texto dd/mm/aaaa
function dataCelula(v) {
  if (typeof v === "number" && v > 0) return new Date(Math.round((Math.floor(v) - 25569) * 86400000)).toISOString().slice(0, 10);
  const m = String(v ?? "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : "";
}
function dataPartes(ano, mes, dia) {
  const m = typeof mes === "number" ? mes : MESES.indexOf(norm(mes)) + 1, a = +ano;
  if (!a || !m) return "";
  const ultimo = new Date(a, m, 0).getDate();
  return `${a}-${pad(m)}-${pad(Math.min(Math.max(1, parseInt(dia) || 1), ultimo))}`;
}
function codigo(s) { // resumo curto do texto (cyrb53)
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
function gerador() { // linhas iguais na mesma planilha recebem códigos diferentes (1ª, 2ª, 3ª…)
  const vistos = {};
  return (...partes) => { const t = partes.join("|"); vistos[t] = (vistos[t] || 0) + 1; return "imp_" + codigo(t + "|" + vistos[t]); };
}
// acha a linha de títulos e devolve as linhas de baixo com um leitor por nome de coluna
function tabela(linhas, obrigatorias, desde = 0, ate = Infinity) {
  for (let i = 0; i < Math.min(linhas.length, 30); i++) {
    const cab = (linhas[i] || []).map(norm).map((c, k) => k >= desde && k < ate ? c : "");
    if (!obrigatorias.every(o => cab.includes(norm(o)))) continue;
    return linhas.slice(i + 1).map(l => nome => (l || [])[cab.indexOf(norm(nome))]);
  }
  return null;
}
const sugerirCategoria = item => /^pc\b|gamer/.test(norm(item)) ? "PC gamer"
  : /instala|troca|reparo|conserto|avalia|configura|atualiza|ajuste|atendimento|formata|limpeza/.test(norm(item)) ? "Serviço" : "Revenda";

/* abas: { "nome da aba": [[célula, …], …] }.  produtosApp: produtos que já existem no app. */
export function lerAbas(abas, produtosApp = []) {
  const aba = n => { const k = Object.keys(abas).find(x => norm(x) === n); return k ? abas[k] : null; };
  const r = { vendas: [], compras: [], produtos: [], movs: [], contas: [], avisos: [], achou: [], conferencia: {} };
  const quando = Date.now();
  const base = { importado: true, criado: quando };

  const vendas = aba("vendas");
  if (vendas) {
    const t = tabela(vendas, ["Ano", "Mês", "Dia", "Item", "Valor de venda"]);
    if (!t) r.avisos.push("A aba Vendas não tem as colunas esperadas e ficou de fora.");
    else {
      r.achou.push("vendas"); const id = gerador();
      t.forEach((c, i) => {
        const item = txt(c("Item")); if (!item) return;
        const data = dataPartes(c("Ano"), c("Mês"), c("Dia"));
        if (!data) return r.avisos.push(`Venda "${item}" sem data: ficou de fora.`);
        const custo = cent(numero(c("Custo"))), valor = cent(numero(c("Valor de venda"))), cat = txt(c("Categoria"));
        r.vendas.push({ id: id("v", data, item, custo, valor), ...base, criado: quando + i, data, item, custo, valor, obs: txt(c("Obs")), categoria: cat || sugerirCategoria(item), semCategoria: !cat });
      });
    }
  }
  const compras = aba("compras");
  if (compras) {
    const t = tabela(compras, ["Ano", "Mês", "Data", "Item", "Valor"]);
    if (!t) r.avisos.push("A aba Compras não tem as colunas esperadas e ficou de fora.");
    else {
      r.achou.push("compras"); const id = gerador();
      t.forEach((c, i) => {
        const grupo = txt(c("Item")).replace(/^Ferramentas$/i, "Ferramenta"), desc = txt(c("Custo")); if (!grupo && !desc) return;
        const data = dataPartes(c("Ano"), c("Mês"), c("Data"));
        if (!data) return r.avisos.push(`Compra "${desc || grupo}" sem data: ficou de fora.`);
        const valor = cent(numero(c("Valor")));
        r.compras.push({ id: id("c", data, grupo, desc, valor), ...base, criado: quando + i, data, grupo, desc: desc || grupo, valor, obs: txt(c("Obs")) });
      });
    }
  }

  const estoque = aba("estoque"), movs = aba("movimentacoes");
  if (estoque || movs) {
    const te = estoque && tabela(estoque, ["Item", "Condição"]), tm = movs && tabela(movs, ["Data", "Tipo", "Item", "Qtd"]);
    if (!tm) r.avisos.push("Não achei a aba Movimentações com as colunas esperadas: o estoque ficou de fora.");
    else {
      r.achou.push("estoque");
      const mapa = new Map(produtosApp.map(p => [chaveProduto(p.nome), p.id]));
      const garantir = (nome, condicao) => {
        const k = chaveProduto(nome);
        if (!mapa.has(k)) { const id = "imp_" + codigo("p|" + k); mapa.set(k, id); r.produtos.push({ id, ...base, nome: txt(nome).replace(/\s+/g, " "), condicao }); }
        else { const p = produtosApp.find(x => x.id === mapa.get(k)); if (p && !r.produtos.some(x => x.id === p.id)) r.produtos.push(p); }
        return mapa.get(k);
      };
      let somaPlanilha = 0;
      (te || []).forEach(c => { if (!txt(c("Item"))) return; garantir(c("Item"), txt(c("Condição")) || "Usado"); somaPlanilha += numero(c("Valor estoque")); });
      const id = gerador();
      tm.forEach((c, i) => {
        const nome = txt(c("Item")); if (!nome) return;
        const data = dataCelula(c("Data")), qtd = numero(c("Qtd")), tipo = norm(c("Tipo")).startsWith("e") ? "entrada" : "saida";
        if (!data || !qtd) return r.avisos.push(`Movimentação de "${nome}" sem data ou quantidade: ficou de fora.`);
        const valorUn = tipo === "entrada" ? numero(c("Valor un.")) : 0, obs = txt(c("Obs"));
        r.movs.push({ id: id("m", data, tipo, chaveProduto(nome), qtd, valorUn), ...base, criado: quando + i, data, tipo, produtoId: garantir(nome, "Usado"), qtd, valorUn, obs, origem: "planilha", origemId: "" });
      });
      if (te) r.conferencia.estoque = somaPlanilha;
    }
  }

  const dividas = aba("dividas a receber");
  if (dividas) {
    const cab = (dividas.find(l => (l || []).map(norm).includes("devedor")) || []).map(norm);
    const corte = cab.indexOf("ano") > 0 ? cab.indexOf("ano") : Infinity;
    const te = tabela(dividas, ["Nome", "Item", "Valor"], 0, corte), td = corte < Infinity ? tabela(dividas, ["Devedor", "Valor", "Pago"], corte) : null;
    if (!te) r.avisos.push("A aba Dividas a receber não tem as colunas esperadas e ficou de fora.");
    else {
      r.achou.push("contas");
      const parc = (td || []).filter(c => txt(c("Devedor")) && numero(c("Valor"))).map(c => ({
        quem: norm(c("Devedor")), rot: txt(c("N° Parcela")) || "Parcela", venc: dataPartes(c("Ano"), c("Mês"), c("Dia")), valor: cent(numero(c("Valor"))),
        pago: c("Pago") === true || ["true", "verdadeiro", "sim", "x"].includes(norm(c("Pago")))
      }));
      const soma = l => cent(l.reduce((s, p) => s + p.valor, 0));
      const id = gerador(); let falta = 0;
      te.forEach(c => {
        const nome = txt(c("Nome")), total = cent(numero(c("Valor"))); if (!nome || !total) return;
        const item = txt(c("Item")), pago = cent(numero(c("Valor pago"))), entrada = cent(numero(c("Entrada"))), resta = cent(total - pago);
        falta += Math.max(0, resta);
        const minhas = parc.filter(p => p.quem === norm(nome)), pagas = minhas.filter(p => p.pago), abertas = minhas.filter(p => !p.pago);
        const limpa = p => ({ rot: p.rot, venc: p.venc, valor: p.valor, pago: p.pago, pagoEm: p.pago ? p.venc : "" });
        // usa o detalhe das parcelas só quando ele fecha com o resumo; senão, junta num valor só
        let parcelas = [];
        if (pago > 0) {
          if (soma(pagas) === pago) parcelas = pagas.map(limpa);
          else if (entrada && cent(soma(pagas) + entrada) === pago) parcelas = [{ rot: "Entrada", venc: "", valor: entrada, pago: true, pagoEm: "" }, ...pagas.map(limpa)];
          else parcelas = [{ rot: "Já pago (planilha)", venc: "", valor: pago, pago: true, pagoEm: "" }];
        }
        if (resta > 0) {
          if (soma(abertas) === resta) parcelas.push(...abertas.map(limpa));
          else { parcelas.push({ rot: "Restante", venc: "", valor: resta, pago: false, pagoEm: "" }); r.avisos.push(`${nome} (${item}): as parcelas em aberto não fecham com o resumo, então entrou um valor único sem vencimento.`); }
        }
        r.contas.push({ id: id("r", norm(nome), item, total), ...base, data: parcelas.find(p => p.venc)?.venc || "", nome, fone: "", clienteId: "", item, parcelas, obs: "", origem: "planilha", origemId: "" });
      });
      r.conferencia.contas = cent(falta);
    }
  }

  const total = aba("total mes");
  if (total) {
    const t = tabela(total, ["Ano", "Mês", "Total bruto", "Custo"]);
    if (t) r.conferencia.meses = t.filter(c => c("Ano") && c("Mês")).map(c => ({
      mes: dataPartes(c("Ano"), c("Mês"), 1).slice(0, 7), bruto: cent(numero(c("Total bruto"))), compras: cent(numero(c("Custo")))
    })).filter(m => m.mes);
  }
  return r;
}
