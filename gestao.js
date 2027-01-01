/* FC TECH Gestão — vendas, compras, faturamento, lucro, estoque, contas a receber e importação das planilhas.
   O app.js chama criarGestao(k) passando o que este arquivo precisa (tela, banco, utilidades). */
import { lerAbas, chaveProduto } from "./importar.js?v=2.0";
import { CATS_ESTOQUE, CATS_COMPRA, TRABALHO, adivinhar, categoriaDe, categoriaCompra, referenciaCompra } from "./categorias.js?v=2.16";
import { infoCap, arrumarCap, capacidadeDe, nomeTemCap, capFora, opcoesCap, deduzir, sugestoes } from "./pecas.js?v=2.19";

export const CATEGORIAS = ["PC gamer", "Revenda", "Serviço", "Desenvolvimento"];
const MOTIVOS = ["Garantia", "Defeito", "Perda"]; // baixas que descontam do lucro
const OUTRO_MOTIVO = "Outro motivo (não desconta do lucro)";
const CADA = [["mes", "Todo mês"], ["semana", "Toda semana"], ["ano", "Todo ano"]];
const COLECOES = ["vendas", "compras", "produtos", "movs", "contas"];

export function criarGestao(k) {
  const { $app, topo, nav, esc, reais, numIn, valIn, dataBR, hoje, parseIso, isoDe, semAcento, soDig, fmtFone, limpo, toast, falha, modal, fecharModal, ir, trocarPara, rota, dobra, listaLonga, campoQtd, fb, base, db } = k;
  const D = { vendas: [], compras: [], produtos: [], movs: [], contas: [], inventarios: [] };
  const $ = s => $app.querySelector(s);
  const col = n => fb.collection(base, n);
  const novoId = n => fb.doc(col(n)).id;
  const cent = v => Math.round((+v || 0) * 100) / 100;
  const soma = (l, f) => l.reduce((s, x) => s + (+f(x) || 0), 0);
  const porId = (n, id) => D[n].find(x => x.id === id);
  const semId = o => { const { id, ...r } = o; return limpo(r); };
  const cfg = () => k.cfg();

  /* ================= gravação =================
     ops: [{ t: "set" | "upd" | "del", c: coleção, id, d: dados }]. Cada bloco grava tudo ou nada. */
  async function gravar(ops) {
    for (let i = 0; i < ops.length; i += 400) {
      const b = fb.writeBatch(db);
      for (const o of ops.slice(i, i + 400)) {
        const ref = fb.doc(col(o.c), o.id);
        if (o.t === "del") b.delete(ref); else if (o.t === "upd") b.update(ref, limpo(o.d)); else b.set(ref, limpo(o.d));
      }
      const p = b.commit();
      if (navigator.onLine) await p; else p.catch(falha); // sem internet, fica guardado no aparelho e sobe depois
    }
  }

  /* ================= estoque: contas ================= */
  let resumoEst = new Map();
  function recalcular() {
    resumoEst = new Map();
    for (const m of D.movs) {
      const r = resumoEst.get(m.produtoId) || { ent: 0, sai: 0, valor: 0 };
      if (m.tipo === "entrada") { r.ent += +m.qtd || 0; r.valor += (+m.qtd || 0) * (+m.valorUn || 0); }
      else if (m.tipo === "custo") r.valor += +m.valorUn || 0; // peça vinculada: soma no custo do produto, sem mudar a quantidade
      else r.sai += +m.qtd || 0;
      resumoEst.set(m.produtoId, r);
    }
  }
  function est(id) { // custo médio de todas as entradas, igual à planilha
    const r = resumoEst.get(id) || { ent: 0, sai: 0, valor: 0 }, medio = r.ent ? r.valor / r.ent : 0;
    const saldo = Math.round((r.ent - r.sai) * 1000) / 1000;
    return { ...r, saldo, medio, total: saldo * medio };
  }
  // peças que estão dentro de outro produto: as de um PC montado e as vinculadas uma a uma (SSD num notebook)
  const ehLigacao = m => m.tipo === "saida" && (m.origem === "montagem" || m.origem === "vinculo");
  const pecasDentro = p => D.movs.filter(m => ehLigacao(m) && m.origemId === p.id && (m.origem === "vinculo" || p.vinculado !== false));
  function vinculos() {
    const v = new Map(), donos = new Map(D.produtos.map(p => [p.id, p])), ligs = D.movs.filter(ehLigacao);
    // o produto ainda está com você: tem saldo, ou está dentro de outro que ainda está (SSD num PC, PC num kit…)
    const presente = (id, vistos = []) => donos.has(id) && !vistos.includes(id) && (est(id).saldo > 0 || ligs.some(m => m.produtoId === id && presente(m.origemId, [...vistos, id])));
    for (const m of ligs) {
      const dono = donos.get(m.origemId);
      if (dono && presente(dono.id) && (m.origem === "vinculo" || dono.vinculado !== false)) v.set(m.produtoId, [...(v.get(m.produtoId) || []), { dono, qtd: m.qtd, mov: m }]);
    }
    return v;
  }
  const nPresas = em => soma(em, x => x.qtd);
  const disponiveis = n => `${Math.max(0, n)} ${n > 1 ? "disponíveis" : "disponível"}`;
  const linhaPresa = (em, saldo) => em.length ? `<div class="l2 no-pc">🔒 ${nPresas(em)} ${nPresas(em) > 1 ? "vinculadas" : "vinculada"} · ${disponiveis(saldo)}</div>${em.map(x => `<div class="l2">${x.qtd} em: ${esc(x.dono.nome)}</div>`).join("")}` : "";
  // tira a peça do saldo e soma o custo dela no produto que a recebeu
  function opsVincular(peca, dono, qtd, data) {
    const id = novoId("movs"), e = est(dono.id), custo = est(peca.id).medio * qtd, o = { data, origem: "vinculo", origemId: dono.id, par: id };
    return [novoMov(`vinc_${id}_s`, { ...o, tipo: "saida", produtoId: peca.id, qtd, obs: `Colocada em: ${dono.nome}` }),
      // com mais de uma unidade do produto, a proporção faz o valor total em estoque subir exatamente o custo da peça
      novoMov(`vinc_${id}_c`, { ...o, tipo: "custo", produtoId: dono.id, qtd: 0, valorUn: custo * (e.ent / e.saldo), obs: `Recebeu ${qtd}x ${peca.nome}` })];
  }
  function modalVincular(peca, dono) {
    const livre = est(peca.id).saldo;
    if (peca.id === dono.id) return toast("Escolha outro produto");
    modal(`<h2>Vincular peça</h2><p><b>${esc(peca.nome)}</b><br>vai para dentro de<br><b>${esc(dono.nome)}</b></p>
      <div class="grade2"><div><label for="q">Quantidade (tem ${livre})</label>${campoQtd(`id="q"`, 1, { max: livre })}</div><div><label for="d">Data</label><input id="d" type="date" value="${hoje()}"></div></div>
      <p class="peq mut">A peça sai do saldo e o custo dela passa para o custo do produto. Dá para desvincular depois.</p>
      <div class="acoes"><button class="btn pri" id="ok">Vincular</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
      m.querySelector("#ok").onclick = async ev => {
        const q = numIn(m.querySelector("#q").value);
        if (q <= 0) return toast("Coloque a quantidade"); if (q > livre) return toast(`Só tem ${livre} no estoque`);
        ev.target.disabled = true;
        try { await gravar(opsVincular(peca, dono, q, m.querySelector("#d").value || hoje())); fecharModal(); toast("Peça vinculada"); } catch (x) { ev.target.disabled = false; falha(x); }
      };
    });
  }
  /* marca do produto: campo opcional. Dois produtos podem ter o mesmo nome se a marca for diferente. */
  const marcaDe = p => String(p?.marca || "").trim() || "Sem marca";
  const comMarca = p => p.marca && !semAcento(p.nome).includes(semAcento(p.marca).trim()) ? `${p.nome} ${p.marca}` : p.nome;
  const nomeCap = p => [p.nome, capFora(p)].filter(Boolean).join(" "); // a capacidade só é acrescentada quando o nome ainda não a traz
  const nomeCompleto = p => [comMarca(p), capFora(p)].filter(Boolean).join(" ");
  const marcaCap = p => [p.montagem ? "" : marcaDe(p), capFora(p)].filter(Boolean).join(" · ");
  // mesmo produto = mesmo nome, mesma marca e mesma capacidade (a do campo ou, sem ele, a escrita no nome)
  const chaveMarca = p => [chaveProduto(p.nome), semAcento(p.marca).trim(), semAcento(capacidadeDe(p)).replace(/\s/g, "")].join("|");
  const marcasProprias = () => [...new Set(D.produtos.map(p => String(p.marca || "").trim()).filter(Boolean))];
  const rotSug = s => [s.nome, s.marca, s.capacidade && !nomeTemCap(s.nome, s.capacidade) ? s.capacidade : ""].filter(Boolean).join(" · ");
  /* campo de capacidade: aparece só nas categorias em que faz sentido, com as opções mais comuns para tocar.
     Com um modelo conhecido no nome, as opções são as desse modelo. */
  const campoCap = (valor, attrs = "") => `<div data-cap hidden><label></label><input data-c="capacidade" ${attrs} value="${esc(valor || "")}"><div class="chips quebra"></div></div>`;
  function verCap(box, cat, nome) {
    const info = infoCap(cat, nome), inp = box.querySelector("input"), v = arrumarCap(inp.value, cat, nome), ops = info ? opcoesCap(cat, nome) : [];
    box.hidden = !info; if (!info) return;
    const rot = `${info.rot} (opcional)`; box.querySelector("label").textContent = rot; inp.setAttribute("aria-label", rot);
    inp.placeholder = `Ex.: ${ops[0] || "3110mAh"}`;
    box.querySelector(".chips").innerHTML = ops.map(o => `<button type="button" class="chip ${o === v ? "sel" : ""}" data-op="${o}">${o}</button>`).join("");
  }
  // tocar numa opção preenche o campo; tocar de novo limpa
  function tocarCap(e) {
    const b = e.target.closest("[data-op]"); if (!b) return;
    const inp = b.closest("[data-cap]").querySelector("input");
    inp.value = b.classList.contains("sel") ? "" : b.dataset.op; inp.dispatchEvent(new Event("input", { bubbles: true }));
  }
  const listaMarcas = id => `<datalist id="${id}">${[...new Map(D.produtos.filter(p => p.marca).map(p => [semAcento(p.marca).trim(), p.marca])).values()].sort((a, b) => a.localeCompare(b)).map(m => `<option value="${esc(m)}">`).join("")}</datalist>`;

  /* ================= produtos a chegar =================
     compras.chegou === false: falta chegar alguma coisa, e os itens sem chegouEm ainda não entraram no estoque.
     Sem o campo (compras antigas e importadas), tudo já chegou. */
  const pendentes = c => c.chegou === false ? (c.itens || []).map((i, n) => ({ c, i, n })).filter(x => !x.i.chegouEm) : [];
  // uma linha por peça; compra sem peças vira uma linha só (n = -1)
  const aChegar = () => D.compras.filter(c => c.chegou === false).sort((a, b) => a.data.localeCompare(b.data) || (a.criado || 0) - (b.criado || 0))
    .flatMap(c => c.itens?.length ? pendentes(c) : [{ c, n: -1, i: { nome: c.desc, qtd: c.qtd || 1, custoUn: c.valor / (c.qtd || 1), situacao: c.situacao, nota: c.nota } }]);
  const qtdAChegar = (id, devolver) => soma(aChegar().filter(x => x.i.produtoId === id && (x.i.situacao === "devolver") === devolver), x => x.i.qtd);
  const movCompra = (cid, desc, i, n, data) => novoMov(`compra_${cid}_${n}`, { data, tipo: "entrada", produtoId: i.produtoId, qtd: i.qtd, valorUn: i.custoUn, obs: `Compra: ${desc}`, origem: "compra", origemId: cid });
  /* compra sem peça escolhida: o próprio "O que foi comprado" vira o produto do estoque.
     Sugestão inicial da opção: não para anúncio, assinatura (recorrente) nem peça de um conserto específico. */
  const costumaEstocar = (cat, ref, rec) => cat !== "Marketing" && cat !== TRABALHO && !rec && !(cat === "Reparo" && ref);
  const catDoProduto = (nome, catCompra) => { const g = adivinhar(nome); return g === "Outros" && catCompra === "Ferramenta" ? "Ferramentas" : g; };
  // produto já cadastrado com esse nome e marca; sem marca ou capacidade digitada, vale também o único que combina
  function acharProduto(nome, marca = "", capacidade = "") {
    const chave = chaveMarca({ nome, marca, capacidade }), igual = D.produtos.find(p => chaveMarca(p) === chave);
    if (igual) return igual;
    const m = semAcento(marca).trim(), cap = semAcento(capacidade);
    const l = D.produtos.filter(p => chaveProduto(p.nome) === chaveProduto(nome) && (!m || semAcento(p.marca).trim() === m) && (!cap || semAcento(capacidadeDe(p)) === cap));
    return l.length === 1 ? l[0] : undefined;
  }
  function opsChegadaSemPeca(c, nome, marca, capacidade, q, data) {
    const ja = acharProduto(nome, marca, capacidade), produtoId = ja?.id || novoId("produtos"), qtd = c.qtd || 1;
    const ops = opsChegada({ ...c, itens: [{ produtoId, nome: ja?.nome || nome, qtd, custoUn: c.valor / qtd }] }, [[0, q]], data);
    Object.assign(ops[0].d, { qtd, situacao: "", nota: "" });
    return [...(ja ? [] : [{ t: "set", c: "produtos", id: produtoId, d: { nome, marca, capacidade, condicao: "Novo", categoria: catDoProduto(nome, categoriaCompra(c)), criado: Date.now() } }]), ...ops];
  }
  // tira q unidades do item n; se sobrar, o resto vira outro item no fim da lista (as posições não mudam)
  function separar(itens, n, q) {
    const i = itens[n], resto = Math.round((i.qtd - q) * 1000) / 1000;
    const sobra = resto > 0 ? { ...i, qtd: resto } : null;
    if (sobra) itens.push(sobra);
    i.qtd = q;
    return { i, sobra };
  }
  const semMarcacao = i => { delete i.situacao; delete i.nota; };
  // chegadas: [[posição do item, quantidade que chegou]]. Se chegou só uma parte, o resto continua a chegar.
  // falta: { nota } quando chegou incompleto; o que não entrou fica marcado com o que faltou.
  function opsChegada(c, chegadas, data, falta = null) {
    const itens = limpo(c.itens || []), ops = [];
    for (const [n, q] of chegadas) {
      const { i, sobra } = q > 0 ? separar(itens, n, q) : { i: null, sobra: itens[n] };
      if (i) { semMarcacao(i); i.chegouEm = data; ops.push(movCompra(c.id, c.desc, i, n, data)); }
      if (falta && sobra) Object.assign(sobra, { situacao: "incompleto", nota: falta.nota });
    }
    const chegou = itens.every(i => i.chegouEm);
    return [{ t: "upd", c: "compras", id: c.id, d: { itens, chegou, ...(chegou ? { situacao: "", nota: "" } : {}) } }, ...ops];
  }
  // marca o que está a chegar (situacao: "devolver", "incompleto" ou "" para voltar ao normal)
  function opsMarcar(c, n, q, situacao, nota) {
    if (n < 0) return [{ t: "upd", c: "compras", id: c.id, d: { situacao, nota } }];
    const itens = limpo(c.itens), { i } = separar(itens, n, q);
    semMarcacao(i); if (situacao) Object.assign(i, { situacao, nota });
    return [{ t: "upd", c: "compras", id: c.id, d: { itens } }];
  }
  /* devolução: o valor do que foi devolvido sai da compra e fica guardado em compras.devolvidos.
     Quando não sobra nada, a compra fica cancelada (compras.cancelada = data), com valor zero. */
  function opsDevolver(c, n, q, nota, em) {
    const itens = limpo(c.itens || []), i = itens[n], tinha = c.qtd || soma(itens, x => x.qtd) || 1;
    let v = i ? Math.min(c.valor, cent(q * i.custoUn)) : c.valor, valor = cent(c.valor - v);
    const d = i ? { produtoId: i.produtoId, nome: i.nome, qtd: q, custoUn: i.custoUn } : { produtoId: "", nome: c.desc, qtd: tinha, custoUn: c.valor / tinha };
    if (i) { i.qtd = Math.round((i.qtd - q) * 1000) / 1000; if (i.qtd <= 0) itens.splice(n, 1); }
    if (!itens.length && valor <= 0.05) { v = c.valor; valor = 0; } // centavos que sobram da divisão
    const chegou = !i || c.chegou !== false || itens.every(x => x.chegouEm), cancelada = !itens.length && !valor ? em : "";
    const movs = itens.map((x, k) => c.chegou !== false || x.chegouEm ? movCompra(c.id, c.desc, x, k, x.chegouEm || c.data) : null).filter(Boolean);
    return [{ t: "upd", c: "compras", id: c.id, d: { itens, valor, qtd: cancelada ? 0 : Math.max(1, Math.round((tinha - d.qtd) * 1000) / 1000), chegou, cancelada, situacao: "", nota: "", devolvidos: [...(c.devolvidos || []), { ...d, valor: v, em, nota }] } },
      ...apagarMovs("compra", c.id).filter(m => !movs.some(x => x.id === m.id)), ...movs];
  }
  // desfaz uma devolução: o valor volta para a compra e o produto volta para "a chegar"
  function opsDesfazerDevolucao(c, k) {
    const itens = limpo(c.itens || []), d = c.devolvidos[k], ops = [];
    if (c.chegou !== false) itens.forEach(i => { i.chegouEm = i.chegouEm || c.data; });
    if (d.produtoId) {
      itens.push({ produtoId: d.produtoId, nome: d.nome, qtd: d.qtd, custoUn: d.custoUn });
      if (!porId("produtos", d.produtoId)) ops.push({ t: "set", c: "produtos", id: d.produtoId, d: { nome: d.nome, marca: "", condicao: "Novo", categoria: adivinhar(d.nome), criado: Date.now() } });
    }
    return [{ t: "upd", c: "compras", id: c.id, d: { itens, valor: cent(c.valor + d.valor), qtd: (c.cancelada ? 0 : c.qtd || 0) + d.qtd, chegou: false, cancelada: "", devolvidos: c.devolvidos.filter((_, x) => x !== k) } }, ...ops];
  }
  const cartaoDevolvidos = c => c.devolvidos?.length ? `<div class="card"><h3>Devolvidos</h3><div class="lista">${c.devolvidos.map((d, k) => `<div class="item" style="cursor:default"><div class="num">${valIn(d.qtd)}</div><div class="meio"><div class="l1">${esc(d.nome)}</div><div class="l2">Devolvido em ${dataBR(d.em)}${d.nota ? " · " + esc(d.nota) : ""}</div></div><b>${reais(d.valor)}</b><button type="button" class="btn peq" data-volta="${k}">Desfazer</button></div>`).join("")}</div></div>` : "";
  const ligarDevolvidos = c => $app.querySelectorAll("[data-volta]").forEach(b => b.onclick = () => confirmar("Desfazer esta devolução?", "O valor volta para a compra e o produto volta para Produtos a chegar.", async () => {
    await gravar(opsDesfazerDevolucao(c, +b.dataset.volta)); toast("Voltou para Produtos a chegar"); ir("#/estoque");
  }, "Desfazer"));

  /* o que já entrou no estoque por uma compra pode ser devolvido até 10 dias depois da entrada */
  const PRAZO_DEVOLVER = 10;
  const maisDias = (iso, n) => { const d = parseIso(iso); return isoDe(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  const devolviveis = () => D.compras.flatMap(c => (c.itens || []).map((i, n) => ({ c, i, n, entrou: i.chegouEm || (c.chegou !== false ? c.data : "") })))
    .filter(x => x.entrou && porId("produtos", x.i.produtoId)).map(x => ({ ...x, ate: maisDias(x.entrou, PRAZO_DEVOLVER), max: Math.max(0, Math.min(x.i.qtd, est(x.i.produtoId).saldo)) }))
    .filter(x => x.ate >= hoje()).sort((a, b) => a.ate.localeCompare(b.ate));
  const linhaDevolver = x => `<div class="item" style="cursor:default"><div class="num">${valIn(x.i.qtd)}</div><a class="meio" href="#/compras/${x.c.id}" style="color:inherit;text-decoration:none"><div class="l1">${esc(porId("produtos", x.i.produtoId).nome)}</div><div class="l2">Entrou em ${dataBR(x.entrou)} · devolver até ${dataBR(x.ate)}</div>${x.max < x.i.qtd ? `<div class="l2">${x.max ? `Só ${valIn(x.max)} no estoque` : "Já foi vendida, usada ou vinculada"}</div>` : ""}</a><button class="btn peq" data-devolver="${x.c.id}" data-n="${x.n}" ${x.max ? "" : "disabled"}>Devolver</button></div>`;
  function aoTocarDevolver(e) {
    const b = e.target.closest("[data-devolver]"), x = b && devolviveis().find(y => y.c.id === b.dataset.devolver && y.n === +b.dataset.n);
    if (x) modalDevolver(x);
  }
  function modalDevolver({ c, i, n, max }) {
    const outros = c.itens.length > 1;
    modal(`<h2>Devolver produto</h2><p><b>${esc(i.nome)}</b></p>
      <div class="grade2"><div><label for="q">Quantidade (até ${valIn(max)})</label>${campoQtd(`id="q"`, valIn(max), { max })}</div><div><label for="d">Data</label><input id="d" type="date" value="${hoje()}"></div></div>
      <label for="o">Motivo (opcional)</label><input id="o" placeholder="Ex.: veio com defeito">
      <p class="peq mut">Sai do estoque e o valor sai da compra. ${outros ? "Os outros produtos desta compra continuam nela." : "Devolvendo tudo, a compra fica cancelada."} Dá para desfazer abrindo a compra.</p>
      <div class="acoes"><button class="btn pri" id="ok">Devolver</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
      m.querySelector("#ok").onclick = async ev => {
        const q = numIn(m.querySelector("#q").value);
        if (q <= 0) return toast("Coloque a quantidade"); if (q > max) return toast(`Só dá para devolver ${valIn(max)}`);
        ev.target.disabled = true;
        try { await devolver(c, n, q, m); } catch (x) { ev.target.disabled = false; falha(x); }
      };
    });
  }
  async function devolver(c, n, q, m) {
    const ops = opsDevolver(c, n, q, m.querySelector("#o").value.trim(), m.querySelector("#d").value || hoje());
    await gravar(ops); fecharModal(); toast(ops[0].d.cancelada ? "Devolvido: compra cancelada" : "Devolvido: valor retirado da compra");
  }

  const SITUACOES = { devolver: "↩️ Será devolvido", incompleto: "⚠️ Chegou incompleto" };
  function modalChegada(c, n) {
    const i = c.itens?.[n], marcado = (i || c).situacao || "", outras = pendentes(c).filter(x => x.n !== n && !x.i.situacao), qtdCompra = i ? i.qtd : c.qtd || 1, soTrabalho = !i && categoriaCompra(c) === TRABALHO;
    const ops = [["ok", marcado ? "Chegou tudo certo / vou ficar com ele" : "Chegou tudo certo"], ["incompleto", "Chegou incompleto"], ["devolver", "Será devolvido"], ["devolvido", "Já devolvi (cancela a compra)"], ...(marcado ? [["normal", "Ainda vai chegar (tirar a marcação)"]] : [])];
    const ROT = { ok: "Quantidade que chegou", incompleto: "Quantas entram no estoque agora", devolver: "Quantas serão devolvidas", devolvido: "Quantas foram devolvidas", normal: "Quantidade" };
    modal(`<h2>${marcado ? "Resolver" : "Registrar chegada"}</h2><p><b>${esc(i ? i.nome : c.desc)}</b></p>
      <label for="sit">O que aconteceu</label><select id="sit">${ops.map(([v, t]) => `<option value="${v}" ${v === (marcado === "devolver" ? "devolvido" : "ok") ? "selected" : ""}>${t}</option>`).join("")}</select>
      <div class="grade2">${i ? `<div><label for="q" id="rq"></label>${campoQtd(`id="q"`, valIn(i.qtd), { min: 0, max: i.qtd })}</div>` : ""}<div id="cd"><label for="d">Data</label><input id="d" type="date" value="${hoje()}"></div></div>
      ${i ? "" : `<div id="ce"><label class="check" style="margin-top:12px"><input type="checkbox" id="est" ${costumaEstocar(categoriaCompra(c), referenciaCompra(c), c.recorrente) ? "checked" : ""}> Colocar no estoque</label>
        <div id="ceCampos"><label for="en">Nome no estoque</label><input id="en" value="${esc(c.desc)}"><div class="grade2"><div><label for="em">Marca (opcional)</label><input id="em" list="dlmc" placeholder="Sem marca">${listaMarcas("dlmc")}</div>
          ${campoCap("", `id="ecap"`)}
          <div><label for="q">Quantidade que chegou (de ${valIn(qtdCompra)})</label>${campoQtd(`id="q"`, valIn(qtdCompra), { max: qtdCompra })}</div></div><p class="peq mut" id="eja"></p></div></div>`}
      <div id="co"><label for="o" id="ro"></label><input id="o" value="${esc((i || c).nota || "")}"></div>
      ${outras.length ? `<label class="check" style="margin-top:12px" id="co2"><input type="checkbox" id="outras"> ${outras.length > 1 ? `Chegaram também as outras ${outras.length} peças` : "Chegou também a outra peça"} desta compra</label>` : ""}
      <p class="peq mut" id="dica"></p>
      <div class="acoes"><button class="btn pri" id="ok">Salvar</button>${i ? "" : `<button class="btn" id="abrir">Abrir a compra</button>`}<button class="btn" data-fechar>Cancelar</button></div>`, m => {
      const el = s => m.querySelector(s), sit = () => el("#sit").value, mexeu = {};
      const ver = () => {
        const v = sit();
        if (i) { el("#rq").textContent = `${ROT[v]} (de ${valIn(i.qtd)})`; el("#q").value = valIn(v === "incompleto" ? Math.max(0, i.qtd - 1) : i.qtd); }
        el("#cd").hidden = v === "devolver" || v === "normal" || (v === "incompleto" && !i);
        el("#co").hidden = v === "ok" || v === "normal"; el("#ro").textContent = v === "incompleto" ? "O que faltou" : "Motivo (opcional)";
        if (!i) {
          el("#ce").hidden = v !== "ok" || soTrabalho; el("#ceCampos").hidden = !el("#est").checked;
          const nome = el("#en").value, cat = catDoProduto(nome, categoriaCompra(c));
          // marca e capacidade vêm do nome até a pessoa mexer nelas; se o produto já existe com esse nome, nada é preenchido
          const ded = acharProduto(nome) ? {} : deduzir(nome, marcasProprias());
          if (!mexeu.em) el("#em").value = ded.marca || ""; if (!mexeu.ecap) el("#ecap").value = ded.capacidade || "";
          verCap(el("[data-cap]"), cat, nome);
          const ja = acharProduto(nome, el("#em").value, arrumarCap(el("#ecap").value, cat, nome));
          el("#eja").textContent = ja ? `"${nomeCompleto(ja)}" já está cadastrado, com ${valIn(est(ja.id).saldo)} em estoque. O que chegou vai somar nele. Se você já deu entrada desta compra à mão, desmarque "Colocar no estoque".` : "";
        }
        if (el("#co2")) el("#co2").hidden = v !== "ok";
        el("#dica").textContent = v === "ok" ? (i ? `Entra no estoque por ${reais(i.custoUn)} cada. Se chegar só uma parte, o resto continua a chegar.` : el("#est").checked ? `Entra no estoque por ${reais(c.valor / qtdCompra)} cada. Se a compra tem produtos diferentes, toque em Abrir a compra e adicione cada um.` : soTrabalho ? "Ferramenta de trabalho: a compra fica como entregue e nada entra no estoque." : "A compra fica como entregue e nada entra no estoque.")
          : v === "incompleto" ? `${i ? "O que estiver certo entra no estoque. " : ""}O que faltou continua em Produtos a chegar, marcado, até você resolver.`
          : v === "devolver" ? "Não entra no estoque. Fica marcado em Produtos a chegar até você confirmar que devolveu."
          : v === "devolvido" ? `Não entra no estoque e o valor sai da compra. ${c.itens?.length > 1 ? "Os outros produtos desta compra continuam nela." : "Devolvendo tudo, a compra fica cancelada."} Dá para desfazer abrindo a compra.` : "Volta a ficar só como a chegar.";
      };
      el("#sit").onchange = ver; ver();
      if (!i) { el("#est").onchange = ver; el("#en").oninput = ver; ["em", "ecap"].forEach(x => { el("#" + x).oninput = () => { mexeu[x] = true; ver(); }; }); el("[data-cap]").onclick = tocarCap; }
      el("#abrir")?.addEventListener("click", () => { fecharModal(); ir(`#/compras/${c.id}`); });
      el("#ok").onclick = async ev => {
        const v = sit(), estocar = !i && v === "ok" && el("#est").checked, q = i || estocar ? numIn(el("#q").value) : 0, nota = el("#o").value.trim(), data = el("#d").value || hoje();
        if (i && (q < 0 || (q <= 0 && v !== "incompleto"))) return toast("Coloque a quantidade"); if (i && q > i.qtd) return toast(`Só faltam ${valIn(i.qtd)}`);
        if (estocar && !el("#en").value.trim()) return toast("Coloque o nome do produto");
        if (estocar && (q <= 0 || q > qtdCompra)) return toast(`Coloque a quantidade que chegou, até ${valIn(qtdCompra)}`);
        if (v === "incompleto" && !nota) return toast("Escreva o que faltou");
        if (v === "incompleto" && i && q >= i.qtd) return toast(`Se todas entram no estoque, escolha "Chegou tudo certo"`);
        ev.target.disabled = true;
        try {
          if (v === "devolvido") return await devolver(c, n, q, m);
          if (v === "devolver" || v === "normal" || (v === "incompleto" && !i)) await gravar(opsMarcar(c, n, q, v === "normal" ? "" : v, v === "normal" ? "" : nota));
          else if (estocar) await gravar(opsChegadaSemPeca(c, el("#en").value.trim(), el("#em").value.trim(), arrumarCap(el("#ecap").value, catDoProduto(el("#en").value, categoriaCompra(c)), el("#en").value), q, data));
          else await gravar(opsChegada(c, i ? [[n, q], ...(v === "ok" && el("#outras")?.checked ? outras.map(x => [x.n, x.i.qtd]) : [])] : [], data, v === "incompleto" ? { nota } : null));
          fecharModal(); toast(v === "devolver" ? "Marcado para devolver" : v === "incompleto" ? "Marcado como incompleto" : v === "normal" ? "Marcação retirada" : i || estocar ? "Entrou no estoque" : "Marcado como entregue");
        } catch (x) { ev.target.disabled = false; falha(x); }
      };
    });
  }
  /* desvincular: q unidades voltam para o saldo da peça e o custo delas sai do produto. Vale para peça vinculada e para peça de PC montado */
  function opsDesvincular(m, q) {
    const resto = Math.round((m.qtd - q) * 1000) / 1000, peca = porId("produtos", m.produtoId), dono = porId("produtos", m.origemId);
    const ops = [resto > 0 ? { t: "upd", c: "movs", id: m.id, d: { qtd: resto } } : { t: "del", c: "movs", id: m.id }];
    if (m.origem === "vinculo") {
      const c = D.movs.find(x => x.tipo === "custo" && x.par === m.par);
      if (c) ops.push(resto > 0 ? { t: "upd", c: "movs", id: c.id, d: { valorUn: c.valorUn * resto / m.qtd } } : { t: "del", c: "movs", id: c.id });
      return ops;
    }
    const pc = D.movs.find(x => x.origem === "montagem" && x.tipo === "entrada" && x.origemId === m.origemId);
    if (pc) ops.push({ t: "upd", c: "movs", id: pc.id, d: { valorUn: Math.max(0, cent(pc.valorUn - q * (m.custoUn ?? est(m.produtoId).medio) / (pc.qtd || 1))) } });
    if (dono?.obs && peca) { // a lista de peças escrita na observação do PC acompanha
      const nomes = [peca.nome, comMarca(peca), nomeCompleto(peca)], l = dono.obs.split("; "), n = l.findIndex(x => nomes.some(y => x === `${m.qtd}x ${y}`));
      if (n >= 0) { if (resto > 0) l[n] = l[n].replace(/^[\d.]+x/, `${resto}x`); else l.splice(n, 1); ops.push({ t: "upd", c: "produtos", id: dono.id, d: { obs: l.join("; ") } }); }
    }
    return ops;
  }
  function modalDesvincular(m) {
    const peca = porId("produtos", m.produtoId), dono = porId("produtos", m.origemId);
    modal(`<h2>Desvincular peça</h2><p><b>${esc(peca?.nome || "Peça excluída")}</b><br>sai de<br><b>${esc(dono?.nome || "")}</b></p>
      ${m.qtd > 1 ? `<label for="q">Quantidade (tem ${valIn(m.qtd)} dentro)</label>${campoQtd(`id="q"`, valIn(m.qtd), { max: m.qtd })}` : ""}
      <p class="peq mut">A peça volta a ficar disponível no estoque e o custo dela sai ${m.origem === "montagem" ? "do PC" : "do produto"}.</p>
      <div class="acoes"><button class="btn pri" id="ok">Desvincular</button><button class="btn" data-fechar>Cancelar</button></div>`, el => {
      el.querySelector("#ok").onclick = async ev => {
        const q = m.qtd > 1 ? numIn(el.querySelector("#q").value) : m.qtd;
        if (q <= 0) return toast("Coloque a quantidade"); if (q > m.qtd) return toast(`Só tem ${valIn(m.qtd)} dentro`);
        ev.target.disabled = true;
        try { await gravar(opsDesvincular(m, q)); fecharModal(); toast("Peça desvinculada"); } catch (x) { ev.target.disabled = false; falha(x); }
      };
    });
  }
  const opcoesCat = sel => CATS_ESTOQUE.map(c => `<option ${c === sel ? "selected" : ""}>${c}</option>`).join("");
  const separadas = id => k.oss().filter(o => o.status !== "entregue" && o.orcamento?.situacao === "aprovado")
    .reduce((s, o) => s + (o.orcamento.itens || []).filter(i => i.produtoId === id).length, 0);
  const movsDe = (origem, id) => D.movs.filter(m => m.origem === origem && m.origemId === id);
  const apagarMovs = (origem, id) => movsDe(origem, id).map(m => ({ t: "del", c: "movs", id: m.id }));
  const novoMov = (id, d) => ({ t: "set", c: "movs", id, d: { obs: "", valorUn: 0, origem: "manual", origemId: "", criado: Date.now(), ...d } });

  /* ================= parcelas e contas a receber ================= */
  const aberto = c => cent(soma((c.parcelas || []).filter(p => !p.pago), p => p.valor));
  const totalConta = c => cent(soma(c.parcelas || [], p => p.valor));
  const proxima = c => (c.parcelas || []).filter(p => !p.pago).sort((a, b) => (a.venc || "9").localeCompare(b.venc || "9"))[0];
  const somaMeses = (iso, n) => {
    const d = parseIso(iso), dia = d.getDate(), alvo = new Date(d.getFullYear(), d.getMonth() + n, 1);
    alvo.setDate(Math.min(dia, new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()));
    return isoDe(alvo);
  };
  function gerarParcelas({ total, entrada, n, venc, data }) {
    const ps = [], ent = Math.min(cent(entrada), cent(total)), resta = Math.round((total - ent) * 100);
    if (ent > 0) ps.push({ rot: "Entrada", venc: data, valor: ent, pago: true, pagoEm: data });
    n = Math.max(1, Math.floor(n) || 1);
    if (resta > 0) for (let i = 0; i < n; i++) {
      const v = i < n - 1 ? Math.floor(resta / n) : resta - Math.floor(resta / n) * (n - 1);
      ps.push({ rot: `${i + 1}/${n}`, venc: somaMeses(venc || data, i), valor: v / 100, pago: false, pagoEm: "" });
    }
    return ps;
  }
  // recebe uma parcela; o que faltar ou sobrar vai para as próximas
  function receber(parcelas, i, valor, data, forma) {
    const ps = limpo(parcelas), p = ps[i];
    let dif = cent(p.valor - valor);
    Object.assign(p, { valor: cent(valor), pago: true, pagoEm: data, forma });
    const outras = ps.filter((x, j) => j !== i && !x.pago).sort((a, b) => (a.venc || "9").localeCompare(b.venc || "9"));
    if (dif > 0) { if (outras[0]) outras[0].valor = cent(outras[0].valor + dif); else ps.push({ rot: "Restante", venc: p.venc, valor: dif, pago: false, pagoEm: "" }); }
    for (const o of outras) { if (dif >= 0) break; const usa = Math.min(o.valor, -dif); o.valor = cent(o.valor - usa); dif = cent(dif + usa); }
    return ps.filter(x => x.pago || x.valor > 0);
  }
  const htmlParcelas = ini => `<div class="grade2">
      <div><label for="pEnt">Entrada já recebida</label><input id="pEnt" inputmode="decimal" value="0"></div>
      <div><label for="pN">Nº de parcelas do restante</label>${campoQtd(`id="pN"`, 1)}</div>
      <div><label for="pVenc">1º vencimento</label><input id="pVenc" type="date" value="${somaMeses(ini || hoje(), 1)}"></div></div>`;
  const lerParcelas = (raiz, total, data) => gerarParcelas({ total, data, entrada: numIn(raiz.querySelector("#pEnt").value), n: parseInt(raiz.querySelector("#pN").value), venc: raiz.querySelector("#pVenc").value });

  /* ================= ligação com as ordens de serviço ================= */
  function opsEntregaOS(os, data, valor, parcelas) {
    const ops = [];
    if (os.orcamento?.situacao !== "recusado") (os.orcamento?.itens || []).forEach((i, n) => {
      if (i.produtoId) ops.push(novoMov(`os_${os.id}_${n}`, { data, tipo: "saida", produtoId: i.produtoId, qtd: 1, obs: `OS ${k.numOS(os.num)} – ${os.clienteNome}`, origem: "os", origemId: os.id }));
    });
    if (parcelas?.length) ops.push({ t: "set", c: "contas", id: `os_${os.id}`, d: { nome: os.clienteNome, clienteId: os.clienteId || "", fone: k.cliPorId(os.clienteId)?.fone || os.clienteFone || "", item: `OS ${k.numOS(os.num)} – ${k.aparelho(os)}`, parcelas, obs: "", data, origem: "os", origemId: os.id, criado: Date.now() } });
    return ops;
  }
  const opsDesfazerOS = id => [...apagarMovs("os", id), ...(porId("contas", `os_${id}`) ? [{ t: "del", c: "contas", id: `os_${id}` }] : [])];

  /* ================= lucro ================= */
  const osEntregues = () => k.oss().filter(o => o.status === "entregue" && o.entregueEm);
  function resumo(quando) { // começo da data ("2027-01") ou função que diz se a data entra
    const entra = typeof quando === "function" ? d => quando(String(d || "")) : d => String(d).startsWith(quando);
    const v = D.vendas.filter(x => entra(x.data)), o = osEntregues().filter(x => entra(x.entregueEm)).map(x => k.calc(x));
    const compras = soma(D.compras.filter(x => entra(x.data)), x => x.valor);
    const bruto = soma(v, x => x.valor) + soma(o, x => x.total), custo = soma(v, x => x.custo) + soma(o, x => x.custo);
    const baixas = soma(D.movs.filter(m => m.motivo && MOTIVOS.includes(m.motivo) && entra(m.data)), m => m.qtd * m.custoUn);
    const cat = {};
    for (const x of v) { const c = x.categoria || "Sem categoria"; cat[c] = (cat[c] || 0) + x.valor - x.custo; }
    if (o.length) cat["Serviço"] = (cat["Serviço"] || 0) + soma(o, x => x.lucro);
    if (baixas) cat["Baixas do estoque"] = -baixas;
    return { bruto, custo, baixas, lucro: bruto - custo - baixas, compras, saldo: bruto - compras, cat, n: v.length + o.length + (baixas ? 1 : 0) };
  }
  const nomeMes = ym => parseIso(ym + "-01").toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const mesVizinho = (ym, n) => somaMeses(ym + "-01", n).slice(0, 7);
  const barraMes = (rt, ym) => `<div class="entre mes"><a class="btn peq" href="#/${rt}?m=${mesVizinho(ym, -1)}" aria-label="Mês anterior">←</a><b>${nomeMes(ym)}</b><a class="btn peq" href="#/${rt}?m=${mesVizinho(ym, 1)}" aria-label="Próximo mês">→</a></div>`;
  const mesDaRota = q => /^\d{4}-\d{2}$/.test(q.get("m") || "") ? q.get("m") : hoje().slice(0, 7);

  /* ================= escolha de peças do estoque ================= */
  function escolherPeca(aoEscolher, { novo = false, comSaldo = true, titulo = "Peça do estoque", fora = "", so = () => true } = {}) {
    modal(`<h2>${titulo}</h2><input id="bp" type="search" placeholder="Buscar peça"><div class="lista" id="lp" style="margin-top:10px"></div>
      <div class="acoes"><button type="button" class="btn" data-fechar>Fechar</button></div>`, m => {
      const inp = m.querySelector("#bp"), lp = m.querySelector("#lp"), vinc = vinculos(); let sug = [];
      const des = () => {
        const t = semAcento(inp.value.trim()).split(/\s+/).filter(Boolean);
        const l = D.produtos.filter(p => p.id !== fora && so(p) && t.every(x => semAcento([p.nome, marcaDe(p), capacidadeDe(p)].join(" ")).includes(x))).map(p => [p, est(p.id), vinc.get(p.id) || []])
          .filter(([, e, v]) => !comSaldo || e.saldo > 0 || v.length).sort((a, b) => (b[1].saldo > 0) - (a[1].saldo > 0)).slice(0, 80); // disponíveis primeiro
        lp.innerHTML = l.map(([p, e, v]) => `<button type="button" class="item ${comSaldo && e.saldo <= 0 ? "presa" : ""}" data-p="${p.id}" ${comSaldo && e.saldo <= 0 ? "disabled" : ""} style="text-align:left;font:inherit"><div class="meio"><div class="l1">${esc(p.nome)}</div><div class="l2">${esc([marcaCap(p), p.condicao].filter(Boolean).join(" · "))} · custo ${reais(e.medio)}</div>${linhaPresa(v, e.saldo)}</div><b>${comSaldo && e.saldo <= 0 ? disponiveis(0) : v.length ? disponiveis(e.saldo) : `${e.saldo} un.`}</b></button>`).join("")
          + (novo && inp.value.trim() ? `<button type="button" class="btn" id="np">+ Cadastrar "${esc(inp.value.trim())}"</button>` + (sug = sugestoes(inp.value, "", [])).map((s, n) => `<button type="button" class="btn" data-sug="${n}">+ ${esc(rotSug(s))}</button>`).join("") : "")
          || `<p class="mut">${novo ? "Digite o nome para buscar ou cadastrar." : "Nada com saldo encontrado. Se ainda não está no estoque, cadastre primeiro pelo + do Estoque."}</p>`;
      };
      inp.oninput = des; des(); inp.focus();
      lp.onclick = e => {
        const b = e.target.closest("[data-p]"), n = e.target.closest("#np"), g = e.target.closest("[data-sug]");
        if (b) { const p = porId("produtos", b.dataset.p); fecharModal(); aoEscolher(p, est(p.id)); }
        else if (n) { const nome = inp.value.trim(); fecharModal(); aoEscolher({ id: "", nome, condicao: "Novo", ...deduzir(nome, marcasProprias()) }, { medio: 0, saldo: 0 }); }
        else if (g) { fecharModal(); aoEscolher({ id: "", condicao: "Novo", ...sug[+g.dataset.sug] }, { medio: 0, saldo: 0 }); }
      };
    });
  }
  // lista editável de peças que saem do estoque, dentro de um formulário
  function editorPecas(caixa, itens, { proprio = {}, so, titulo, detalhe = () => "" } = {}, mudou = () => {}) {
    const desenhar = () => {
      caixa.innerHTML = itens.map((i, n) => {
        const livre = i.produtoId ? est(i.produtoId).saldo + (proprio[i.produtoId] || 0) : 0;
        const falta = soma(itens.filter(x => x.produtoId === i.produtoId), x => x.qtd) > livre;
        return `<div style="border-bottom:1px solid var(--linha);padding:8px 0">
          <div class="entre"><b>${esc(i.nome)}</b><button type="button" class="btn peq perigo" data-rem="${n}" aria-label="Remover">✕</button></div>${detalhe(i)}
          <div class="grade2" style="grid-template-columns:1fr 1fr;margin-top:4px">
            <div><label style="margin-top:0">Quantidade</label>${campoQtd(`data-n="${n}" data-c="qtd"`, valIn(i.qtd))}</div>
            <div><label style="margin-top:0">Custo por unidade</label><input data-n="${n}" data-c="custoUn" inputmode="decimal" value="${valIn(i.custoUn)}"></div></div>
          ${falta ? `<div class="peq" style="color:#fca5a5;margin-top:4px">Só tem ${livre} no estoque. Dá para salvar, mas o saldo fica negativo.</div>` : ""}</div>`;
      }).join("");
      mudou();
    };
    caixa.addEventListener("input", e => { const { n, c } = e.target.dataset; if (!c) return; itens[n][c] = numIn(e.target.value); mudou(); });
    caixa.addEventListener("change", e => { if (e.target.dataset.c === "qtd") desenhar(); });
    caixa.addEventListener("click", e => { const b = e.target.closest("[data-rem]"); if (b) { itens.splice(+b.dataset.rem, 1); desenhar(); } });
    desenhar();
    return {
      adicionar: () => escolherPeca((p, e) => {
        const ja = p.id && itens.find(i => i.produtoId === p.id);
        if (ja) ja.qtd++; else itens.push({ produtoId: p.id, nome: nomeCompleto(p), qtd: 1, custoUn: cent(e.medio) });
        desenhar();
      }, { so, titulo })
    };
  }
  /* peças que entram por uma compra. valor unitário = valor total ÷ quantidade da compra.
     Uma peça segue esse valor até a pessoa digitar o total dela (manual); o resto da compra se divide entre as outras. */
  function editorEntrada(caixa, itens, { inpQtd, inpTotal, unit, desfazer, mudou = () => {} }, qtdDefinida) {
    const qtdCompra = () => Math.max(0, numIn(inpQtd.value)), el = (n, c) => caixa.querySelector(`[data-n="${n}"][data-c="${c}"]`);
    const por = i => i.qtd > 0 ? `${reais(i.custoUn)} cada` : "";
    function calcular() {
      const total = numIn(inpTotal.value), Q = qtdCompra(), fixas = itens.filter(i => i.manual);
      const base = Q - soma(fixas, i => i.qtd), un = base > 0 ? Math.max(0, total - soma(fixas, i => i.tot)) / base : 0;
      itens.forEach((i, n) => {
        if (i.manual) i.custoUn = i.qtd > 0 ? i.tot / i.qtd : 0;
        else { i.custoUn = un; i.tot = un * i.qtd; const x = el(n, "tot"); if (x) x.value = valIn(i.tot); }
        const u = caixa.querySelector(`[data-un="${n}"]`); if (u) u.textContent = por(i);
      });
      unit.textContent = Q > 0 && total > 0 ? `Valor unitário: ${reais(total / Q)}` : "";
      const pecas = soma(itens, i => i.tot), av = caixa.querySelector("#avEnt");
      if (av) av.textContent = total > 0 && (pecas > total + 0.05 || (soma(itens, i => i.qtd) >= Q && total - pecas > 0.05)) ? `As peças somam ${reais(pecas)}, mas a compra foi de ${reais(total)}.` : "";
      const b = caixa.querySelector("#igual"); if (b) b.hidden = !fixas.length;
    }
    const capItem = n => { const inp = el(n, "capacidade"), i = itens[n]; if (inp) verCap(inp.closest("[data-cap]"), i.categoria || adivinhar(i.nome), i.nome); };
    function acertarQtd() { // a quantidade da compra acompanha as peças, e nunca fica menor que a soma delas
      const s = soma(itens, i => i.qtd);
      if (s > qtdCompra() || (itens.length && !qtdDefinida)) inpQtd.value = valIn(s);
    }
    function desenhar() {
      caixa.innerHTML = itens.map((i, n) => `<div style="border-bottom:1px solid var(--linha);padding:8px 0">
        <div class="entre"><b>${esc(i.nome)}</b><button type="button" class="btn peq perigo" data-rem="${n}" aria-label="Remover">✕</button></div>
        <div class="grade2" style="grid-template-columns:1fr 1fr;margin-top:4px">
          <div><label style="margin-top:0">Quantidade</label>${campoQtd(`data-n="${n}" data-c="qtd"`, valIn(i.qtd))}</div>
          <div><label style="margin-top:0">Valor total desta peça</label><input data-n="${n}" data-c="tot" inputmode="decimal" value="${valIn(i.tot)}"></div>
          ${i.produtoId ? "" : `<div><label style="margin-top:0">Marca (opcional)</label><input data-n="${n}" data-c="marca" list="dlm" value="${esc(i.marca || "")}" placeholder="Sem marca"></div>
          <div><label style="margin-top:0">Condição</label><select data-n="${n}" data-c="condicao">${["Novo", "Usado"].map(c => `<option ${i.condicao === c ? "selected" : ""}>${c}</option>`).join("")}</select></div>
          <div><label style="margin-top:0">Categoria</label><select data-n="${n}" data-c="categoria">${opcoesCat(i.categoria || adivinhar(i.nome))}</select></div>${campoCap(i.capacidade, `data-n="${n}"`)}`}</div>${i.produtoId && porId("produtos", i.produtoId) ? `<div class="peq mut">${esc(marcaCap(porId("produtos", i.produtoId)))}</div>` : ""}
        <div class="peq mut" data-un="${n}" style="margin-top:4px"></div>
        ${i.chegouEm ? `<div class="peq" style="margin-top:4px">✓ Chegou em ${dataBR(i.chegouEm)}${desfazer ? ` <button type="button" class="btn peq" data-desf="${n}">Desfazer chegada</button>` : ""}</div>` : i.situacao ? `<div class="peq" style="margin-top:4px">${SITUACOES[i.situacao]}${i.nota ? ": " + esc(i.nota) : ""}</div>` : ""}</div>`).join("")
        + `<div class="peq" id="avEnt" style="color:#fca5a5;margin-top:6px"></div><button type="button" class="btn peq" id="igual" hidden style="margin-top:6px">Dividir por igual</button>`;
      itens.forEach((_, n) => capItem(n)); calcular(); mudou();
    }
    caixa.addEventListener("input", e => {
      const { n, c } = e.target.dataset, i = itens[n]; if (!c) return;
      if (["condicao", "categoria", "marca", "capacidade"].includes(c)) { i[c] = e.target.value; if (c === "categoria" || c === "capacidade") capItem(n); return; }
      i[c] = numIn(e.target.value); if (c === "tot") i.manual = true; else { i.qtdManual = true; acertarQtd(); }
      calcular();
    });
    caixa.addEventListener("click", e => {
      tocarCap(e);
      const b = e.target.closest("[data-rem]"), volta = e.target.closest("[data-desf]");
      if (b) { itens.splice(+b.dataset.rem, 1); acertarQtd(); desenhar(); }
      else if (volta) { itens[volta.dataset.desf].chegouEm = ""; desenhar(); }
      else if (e.target.closest("#igual")) { itens.forEach(i => { i.manual = false; }); desenhar(); }
    });
    inpQtd.addEventListener("input", () => {
      qtdDefinida = true;
      if (itens.length === 1 && !itens[0].qtdManual) { itens[0].qtd = qtdCompra(); el(0, "qtd").value = inpQtd.value; }
      calcular();
    });
    inpQtd.addEventListener("change", () => { if (qtdCompra() <= 0) inpQtd.value = "1"; if (itens.length === 1 && !itens[0].qtdManual) { itens[0].qtd = qtdCompra(); el(0, "qtd").value = inpQtd.value; } acertarQtd(); calcular(); });
    inpTotal.addEventListener("input", calcular);
    // compra já gravada: mantém o custo que cada peça tinha
    const un0 = qtdCompra() > 0 ? numIn(inpTotal.value) / qtdCompra() : 0;
    itens.forEach(i => { i.tot = i.qtd * i.custoUn; i.manual = Math.abs(i.custoUn - un0) > 0.006; i.qtdManual = i.qtd !== qtdCompra(); });
    desenhar();
    return {
      fechar: () => { acertarQtd(); calcular(); return qtdCompra() || 1; },
      adicionar: () => escolherPeca(p => {
        const ja = p.id && itens.find(i => i.produtoId === p.id && !i.chegouEm && !i.situacao);
        if (ja) { ja.qtd++; ja.qtdManual = true; }
        else itens.push({ produtoId: p.id, nome: p.nome, marca: p.marca || "", capacidade: p.capacidade || "", ...(p.id ? {} : { categoria: p.categoria }), condicao: p.condicao || "Novo", qtd: itens.length ? 1 : qtdCompra() || 1, custoUn: 0, tot: 0 });
        acertarQtd(); desenhar();
      }, { novo: true, comSaldo: false })
    };
  }
  const custoPecas = itens => cent(soma(itens, i => i.qtd * i.custoUn));

  /* ================= vendas ================= */
  // tudo o que está dentro de um produto (PC montado, SSD num notebook), mesmo depois de vendido
  const composicao = (id, vistos = []) => vistos.includes(id) ? [] : D.movs.filter(m => ehLigacao(m) && m.origemId === id).flatMap(m => {
    const p = porId("produtos", m.produtoId);
    return [{ nome: p ? nomeCompleto(p) : "Peça excluída", qtd: m.qtd }, ...composicao(m.produtoId, [...vistos, id])];
  });
  // a venda guarda a lista de peças do dia em que foi salva; nas vendas antigas, vem das movimentações
  const pecasDoItem = i => i.pecas || composicao(i.produtoId);
  const comQtd = x => `${x.qtd > 1 ? `${valIn(x.qtd)}x ` : ""}${x.nome}`;
  const nomeDaVenda = itens => itens.filter(i => i.qtd > 0).map(comQtd).join(" + ");
  function produtosDaVenda(v) { // vazio quando o nome da venda já diz tudo
    const itens = v.itens || [], dentro = itens.map(pecasDoItem);
    if (!itens.length || (nomeDaVenda(itens) === v.item && !dentro.some(l => l.length))) return "";
    return itens.map((i, n) => comQtd(i) + (dentro[n].length ? ` (${dentro[n].map(comQtd).join(", ")})` : "")).join(" + ");
  }
  const itemVenda = v => { const saiu = produtosDaVenda(v); return `<a class="item" href="#/vendas/${v.id}"><div class="meio"><div class="l1">${esc(v.item)}</div>
    <div class="l2">${dataBR(v.data)} · ${esc(v.categoria || "Sem categoria")}${v.clienteNome ? " · " + esc(v.clienteNome) : ""}</div>${saiu ? `<div class="l2">Saiu: ${esc(saiu)}</div>` : ""}</div>
    <div style="text-align:right"><b>${reais(v.valor)}</b><div class="peq mut">lucro ${reais(v.valor - v.custo)}</div></div></a>`; };
  const itemOSVenda = o => { const c = k.calc(o); return `<a class="item" href="#/os/${o.id}"><div class="meio"><div class="l1">OS ${k.numOS(o.num)} · ${esc(o.clienteNome)} · ${esc(k.aparelho(o))}</div>
    <div class="l2">${dataBR(o.entregueEm)} · Serviço (ordem de serviço)</div></div><div style="text-align:right"><b>${reais(c.total)}</b><div class="peq mut">lucro ${reais(c.lucro)}</div></div></a>`; };
  function telaVendas(q) {
    const ym = mesDaRota(q), r = resumo(ym); let busca = "";
    const desenhar = () => {
      const t = semAcento(busca.trim());
      const l = D.vendas.filter(v => t ? semAcento([v.item, produtosDaVenda(v), v.obs, v.categoria, v.clienteNome].join(" ")).includes(t) : v.data.startsWith(ym)).map(v => [v.data, v.criado || 0, itemVenda(v)])
        .concat(osEntregues().filter(o => t ? semAcento([o.clienteNome, o.marca, o.modelo, o.defeito].join(" ")).includes(t) : o.entregueEm.startsWith(ym)).map(o => [o.entregueEm, o.criado || 0, itemOSVenda(o)]));
      l.sort((a, b) => b[0].localeCompare(a[0]) || b[1] - a[1]);
      $("#lista").innerHTML = listaLonga(l.map(x => x[2]), 20) || `<div class="vazio">${k.VAZIO_IMG}${t ? "Nenhuma venda encontrada." : "Nenhuma venda neste mês. Toque em <b>+</b> para registrar."}</div>`;
    };
    $app.innerHTML = topo("Vendas", "#/inicio") + barraMes("vendas", ym) + `
      <a class="card" href="#/faturamento?m=${ym}" style="display:block;color:inherit;text-decoration:none"><div class="entre"><div><div class="mut peq">Vendido no mês</div><span class="total">${reais(r.bruto)}</span></div>
        <div style="text-align:right"><div class="mut peq">Lucro</div><span class="total">${reais(r.lucro)}</span></div></div></a>
      <input class="busca" id="busca" type="search" placeholder="Buscar em todos os meses">
      <div class="lista" id="lista"></div>
      <button class="fab" data-ir="#/vendas/nova" aria-label="Nova venda">+</button>` + nav("inicio");
    $("#busca").oninput = e => { busca = e.target.value; desenhar(); };
    desenhar();
  }

  /* ================= faturamento, lucro e saldo =================
     Lucro = faturado − custo do que foi vendido − baixas. Saldo = faturado − compras do período.
     Faturado = vendas pela data da venda + OS pela data da entrega (igual ao "bruto" do resumo). Compras e custos não entram.
     "Falta receber" só olha as contas ligadas a essas vendas e OS; as contas avulsas e as da planilha ficam em Contas a receber. */
  function lancamentosFat(de, ate) {
    const dentro = d => String(d || "") >= de && String(d || "") <= ate, l = [];
    for (const v of D.vendas) if (dentro(v.data)) {
      const c = porId("contas", `venda_${v.id}`), valor = +v.valor || 0;
      l.push({ data: v.data, criado: v.criado || 0, valor, cat: v.categoria || "Sem categoria", forma: v.forma || "Não informado", falta: c ? Math.min(aberto(c), valor) : 0, html: () => itemVenda(v) });
    }
    for (const o of osEntregues()) if (dentro(o.entregueEm)) {
      const c = porId("contas", `os_${o.id}`), valor = k.calc(o).total;
      l.push({ data: o.entregueEm, criado: o.criado || 0, valor, cat: "Serviço", forma: o.pagamento?.forma || "Não informado", falta: c ? Math.min(aberto(c), valor) : o.pagamento?.pago === false ? valor : 0, html: () => itemOSVenda(o) });
    }
    return l.filter(x => x.valor).sort((a, b) => b.data.localeCompare(a.data) || b.criado - a.criado);
  }
  // colunas do gráfico: por dia até 31 dias, por mês até 2 anos, por ano acima disso
  function colunasFat(l, de, ate) {
    const dias = Math.round((parseIso(ate) - parseIso(de)) / 864e5) + 1, n = dias <= 31 ? 10 : dias <= 731 ? 7 : 4, cols = [];
    const tot = {}; for (const x of l) { const c = x.data.slice(0, n); tot[c] = (tot[c] || 0) + x.valor; }
    if (n === 10) for (let d = parseIso(de); isoDe(d) <= ate; d.setDate(d.getDate() + 1)) { const c = isoDe(d); cols.push({ nome: dataBR(c), curto: String(d.getDate()) }); cols.at(-1).valor = tot[c] || 0; }
    else if (n === 7) for (let ym = de.slice(0, 7); ym <= ate.slice(0, 7); ym = mesVizinho(ym, 1)) cols.push({ nome: nomeMes(ym), curto: parseIso(ym + "-01").toLocaleDateString("pt-BR", { month: "short" }).slice(0, 3), ym, valor: tot[ym] || 0 });
    else for (let a = +de.slice(0, 4); a <= +ate.slice(0, 4); a++) cols.push({ nome: String(a), curto: String(a), valor: tot[a] || 0 });
    return cols;
  }
  function graficoFat(cols) {
    const max = Math.max(...cols.map(c => c.valor)), salto = Math.ceil(cols.length / 12), maior = cols.find(c => c.valor === max);
    return `<div class="graf"><div class="graf-dica" aria-live="polite"><span>Maior: ${maior.nome}</span><b>${reais(max)}</b></div>
      <div class="graf-cols">${cols.map(c => `<button type="button" data-nome="${c.nome}" data-valor="${reais(c.valor)}" aria-label="${c.nome}: ${reais(c.valor)}"><i style="height:${c.valor > 0 ? Math.max(2, c.valor / max * 100) : 0}%"></i></button>`).join("")}</div>
      <div class="graf-rot" aria-hidden="true">${cols.map((c, i) => `<span>${i % salto ? "" : c.curto}</span>`).join("")}</div></div>`;
  }
  const partesFat = (l, campo, lucros) => {
    const t = {}, total = soma(l, x => x.valor); for (const x of l) t[x[campo]] = (t[x[campo]] || 0) + x.valor;
    return Object.entries(t).sort((a, b) => b[1] - a[1]).map(([n, v]) => `<div class="fatia"><div class="entre"><span>${esc(n)}</span><span><b>${reais(v)}</b> <span class="mut peq">${Math.round(v / total * 100)}%</span></span></div>${lucros ? `<div class="peq mut">lucro ${reais(lucros[n])}</div>` : ""}<div class="trilho"><i style="width:${Math.max(1, v / total * 100)}%"></i></div></div>`).join("");
  };
  function telaFaturamento(q) {
    const ehData = s => /^\d{4}-\d{2}-\d{2}$/.test(s || ""), agora = hoje(), anoAtual = agora.slice(0, 4);
    const modo = q.has("de") ? "periodo" : q.has("a") ? "ano" : "mes", ym = mesDaRota(q), ano = /^\d{4}$/.test(q.get("a") || "") ? q.get("a") : anoAtual;
    let de, ate, antes = null, nomeAntes = "", barra;
    if (modo === "periodo") {
      [de, ate] = [ehData(q.get("de")) ? q.get("de") : agora.slice(0, 8) + "01", ehData(q.get("ate")) ? q.get("ate") : agora].sort();
      barra = `<div class="card"><div class="grade2"><div><label for="de" style="margin-top:0">De</label><input id="de" type="date" value="${de}"></div><div><label for="ate" style="margin-top:0">Até</label><input id="ate" type="date" value="${ate}"></div></div><button class="btn pri peq" id="ver" style="margin-top:10px">Ver período</button></div>`;
    } else {
      // mês ou ano em andamento se compara só até o mesmo dia do anterior
      const atual = modo === "mes" ? ym === agora.slice(0, 7) : ano === anoAtual, volta = modo === "mes" ? 1 : 12;
      de = modo === "mes" ? ym + "-01" : ano + "-01-01"; ate = somaMeses(de, volta); ate = isoDe(new Date(parseIso(ate).getTime() - 432e5));
      const de0 = somaMeses(de, -volta); antes = [de0, atual ? somaMeses(agora, -volta) : isoDe(new Date(parseIso(de).getTime() - 432e5))];
      nomeAntes = (modo === "mes" ? nomeMes(de0.slice(0, 7)) : de0.slice(0, 4)) + (atual ? " até o mesmo dia" : "");
      barra = modo === "mes" ? barraMes("faturamento", ym) : `<div class="entre mes"><a class="btn peq" href="#/faturamento?a=${+ano - 1}" aria-label="Ano anterior">←</a><b>${ano}</b><a class="btn peq" href="#/faturamento?a=${+ano + 1}" aria-label="Próximo ano">→</a></div>`;
    }
    const l = lancamentosFat(de, ate), total = soma(l, x => x.valor), falta = cent(soma(l, x => x.falta)), cols = colunasFat(l, de, ate);
    const t0 = antes ? soma(lancamentosFat(...antes), x => x.valor) : 0, dif = t0 ? Math.round((total - t0) / t0 * 100) : 0;
    const compara = !antes ? "" : !t0 ? `Nada faturado em ${nomeAntes}` : dif === 0 ? `Igual a ${nomeAntes} (${reais(t0)})` : `<b class="${dif > 0 ? "sobe" : "desce"}">${dif > 0 ? "▲" : "▼"} ${Math.abs(dif)}%</b> em relação a ${nomeAntes} (${reais(t0)})`;
    const avulsas = cent(soma(D.contas.filter(c => c.origem !== "venda" && c.origem !== "os"), aberto)); // não dá para saber de qual venda são
    const noPeriodo = d => d >= de && d <= ate, r = resumo(noPeriodo), doQue = { mes: "do mês", ano: "do ano", periodo: "do período" }[modo];
    const meses = cols[0].ym ? cols.map(c => [c, resumo(d => noPeriodo(d) && d.startsWith(c.ym))]).filter(([, x]) => x.n || x.compras).reverse() : [];
    const conta = (titulo, valor, linhas, nota) => `<div class="card"><div class="mut peq">${titulo}</div><span class="total ${valor < 0 ? "desce" : ""}">${reais(valor)}</span>
      <table class="tab peq">${linhas.map(([n, v]) => `<tr><td>${n}</td><td class="v">${reais(v)}</td></tr>`).join("")}</table><p class="peq mut" style="margin-bottom:0">${nota}</p></div>`;
    const chip = (m, href, t) => `<a class="chip ${modo === m ? "sel" : ""}" href="#/faturamento${href}" style="text-decoration:none">${t}</a>`;
    $app.innerHTML = topo("Faturamento") + `
      <div class="chips">${chip("mes", "", "Mês")}${chip("ano", `?a=${anoAtual}`, "Ano")}${chip("periodo", `?de=${agora.slice(0, 8)}01&ate=${agora}`, "Escolher datas")}</div>${barra}
      <div class="card destaque"><div class="mut peq">Faturado no período</div><div class="grande">${reais(total)}</div>${compara ? `<div class="peq">${compara}</div>` : ""}
        <div class="trio"><div><div class="mut peq">Vendas e OS</div><b>${l.length}</b></div><div><div class="mut peq">Valor médio</div><b>${reais(l.length ? total / l.length : 0)}</b></div><div><div class="mut peq">Já recebido</div><b>${reais(total - falta)}</b></div><div><div class="mut peq">Falta receber</div><b>${reais(falta)}</b></div></div></div>
      <div class="grade2 contas">${conta(`Lucro ${doQue}`, r.lucro, [["Faturado", r.bruto], ["− Custo do que foi vendido", r.custo], ...(r.baixas ? [["− Garantia, defeito e perda", r.baixas]] : [])], "Só conta o custo do que saiu.")}
      ${conta(`Saldo ${doQue}`, r.saldo, [["Faturado", r.bruto], ["− Compras", r.compras]], `Conta todas as compras, inclusive ferramentas e o que ainda está no estoque.${modo === "ano" ? ` Desde o começo: ${reais(resumo("").saldo)}.` : ""}`)}</div>
      ${l.length ? `<div class="card"><h3>${cols[0].ym ? "Por mês" : cols[0].curto.length === 4 ? "Por ano" : "Por dia"}</h3>${graficoFat(cols)}</div>
      <div class="card"><h3>Por categoria</h3>${partesFat(l, "cat", r.cat)}</div>
      <div class="card"><h3>Por forma de pagamento</h3>${partesFat(l, "forma")}</div>
      <h3>Vendas e OS do período</h3><div class="lista">${listaLonga(l.map(x => x.html()), 10)}</div>` : `<div class="vazio">${k.VAZIO_IMG}Nada faturado neste período.</div>`}
      ${meses.length ? `<h3 style="margin-top:14px">Mês a mês</h3><div class="lista">${meses.map(([c, x]) => `<a class="item" href="#/faturamento?m=${c.ym}"><div class="meio"><div class="l1">${c.nome}</div><div class="l2">lucro ${reais(x.lucro)} · saldo ${reais(x.saldo)}</div></div><b>${reais(x.bruto)}</b></a>`).join("")}</div>` : ""}
      <div class="lin" style="margin-top:14px">${modo === "mes" ? `<a class="btn peq" href="#/vendas?m=${ym}">Ver vendas do mês</a><a class="btn peq" href="#/compras?m=${ym}">Ver compras do mês</a>` : ""}</div>
      <p class="peq mut">Faturado é o valor das vendas e das OS entregues, antes de descontar custos e compras.${avulsas > 0 ? ` "Falta receber" não inclui ${reais(avulsas)} de contas da planilha ou lançadas à mão, que estão em <a href="#/receber">Contas a receber</a>.` : ""}</p>` + nav("faturamento");
    $app.querySelectorAll(".graf-cols button").forEach(b => b.onclick = b.onmouseenter = b.onfocus = () => {
      $(".graf-cols .sel")?.classList.remove("sel"); b.classList.add("sel");
      $(".graf-dica span").textContent = b.dataset.nome; $(".graf-dica b").textContent = b.dataset.valor;
    });
    $("#ver")?.addEventListener("click", () => { const a = $("#de").value, b = $("#ate").value; if (!a || !b) return toast("Coloque as duas datas"); ir(`#/faturamento?de=${a}&ate=${b}`); });
  }

  let rascunho = null; // venda começada em outra tela (Montar PC ou página do produto)
  function telaFormVenda(id) {
    const v = id ? porId("vendas", id) : null;
    if (id && !v) return ir("#/vendas");
    k.editando(true);
    const o = v || { data: hoje(), categoria: "PC gamer", custo: 0, valor: 0, ...(rascunho || {}) };
    rascunho = null;
    const itens = limpo(o.itens || []), proprio = {}, veioPronta = !!o.categoriaPronta;
    if (v) for (const i of itens) proprio[i.produtoId] = (proprio[i.produtoId] || 0) + i.qtd;
    const conta = v && porId("contas", `venda_${v.id}`);
    $app.innerHTML = topo(v ? "Venda" : "Nova venda", `#/vendas?m=${o.data.slice(0, 7)}`) + `<form id="f" autocomplete="off">
      <div class="card"><h3>O que saiu do estoque</h3><div id="pecas"></div>
        <button type="button" class="btn pri" id="addPeca" style="margin-top:8px">+ Escolher do estoque</button>
        <p class="peq mut">Escolha a peça, o aparelho ou o PC montado: o nome da venda se preenche sozinho. Tudo daqui sai do estoque ao salvar.</p></div>
      <div class="card"><label for="item" style="margin-top:0">Nome da venda</label><input id="item" value="${esc(o.item || "")}" placeholder="Só precisa digitar se não escolher do estoque">
        <div class="grade2"><div><label for="categoria">Categoria</label><select id="categoria">${[...CATEGORIAS, ...(o.categoria && !CATEGORIAS.includes(o.categoria) ? [o.categoria] : [])].map(c => `<option ${o.categoria === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
        <div><label for="data">Data</label><input id="data" type="date" required value="${esc(o.data)}"></div></div>
        <p class="peq mut">Conserto com ordem de serviço não precisa ser lançado aqui: ele entra sozinho quando a OS é entregue.</p></div>
      <div class="card"><h3>Valores</h3><div class="grade2">
        <div><label for="custo">Custo total</label><input id="custo" inputmode="decimal" value="${valIn(o.custo)}"></div>
        <div><label for="valor">Valor de venda</label><input id="valor" inputmode="decimal" required value="${o.valor ? valIn(o.valor) : ""}"></div></div>
        <div class="entre" style="margin-top:8px"><span class="peq mut" id="sug"></span><span>Lucro <b id="lucro"></b></span></div></div>
      <div class="card"><h3>Cliente e pagamento</h3><div class="grade2">
        <div><label for="cnome">Cliente (opcional)</label><input id="cnome" list="dlc" value="${esc(o.clienteNome || "")}"><datalist id="dlc">${k.clientes().map(c => `<option value="${esc(c.nome)}">`).join("")}</datalist></div>
        ${v ? "" : `<div><label for="forma">Pagamento</label><select id="forma">${k.PAGAMENTOS.map(p => `<option>${p}</option>`).join("")}</select></div>`}</div>
        ${v ? (conta ? `<p>Venda parcelada: <a href="#/receber/${conta.id}">ver parcelas</a>. Faltam ${reais(aberto(conta))}.</p>` : v.forma ? `<p class="peq mut">Pagamento: ${esc(v.forma)}</p>` : "") : `<div id="fiado" hidden>${htmlParcelas()}</div>`}
        <label for="obs">Observação</label><textarea id="obs">${esc(o.obs || "")}</textarea></div>
      <button class="btn pri bloco" type="submit">${v ? "Salvar alterações" : "Registrar venda"}</button></form>
      ${v ? `<button class="btn perigo" id="excluir" style="margin-top:14px">Excluir venda</button>` : ""}`;
    const lucro = () => {
      const c = numIn($("#custo").value), s = itens.length ? Math.ceil(custoPecas(itens) * (1 + (+cfg().margemPC || 0) / 100)) : 0;
      $("#lucro").textContent = reais(numIn($("#valor").value) - c);
      $("#sug").textContent = s ? `Com ${cfg().margemPC}% de margem: ${reais(s)}` : "";
    };
    // nome e categoria acompanham o que foi escolhido, até a pessoa mudar por conta própria
    let nomeAuto = nomeDaVenda(itens), mexeuCat = !!v || veioPronta;
    const preencher = () => {
      const n = nomeDaVenda(itens), atual = $("#item").value.trim();
      if (!atual || atual === nomeAuto) $("#item").value = n;
      nomeAuto = n;
      if (!mexeuCat && itens.length) $("#categoria").value = itens.some(i => { const p = porId("produtos", i.produtoId); return p && categoriaDe(p) === "PCs montados"; }) ? "PC gamer" : "Revenda";
    };
    $("#categoria").onchange = () => { mexeuCat = true; };
    const detalhe = i => { const l = pecasDoItem(i); return l.length ? `<div class="peq mut" style="margin-top:4px">Peças dentro dele:<br>${l.map(x => "• " + esc(comQtd(x))).join("<br>")}</div>` : ""; };
    let primeira = true;
    const ed = editorPecas($("#pecas"), itens, { proprio, detalhe }, () => { if (!primeira) $("#custo").value = valIn(custoPecas(itens)); if (!primeira || !v) preencher(); primeira = false; lucro(); });
    $("#addPeca").onclick = ed.adicionar;
    $("#custo").oninput = $("#valor").oninput = lucro;
    if (!v) $("#forma").onchange = e => { $("#fiado").hidden = !e.target.value.startsWith("A receber"); };
    $("#f").onsubmit = async ev => {
      ev.preventDefault(); const btn = ev.submitter; if (btn) btn.disabled = true;
      try {
        const vid = v?.id || novoId("vendas"), nome = $("#cnome").value.trim(), cli = k.clientes().find(c => semAcento(c.nome) === semAcento(nome));
        const usados = itens.filter(i => i.qtd > 0), item = $("#item").value.trim() || nomeDaVenda(usados);
        if (!item) { toast("Escolha um produto do estoque ou escreva o nome da venda"); if (btn) btn.disabled = false; return; }
        const d = { data: $("#data").value, item, categoria: $("#categoria").value, custo: cent(numIn($("#custo").value)), valor: cent(numIn($("#valor").value)), obs: $("#obs").value.trim(), clienteNome: nome, clienteId: cli?.id || "", itens: usados.map(i => { const pecas = pecasDoItem(i); return { produtoId: i.produtoId, nome: i.nome, qtd: i.qtd, custoUn: i.custoUn, ...(pecas.length ? { pecas } : {}) }; }) };
        const ops = [];
        if (v) ops.push({ t: "upd", c: "vendas", id: vid, d }, ...apagarMovs("venda", vid).filter(m => !usados.some((_, n) => m.id === `venda_${vid}_${n}`)));
        else {
          d.forma = $("#forma").value; d.criado = Date.now();
          if (d.forma.startsWith("A receber")) {
            if (!nome) { toast("Coloque o nome do cliente para vender fiado"); if (btn) btn.disabled = false; return; }
            ops.push({ t: "set", c: "contas", id: `venda_${vid}`, d: { nome, clienteId: d.clienteId, fone: cli?.fone || "", item: d.item, parcelas: lerParcelas($app, d.valor, d.data), obs: "", data: d.data, origem: "venda", origemId: vid, criado: Date.now() } });
          }
          ops.unshift({ t: "set", c: "vendas", id: vid, d });
        }
        usados.forEach((i, n) => ops.push(novoMov(`venda_${vid}_${n}`, { data: d.data, tipo: "saida", produtoId: i.produtoId, qtd: i.qtd, obs: `Venda: ${d.item}`, origem: "venda", origemId: vid })));
        await gravar(ops);
        toast("Venda salva"); trocarPara(`#/vendas?m=${d.data.slice(0, 7)}`);
        if (conta && cent(d.valor) !== totalConta(conta)) toast("Venda salva. Confira as parcelas: o valor mudou");
      } catch (e) { falha(e); if (btn) btn.disabled = false; }
    };
    $("#excluir")?.addEventListener("click", () => confirmar("Excluir esta venda?", `${itens.length ? "As peças voltam para o estoque. " : ""}${conta ? "As parcelas a receber também são apagadas. " : ""}Isso não pode ser desfeito.`, async () => {
      await gravar([{ t: "del", c: "vendas", id: v.id }, ...apagarMovs("venda", v.id), ...(conta ? [{ t: "del", c: "contas", id: conta.id }] : [])]);
      toast("Venda excluída"); ir(`#/vendas?m=${v.data.slice(0, 7)}`);
    }));
  }
  function confirmar(titulo, texto, fazer, botao = "Excluir") {
    modal(`<h2>${esc(titulo)}</h2><p class="mut">${esc(texto)}</p><div class="acoes"><button class="btn perigo" id="sim">${esc(botao)}</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
      m.querySelector("#sim").onclick = async e => { e.target.disabled = true; try { await fazer(); fecharModal(); } catch (x) { e.target.disabled = false; falha(x); } };
    });
  }

  /* ================= compras ================= */
  const valorPago = c => cent(c.valor + soma(c.devolvidos || [], d => d.valor)); // antes das devoluções
  const itemCompra = c => `<a class="item" href="#/compras/${c.id}"><div class="meio"><div class="l1">${esc(c.desc)}</div><div class="l2">${c.recorrente ? "🔁 " : ""}${c.chegou === false ? ({ devolver: "↩️ será devolvido", incompleto: "⚠️ incompleto" }[[c, ...pendentes(c).map(x => x.i)].find(x => x.situacao)?.situacao] || "🚚 a chegar") + " · " : ""}${c.devolvidos?.length && !c.cancelada ? "↩️ devolvido em parte · " : ""}${dataBR(c.data)} · ${esc([categoriaCompra(c), c.local, referenciaCompra(c)].filter(Boolean).join(" · "))}</div></div><div style="text-align:right">${c.cancelada ? `<span class="tag">Cancelada</span><div class="peq mut"><s>${reais(valorPago(c))}</s></div>` : `<b>${reais(c.valor)}</b>`}${c.qtd > 1 ? `<div class="peq mut">${c.qtd} × ${reais(c.valor / c.qtd)}</div>` : ""}</div></a>`;
  const proximaData = (iso, cada) => cada === "ano" ? somaMeses(iso, 12) : cada === "semana" ? isoDe(new Date(parseIso(iso).getTime() + 7.5 * 864e5)) : somaMeses(iso, 1);
  // a compra mais recente de uma série guarda a próxima data; ao registrar a seguinte, a série passa para ela
  const recorrentes = () => D.compras.filter(c => c.recorrente?.proxima).sort((a, b) => a.recorrente.proxima.localeCompare(b.recorrente.proxima));
  const itemRecorrente = c => { const d = c.recorrente.proxima; return `<div class="item" style="cursor:default"><div class="meio"><div class="l1">${esc(c.desc)}</div><div class="l2">${reais(valorPago(c))} · ${d < hoje() ? "era para" : "próxima em"} ${dataBR(d)}</div></div><a class="btn peq" href="#/compras/${c.id}">Editar</a><a class="btn peq pri" href="#/compras/nova?rec=${c.id}">Registrar</a></div>`; };
  function telaCompras(q) {
    const ym = mesDaRota(q), rec = recorrentes(); let busca = "", cat = "";
    const doMes = D.compras.filter(c => c.data.startsWith(ym)), porCat = {};
    doMes.forEach(c => { const g = categoriaCompra(c); porCat[g] = (porCat[g] || 0) + c.valor; });
    const desenhar = () => {
      const t = semAcento(busca.trim());
      const l = (t ? D.compras.filter(c => semAcento([c.desc, c.local, c.grupo, categoriaCompra(c), c.obs].join(" ")).includes(t)) : doMes).filter(c => !cat || categoriaCompra(c) === cat).sort((a, b) => b.data.localeCompare(a.data) || (b.criado || 0) - (a.criado || 0));
      $("#lista").innerHTML = listaLonga(l.map(itemCompra), 20)
        || `<div class="vazio">${t ? "Nenhuma compra encontrada." : cat ? `Nenhuma compra de ${cat} neste mês.` : "Nenhuma compra neste mês. Toque em <b>+</b> para registrar."}</div>`;
    };
    $app.innerHTML = topo("Compras", "#/inicio") + barraMes("compras", ym) + `
      <div class="card"><div class="mut peq">Total do mês</div><span class="total">${reais(soma(doMes, c => c.valor))}</span>
        <div class="peq mut">${Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(([g, x]) => `${esc(g)} ${reais(x)}`).join(" · ")}</div></div>
      ${rec.length ? dobra("comp-rec", "Compras recorrentes", `${rec.length}`, `<div class="lista">${rec.map(itemRecorrente).join("")}</div>`) : ""}
      <input class="busca" id="busca" type="search" placeholder="Buscar compra ou loja em todos os meses">
      <div class="chips">${["", ...CATS_COMPRA].map(c => `<button class="chip ${c ? "" : "sel"}" data-cat="${c}">${c || "Todas"}</button>`).join("")}</div><div class="lista" id="lista"></div>
      <button class="fab" data-ir="#/compras/nova" aria-label="Nova compra">+</button>` + nav("inicio");
    $("#busca").oninput = e => { busca = e.target.value; desenhar(); };
    $app.querySelectorAll("[data-cat]").forEach(b => b.onclick = () => { cat = b.dataset.cat; $app.querySelectorAll("[data-cat]").forEach(x => x.classList.toggle("sel", x === b)); desenhar(); });
    desenhar();
  }
  function telaFormCompra(id) {
    const c = id ? porId("compras", id) : null;
    if (id && !c) return ir("#/compras");
    if (c?.cancelada) return telaCompraCancelada(c);
    k.editando(true);
    const serie = !c && porId("compras", rota().q.get("rec")); // registrando a próxima de uma compra recorrente
    const o = c || (serie ? { ...serie, data: hoje(), valor: valorPago(serie) } : { data: hoje(), categoria: "Estoque", valor: 0 }), itens = limpo(o.itens || []).filter(i => c || porId("produtos", i.produtoId));
    if (!c) itens.forEach(i => { delete i.chegouEm; semMarcacao(i); });
    const refs = [...new Set(D.compras.slice().sort((a, b) => b.data.localeCompare(a.data)).map(referenciaCompra).filter(Boolean))].slice(0, 40), cat = categoriaCompra(o), rec = o.recorrente;
    // lojas já usadas, da mais recente para a mais antiga, sem repetir por maiúscula ou acento
    const locais = new Map();
    D.compras.filter(x => x.local).sort((a, b) => b.data.localeCompare(a.data)).forEach(x => { const l = semAcento(x.local); if (!locais.has(l)) locais.set(l, x.local); });
    const qtd0 = o.qtd || Math.max(1, soma(itens, i => i.qtd)); // compra antiga não tem quantidade gravada
    $app.innerHTML = topo(c ? "Compra" : "Nova compra", `#/compras?m=${o.data.slice(0, 7)}`) + `<form id="f" autocomplete="off">
      <div class="card"><label for="desc" style="margin-top:0">O que foi comprado</label><input id="desc" required value="${esc(o.desc || "")}" placeholder="Ex.: SSD 256GB, tela Redmi A3…">
        <div class="grade2"><div><label for="cat">Categoria</label><select id="cat">${CATS_COMPRA.map(x => `<option ${x === cat ? "selected" : ""}>${x}</option>`).join("")}</select></div>
          <div><label for="data">Data</label><input id="data" type="date" required value="${esc(o.data)}"></div>
          <div><label for="cqtd">Quantidade</label>${campoQtd(`id="cqtd"`, valIn(qtd0))}</div>
          <div><label for="valor">Valor total da compra (com frete)</label><input id="valor" inputmode="decimal" required value="${c || serie ? valIn(o.valor) : ""}"><div class="peq" id="unit" style="margin-top:4px;font-weight:600"></div></div>
          <div><label for="local">Local da compra (opcional)</label><input id="local" list="dll" value="${esc(o.local || "")}" placeholder="Ex.: Mercado Livre, loja do centro"><datalist id="dll">${[...locais.values()].slice(0, 40).map(l => `<option value="${esc(l)}">`).join("")}</datalist></div>
          <div><label for="grupo">Aparelho ou conserto (opcional)</label><input id="grupo" list="dlg" value="${esc(referenciaCompra(o))}" placeholder="Ex.: iPhone 13, tela da Ana"><datalist id="dlg">${refs.map(g => `<option value="${esc(g)}">`).join("")}</datalist></div></div>
        <p class="peq mut" id="catDica"></p>
        <label class="check"><input type="checkbox" id="chegou"> O produto já chegou</label><p class="peq mut" id="chegouDica"></p>
        <label for="obs">Observação</label><input id="obs" value="${esc(o.obs || "")}" placeholder="Ex.: Crédito Nubank">
        <label class="check" style="margin-top:12px"><input type="checkbox" id="rec" ${rec ? "checked" : ""}> Compra recorrente</label>
        <div id="recBox" ${rec ? "" : "hidden"}><div class="grade2"><div><label for="cada">Repete</label><select id="cada">${CADA.map(([v, n]) => `<option value="${v}" ${rec?.cada === v ? "selected" : ""}>${n}</option>`).join("")}</select></div>
          <div><label for="prox">Próxima compra</label><input id="prox" type="date" value="${rec ? (serie ? proximaData(rec.proxima, rec.cada) : rec.proxima) : proximaData(o.data, "mes")}"></div></div>
          <p class="peq mut">O app lembra no Início uma semana antes. Nada é lançado sozinho: você toca em Registrar e confere o valor.</p></div></div>
      <div class="card" id="boxEst"><h3>Entrada no estoque</h3><div id="pecas"></div>${listaMarcas("dlm")}
        <label class="check" id="autoBox"><input type="checkbox" id="auto"> Colocar no estoque com o nome da compra</label>
        <button type="button" class="btn" id="addPeca" style="margin-top:8px">+ Peça</button>
        <p class="peq mut">Se a compra tem produtos diferentes, ou para escolher um que já está cadastrado, use + Peça.</p>
        <p class="peq mut">O custo de cada unidade é o valor total dividido pela quantidade. Se as peças tiveram preços diferentes, digite o total de cada uma. Peça comprada para um conserto específico não precisa ir para o estoque.</p></div>
      <button class="btn pri bloco" type="submit">${c ? "Salvar alterações" : "Registrar compra"}</button></form>
      ${c ? cartaoDevolvidos(c) : ""}
      ${c ? `<button class="btn perigo" id="excluir" style="margin-top:14px">Excluir compra</button>` : ""}`;
    const DICAS = { Estoque: "Peças e aparelhos para montar ou revender.", Ferramenta: "Ferramentas e materiais que você controla no estoque.", [TRABALHO]: "Ferramentas de uso próprio. Não entram no estoque.", Reparo: "Produtos usados nos consertos.", Marketing: "Anúncios, placas, cartões e divulgação.", Outros: "O que não se encaixa nas outras." };
    const verCat = () => { const x = $("#cat").value; $("#catDica").textContent = DICAS[x] || ""; $("#boxEst").hidden = x === TRABALHO || (x === "Marketing" && !itens.length); };
    // compra nova de Estoque ou Reparo começa como "a chegar"; as outras categorias, como entregues
    let mexeu = !!c; if (c) $("#chegou").checked = c.chegou !== false;
    const verChegou = () => {
      if (!mexeu) $("#chegou").checked = !["Estoque", "Reparo", TRABALHO].includes($("#cat").value);
      const deTrabalho = $("#cat").value === TRABALHO;
      $("#chegouDica").textContent = deTrabalho ? ($("#chegou").checked ? "" : "Fica em Estoque → Produtos a chegar até você marcar a chegada, mas não entra no estoque. ") + (itens.length ? "Ao salvar, o que esta compra colocou no estoque sai dele." : "") : $("#chegou").checked ? "As peças desta compra entram no estoque ao salvar." : c && c.chegou !== false && itens.length ? "Ao salvar, as peças saem do estoque e voltam para Produtos a chegar." : "Fica em Estoque → Produtos a chegar até você marcar a chegada.";
    };
    $("#chegou").onchange = () => { mexeu = true; verChegou(); };
    $("#cat").onchange = () => { verCat(); verChegou(); }; verCat(); verChegou();
    $("#rec").onchange = e => { $("#recBox").hidden = !e.target.checked; };
    if (!serie) $("#cada").onchange = $("#data").onchange = () => { if ($("#data").value) $("#prox").value = proximaData($("#data").value, $("#cada").value); };
    else $("#cada").onchange = () => { $("#prox").value = proximaData(serie.recorrente?.proxima || hoje(), $("#cada").value); };
    // sem peça escolhida, a compra entra no estoque com o próprio nome. Em compra já entregue começa desmarcado, para não dar entrada de novo
    let mexeuAuto = false;
    const verAuto = () => {
      $("#autoBox").hidden = itens.length > 0;
      if (!mexeuAuto) $("#auto").checked = !(c && c.chegou !== false) && $("#cat").value !== "Outros" && costumaEstocar($("#cat").value, $("#grupo").value.trim(), $("#rec").checked);
    };
    $("#auto").onchange = () => { mexeuAuto = true; };
    ["cat", "grupo", "rec"].forEach(x => $("#" + x).addEventListener("change", verAuto));
    const ed = editorEntrada($("#pecas"), itens, { inpQtd: $("#cqtd"), inpTotal: $("#valor"), unit: $("#unit"), desfazer: c?.chegou === false, mudou: verAuto }, !!(c || serie));
    $("#addPeca").onclick = ed.adicionar;
    $("#f").onsubmit = async ev => {
      ev.preventDefault(); const btn = ev.submitter; if (btn) btn.disabled = true;
      try {
        const qtd = ed.fechar(), cid = c?.id || novoId("compras"), ops = [], chegou = $("#chegou").checked, deTrabalho = $("#cat").value === TRABALHO, usados = deTrabalho ? [] : itens.filter(i => i.qtd > 0);
        if (deTrabalho && c) {
          const jaSaiu = movsDe("compra", cid).find(m => est(m.produtoId).saldo < m.qtd);
          if (jaSaiu) { toast(`"${porId("produtos", jaSaiu.produtoId)?.nome || "A peça"}" já foi vendida, usada ou vinculada: não dá para tirar do estoque`); if (btn) btn.disabled = false; return; }
          // o cadastro criado só por esta compra (mesmo nome, sem outro uso) sai junto
          for (const id of new Set(itens.map(i => i.produtoId))) {
            const p = porId("produtos", id), usado = D.movs.some(m => m.produtoId === id && !(m.origem === "compra" && m.origemId === cid)) || D.compras.some(x => x.id !== cid && (x.itens || []).some(i => i.produtoId === id)) || k.oss().some(o => (o.orcamento?.itens || []).some(i => i.produtoId === id));
            if (p && !usado && chaveProduto(p.nome) === chaveProduto(c.desc)) ops.push({ t: "del", c: "produtos", id });
          }
        }
        if (!itens.length && !deTrabalho && $("#auto").checked && $("#cat").value !== "Marketing") {
          const nome = $("#desc").value.trim(), ja = acharProduto(nome);
          usados.push({ produtoId: ja?.id || "", nome: ja?.nome || nome, condicao: "Novo", categoria: catDoProduto(nome, $("#cat").value), qtd, custoUn: numIn($("#valor").value) / qtd });
        }
        for (const i of usados) if (!i.produtoId) {
          i.categoria = i.categoria || adivinhar(i.nome); i.capacidade = arrumarCap(i.capacidade, i.categoria, i.nome);
          const chave = chaveMarca(i), ja = D.produtos.find(p => chaveMarca(p) === chave);
          const igual = ja ? { produtoId: ja.id } : usados.find(x => x !== i && x.novo && chaveMarca(x) === chave);
          if (igual) { i.produtoId = igual.produtoId; continue; }
          i.novo = true;
          i.produtoId = novoId("produtos"); ops.push({ t: "set", c: "produtos", id: i.produtoId, d: { nome: i.nome, marca: (i.marca || "").trim(), capacidade: i.capacidade, condicao: i.condicao, categoria: i.categoria, criado: Date.now() } });
        }
        // o que estava a chegar e foi marcado agora entra com a data de hoje; desmarcar uma compra entregue devolve tudo para "a chegar"
        for (const i of usados) if (chegou) { semMarcacao(i); if (c?.chegou === false && !i.chegouEm) i.chegouEm = hoje(); } else if (c && c.chegou !== false) i.chegouEm = "";
        const d = { data: $("#data").value, categoria: $("#cat").value, chegou: chegou || (usados.length > 0 && usados.every(i => i.chegouEm)), ...(chegou ? { situacao: "", nota: "" } : {}), recorrente: $("#rec").checked ? { cada: $("#cada").value, proxima: $("#prox").value || proximaData($("#data").value, $("#cada").value) } : null, local: $("#local").value.trim(), grupo: $("#grupo").value.trim(), desc: $("#desc").value.trim(), qtd, valor: cent(numIn($("#valor").value)), obs: $("#obs").value.trim(), itens: usados.map(({ produtoId, nome, qtd, custoUn, chegouEm, situacao, nota }) => ({ produtoId, nome, qtd, custoUn, ...(chegouEm ? { chegouEm } : situacao ? { situacao, nota: nota || "" } : {}) })) };
        const entradas = usados.map((i, n) => d.chegou || i.chegouEm ? movCompra(cid, d.desc, i, n, i.chegouEm || d.data) : null).filter(Boolean);
        if (c) ops.push({ t: "upd", c: "compras", id: cid, d }, ...apagarMovs("compra", cid).filter(m => !entradas.some(x => x.id === m.id)));
        else ops.push({ t: "set", c: "compras", id: cid, d: { ...d, criado: Date.now() } });
        if (serie?.recorrente) ops.push({ t: "upd", c: "compras", id: serie.id, d: { recorrente: null } });
        ops.push(...entradas);
        await gravar(ops);
        toast(d.chegou ? "Compra salva" : "Compra salva em Produtos a chegar"); trocarPara(`#/compras?m=${d.data.slice(0, 7)}`);
      } catch (e) { falha(e); if (btn) btn.disabled = false; }
    };
    if (c) ligarDevolvidos(c);
    $("#excluir")?.addEventListener("click", () => confirmar("Excluir esta compra?", `${itens.length ? "A entrada no estoque também é desfeita. " : ""}${c.recorrente ? "O lembrete da próxima compra some junto. " : ""}Isso não pode ser desfeito.`, async () => {
      await gravar([{ t: "del", c: "compras", id: c.id }, ...apagarMovs("compra", c.id)]);
      toast("Compra excluída"); ir(`#/compras?m=${c.data.slice(0, 7)}`);
    }));
  }

  function telaCompraCancelada(c) {
    $app.innerHTML = topo("Compra cancelada", `#/compras?m=${c.data.slice(0, 7)}`) + `<div class="card"><h2>${esc(c.desc)}</h2><span class="tag">Cancelada em ${dataBR(c.cancelada)}</span>
      <div class="grade2" style="margin-top:10px"><div class="dado"><div class="r">Data da compra</div>${dataBR(c.data)}</div><div class="dado"><div class="r">Valor da compra</div><s>${reais(valorPago(c))}</s></div>${c.local ? `<div class="dado"><div class="r">Local da compra</div>${esc(c.local)}</div>` : ""}</div>
      ${c.obs ? `<div class="dado"><div class="r">Observação</div><div class="longo">${esc(c.obs)}</div></div>` : ""}
      <p class="peq mut">Tudo foi devolvido. Esta compra não conta no total do mês nem no lucro.</p></div>${cartaoDevolvidos(c)}
      <button class="btn perigo" id="excluir" style="margin-top:14px">Excluir compra</button>` + nav("inicio");
    ligarDevolvidos(c);
    $("#excluir").onclick = () => confirmar("Excluir esta compra?", "O registro da devolução também some. Isso não pode ser desfeito.", async () => { await gravar([{ t: "del", c: "compras", id: c.id }]); toast("Compra excluída"); ir(`#/compras?m=${c.data.slice(0, 7)}`); });
  }

  /* ================= estoque ================= */
  function telaEstoque() {
    let busca = "", filtro = "com";
    const vinc = vinculos(), dentro = new Map();
    for (const [pid, l] of vinc) for (const x of l) dentro.set(x.dono.id, (dentro.get(x.dono.id) || "") + " " + (porId("produtos", pid)?.nome || ""));
    const baixas = D.movs.filter(m => m.motivo).sort((a, b) => b.data.localeCompare(a.data) || (b.criado || 0) - (a.criado || 0));
    const linhas = D.produtos.map(p => {
      const cat = categoriaDe(p), em = vinc.get(p.id) || [];
      return { p, e: est(p.id), cat, em, texto: semAcento([p.nome, marcaDe(p), capacidadeDe(p), p.condicao, cat, dentro.get(p.id) || ""].join(" ")) };
    });
    const linha = ({ p, e, em }) => `<a class="item ${em.length && e.saldo <= 0 ? "presa" : ""}" href="#/estoque/${p.id}"><div class="num">${e.saldo}</div><div class="meio"><div class="l1">${esc(p.nome)}</div><div class="l2">${esc([marcaCap(p), p.condicao].filter(Boolean).join(" · "))} · custo médio ${reais(e.medio)}</div>
      ${linhaPresa(em, e.saldo)}</div><b>${reais(e.total)}</b></a>`;
    const prazo = devolviveis(), vindo = aChegar().map(x => ({ ...x, p: porId("produtos", x.i.produtoId) }));
    const dias = iso => { const n = Math.round((parseIso(hoje()) - parseIso(iso)) / 864e5); return n > 0 ? ` · há ${n} ${n > 1 ? "dias" : "dia"}` : ""; };
    const linhaVindo = ({ c, i, n, p }) => `<div class="item" style="cursor:default"><div class="num">${valIn(i.qtd)}</div><a class="meio" href="#/compras/${c.id}" style="color:inherit;text-decoration:none"><div class="l1">${esc(p?.nome || i.nome)}</div><div class="l2">${p ? esc(marcaCap(p)) + " · " : ""}${reais(i.qtd * i.custoUn)}</div>${i.situacao ? `<div class="l2 no-pc">${SITUACOES[i.situacao]}${i.nota ? ": " + esc(i.nota) : ""}</div>` : ""}<div class="l2">Comprado em ${dataBR(c.data)}${dias(c.data)}</div>${c.local ? `<div class="l2">Local: ${esc(c.local)}</div>` : ""}</a><button class="btn peq pri" data-chegou="${c.id}" data-n="${n}">${i.situacao ? "Resolver" : "Chegou"}</button></div>`;
    const desenhar = () => {
      const t = semAcento(busca.trim()).split(/\s+/).filter(Boolean);
      const v = vindo.filter(({ c, i, p }) => { const texto = semAcento([p?.nome || i.nome, p ? marcaDe(p) + " " + capacidadeDe(p) : "", c.desc, c.local, SITUACOES[i.situacao], i.nota].join(" ")); return t.every(x => texto.includes(x)); });
      $("#chegar").innerHTML = t.length && !v.length ? "" : dobra("est-chegar", "🚚 Produtos a chegar", v.length ? `${valIn(soma(v, x => x.i.qtd))} un. · ${reais(soma(v, x => x.i.qtd * x.i.custoUn))}` : "nenhum",
        v.length ? `<div class="lista">${listaLonga(v.map(linhaVindo), 10)}</div>` : `<p class="peq mut">Nada a caminho. Uma compra aparece aqui enquanto "O produto já chegou" não estiver marcado nela.</p>`, v.length > 0);
      // a peça que está dentro de outro produto aparece mesmo com saldo zero, marcada como bloqueada
      const l = linhas.filter(({ e, em, texto }) => (filtro === "todos" || (filtro === "com" ? e.saldo !== 0 || em.length : e.saldo <= 0 && !em.length)) && t.every(x => texto.includes(x)));
      $("#lista").innerHTML = CATS_ESTOQUE.concat([...new Set(l.map(x => x.cat))].filter(c => !CATS_ESTOQUE.includes(c))).map(c => {
        const g = l.filter(x => x.cat === c).sort((a, b) => b.e.total - a.e.total || semAcento(a.p.nome).localeCompare(semAcento(b.p.nome)));
        if (!g.length) return "";
        const presas = soma(g, x => nPresas(x.em)), cab = `${soma(g, x => x.e.saldo)} un.${presas ? ` · 🔒 ${presas} ${presas > 1 ? "vinculadas" : "vinculada"}` : ""} · ${reais(soma(g, x => x.e.total))}`, itens = `<div class="lista">${g.map(linha).join("")}</div>`;
        return t.length ? `<h3 class="entre cat-busca"><span>${esc(c)}</span><span>${cab}</span></h3>${itens}` : dobra("est-" + c, esc(c), cab, itens);
      }).join("") || `<div class="vazio">${D.produtos.length ? "Nenhuma peça encontrada." : `Estoque vazio. Cadastre pelo <b>+</b> ou <a href="#/importar">importe a planilha</a>.`}</div>`;
    };
    $app.innerHTML = topo("Estoque") + `
      <div class="card"><div class="entre"><div><div class="mut peq">Valor parado no estoque</div><span class="total">${reais(soma(linhas, x => x.e.total))}</span></div>
        <div style="text-align:right"><div class="mut peq">Unidades</div><span class="total">${soma(linhas, x => x.e.saldo)}</span></div></div>
        <div class="acoes"><a class="btn pri" href="#/montar">Montar PC (calcular custo)</a></div>${linhaInventario()}</div>
      <input class="busca" id="busca" type="search" placeholder="Buscar peça, marca, categoria ou aparelho">
      <div class="chips">${[["com", "Em estoque"], ["zerados", "Zerados"], ["todos", "Todos"]].map(([i, n]) => `<button class="chip ${filtro === i ? "sel" : ""}" data-f="${i}">${n}</button>`).join("")}
        <button class="chip" id="tudo">Abrir / fechar tudo</button></div>
      <div id="chegar"></div>${prazo.length ? dobra("est-devolver", "↩️ Dentro do prazo de devolução", `${prazo.length}`, `<div class="lista" id="prazo">${listaLonga(prazo.map(linhaDevolver), 8)}</div>`) : ""}<div id="lista"></div>
      ${baixas.length ? dobra("est-baixas", "Baixas (garantia, defeito, perda)", reais(soma(baixas.filter(m => MOTIVOS.includes(m.motivo)), m => m.qtd * m.custoUn)), `<div class="lista">${listaLonga(baixas.map(m => `<a class="item" href="#/estoque/${m.produtoId}"><div class="num">−${m.qtd}</div><div class="meio"><div class="l1">${esc(porId("produtos", m.produtoId)?.nome || "Peça excluída")}</div><div class="l2">${dataBR(m.data)} · ${esc([m.motivo, m.obs].filter(Boolean).join(" · "))}</div></div><b>${reais(m.qtd * m.custoUn)}</b></a>`), 8)}</div>`) : ""}
      <button class="fab" data-ir="#/estoque/novo" aria-label="Nova peça">+</button>` + nav("estoque");
    $("#busca").oninput = e => { busca = e.target.value; desenhar(); };
    $app.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filtro = b.dataset.f; $app.querySelectorAll("[data-f]").forEach(x => x.classList.toggle("sel", x === b)); desenhar(); });
    if ($("#prazo")) $("#prazo").onclick = aoTocarDevolver;
    $("#chegar").onclick = e => { const b = e.target.closest("[data-chegou]"), c = b && porId("compras", b.dataset.chegou); if (c) modalChegada(c, +b.dataset.n); };
    $("#tudo").onclick = () => { const l = [...$app.querySelectorAll("#lista details")], abrir = !l.some(d => d.open); l.forEach(d => { d.open = abrir; }); };
    desenhar();
  }
  function telaFormProduto(id) {
    const p = id ? porId("produtos", id) : null;
    if (id && !p) return ir("#/estoque");
    k.editando(true);
    $app.innerHTML = topo(p ? "Editar peça" : "Nova peça", p ? `#/estoque/${p.id}` : "#/estoque") + `<form id="f" class="card" autocomplete="off">
      <label for="nome">Nome ou modelo</label><input id="nome" required value="${esc(p?.nome || "")}" placeholder="Ex.: SSD A400, RTX 3060, iPhone 13">
      <label for="marca">Marca (opcional)</label><input id="marca" list="dlm" value="${esc(p?.marca || "")}" placeholder="Sem marca">${listaMarcas("dlm")}
      <div id="sug"></div>
      <label for="cond">Condição</label><select id="cond">${["Novo", "Usado", ...(p?.montagem ? ["Montado"] : [])].map(c => `<option ${p?.condicao === c ? "selected" : ""}>${c}</option>`).join("")}</select>
      <label for="cat">Categoria</label><select id="cat">${opcoesCat(p ? categoriaDe(p) : "Outros")}</select>
      ${p?.montagem ? "" : campoCap(capacidadeDe(p), `id="cap"`)}<p class="peq" id="eja" style="margin:8px 0 0"></p>
      ${p?.montagem ? `<label class="check" style="margin-top:12px"><input type="checkbox" id="vinc" ${p.vinculado !== false ? "checked" : ""}> Mostrar este PC ao pesquisar as peças dele</label>` : ""}
      ${p ? "" : `<div class="grade2"><div><label for="qtd">Quantidade que já tem</label>${campoQtd(`id="qtd"`, 1, { min: 0 })}</div><div><label for="vu">Custo por unidade</label><input id="vu" inputmode="decimal" placeholder="0,00"></div></div>
        <p class="peq mut">Se for uma compra de agora, registre em Compras: ela já dá a entrada aqui.</p>`}
      <label for="obs">Observação</label><input id="obs" value="${esc(p?.obs || "")}">
      <button class="btn pri bloco" type="submit" style="margin-top:14px">Salvar</button></form>`;
    let escolheu = !!p;
    /* Autopreenchimento: o nome digitado preenche categoria, marca e capacidade, até a pessoa mexer em cada uma.
       As sugestões (produtos já cadastrados e modelos conhecidos) preenchem tudo de uma vez. Ao editar, só as sugestões agem. */
    const mexeu = { marca: !!p, cap: !!p }, caixaCap = $("[data-cap]"); let lista = [];
    const capForm = () => caixaCap ? arrumarCap($("#cap").value, $("#cat").value, $("#nome").value) : "";
    const ver = () => {
      if (caixaCap) verCap(caixaCap, $("#cat").value, $("#nome").value);
      const chave = chaveMarca({ nome: $("#nome").value, marca: $("#marca").value, capacidade: capForm() }), ja = !p && $("#nome").value.trim() && D.produtos.find(x => chaveMarca(x) === chave);
      $("#eja").innerHTML = ja ? `Este produto já está cadastrado, com ${valIn(est(ja.id).saldo)} em estoque. <a href="#/estoque/${ja.id}">Abrir o produto</a>${caixaCap.hidden ? "" : " ou mude a capacidade para cadastrar outro."}` : "";
    };
    const sugerir = () => {
      lista = p?.montagem ? [] : sugestoes($("#nome").value, $("#marca").value, D.produtos.filter(x => x.id !== id));
      $("#sug").innerHTML = lista.length ? `<div class="peq mut" style="margin-top:8px">Toque para preencher:</div><div class="chips quebra" style="margin-top:4px">${lista.map((s, n) => `<button type="button" class="chip" data-sug="${n}">${s.meu ? "📦 " : ""}${esc(rotSug(s))}</button>`).join("")}</div>` : "";
    };
    $("#sug").onclick = e => {
      const b = e.target.closest("[data-sug]"); if (!b) return;
      const s = lista[+b.dataset.sug];
      $("#nome").value = s.nome; $("#cat").value = s.categoria; escolheu = true;
      if (s.marca) { $("#marca").value = s.marca; mexeu.marca = true; }
      if (s.capacidade || !p) $("#cap").value = s.capacidade;
      if (s.capacidade) mexeu.cap = true;
      if (s.meu && !p && s.condicao) $("#cond").value = s.condicao;
      $("#sug").innerHTML = ""; ver();
    };
    $("#cat").onchange = () => { escolheu = true; ver(); };
    $("#marca").oninput = () => { mexeu.marca = true; sugerir(); ver(); };
    if (caixaCap) { $("#cap").oninput = () => { mexeu.cap = true; ver(); }; caixaCap.onclick = tocarCap; }
    $("#nome").oninput = e => {
      const d = deduzir(e.target.value, marcasProprias());
      if (!escolheu) $("#cat").value = d.categoria;
      if (!mexeu.marca) $("#marca").value = d.marca;
      if (!mexeu.cap) $("#cap").value = d.capacidade;
      sugerir(); ver();
    };
    ver();
    $("#f").onsubmit = async ev => {
      ev.preventDefault();
      const d = { nome: $("#nome").value.trim(), marca: $("#marca").value.trim(), capacidade: capForm(), condicao: $("#cond").value, categoria: $("#cat").value, obs: $("#obs").value.trim() };
      if (p?.montagem) d.vinculado = $("#vinc").checked;
      if (D.produtos.some(x => x.id !== id && chaveMarca(x) === chaveMarca(d))) return toast("Já existe uma peça com esse nome, essa marca e essa capacidade");
      const btn = ev.submitter; if (btn) btn.disabled = true;
      try {
        const pid = id || novoId("produtos"), ops = [p ? { t: "upd", c: "produtos", id: pid, d } : { t: "set", c: "produtos", id: pid, d: { ...d, criado: Date.now() } }];
        const q = p ? 0 : numIn($("#qtd").value);
        if (q > 0) ops.push(novoMov(novoId("movs"), { data: hoje(), tipo: "entrada", produtoId: pid, qtd: q, valorUn: numIn($("#vu").value), obs: "Saldo inicial" }));
        await gravar(ops); toast("Peça salva"); trocarPara(`#/estoque/${pid}`);
      } catch (e) { falha(e); if (btn) btn.disabled = false; }
    };
  }
  /* correção de contagem: vira uma movimentação sem motivo (não mexe no lucro) e mantém o custo médio */
  function modalAjuste(p) {
    const e = est(p.id), presas = nPresas(vinculos().get(p.id) || []), semCusto = !e.medio;
    modal(`<h2>Ajustar quantidade</h2><p><b>${esc(p.nome)}</b><br>O app mostra ${valIn(e.saldo)} em estoque.</p>
      <div class="grade2"><div><label for="q">Quantidade certa</label>${campoQtd(`id="q"`, valIn(Math.max(0, e.saldo)), { min: 0 })}</div>
        ${semCusto ? `<div><label for="vu">Custo por unidade (opcional)</label><input id="vu" inputmode="decimal" placeholder="0,00"></div>` : ""}</div>
      <p class="peq mut">${presas ? `Conte só as que estão soltas. ${valIn(presas)} ${presas > 1 ? "vinculadas" : "vinculada"} a outro produto não ${presas > 1 ? "entram" : "entra"} nesta conta. ` : ""}É só uma correção: não conta como compra nem venda e não muda o lucro. Se a peça quebrou ou se perdeu, use Dar baixa.</p>
      <div class="acoes"><button class="btn pri" id="ok">Salvar</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
      m.querySelector("#ok").onclick = async ev => {
        const txt = m.querySelector("#q").value.trim(), q = numIn(txt), agora = est(p.id), dif = Math.round((q - agora.saldo) * 1000) / 1000;
        if (!/\d/.test(txt) || q < 0) return toast("Coloque a quantidade certa");
        if (!dif) return toast("A quantidade já é essa");
        ev.target.disabled = true;
        try {
          await gravar([novoMov(novoId("movs"), { data: hoje(), tipo: dif > 0 ? "entrada" : "saida", produtoId: p.id, qtd: Math.abs(dif), valorUn: dif > 0 ? agora.medio || numIn(m.querySelector("#vu")?.value || "") : 0, obs: `Ajuste de contagem: de ${valIn(agora.saldo)} para ${valIn(q)}` })]);
          fecharModal(); toast("Quantidade ajustada");
        } catch (x) { ev.target.disabled = false; falha(x); }
      };
    });
  }
  function telaProduto(id) {
    const p = porId("produtos", id);
    if (!p) { $app.innerHTML = topo("Peça", "#/estoque") + `<div class="vazio">Peça não encontrada.</div>` + nav("estoque"); return; }
    const e = est(id), sep = separadas(id), vem = qtdAChegar(id, false), volta = qtdAChegar(id, true), prazo = devolviveis().filter(x => x.i.produtoId === id), movs = D.movs.filter(m => m.produtoId === id).sort((a, b) => b.data.localeCompare(a.data) || (b.criado || 0) - (a.criado || 0));
    const link = m => m.origem === "venda" ? `#/vendas/${m.origemId}` : m.origem === "compra" ? `#/compras/${m.origemId}` : m.origem === "os" ? `#/os/${m.origemId}` : ehLigacao(m) && porId("produtos", m.origemId) ? `#/estoque/${m.origemId}` : "";
    const em = vinculos().get(id) || [], pecas = pecasDentro(p);
    const podeDesmontar = p.montagem && e.saldo > 0 && !movs.some(m => m.tipo === "saida");
    $app.innerHTML = topo(esc(p.nome), "#/estoque") + `<div class="card"><h2>${esc(p.nome)}</h2>
      <div class="grade2"><div class="dado"><div class="r">Em estoque</div><span class="total">${em.length ? disponiveis(e.saldo) : `${e.saldo} un.`}</span>${em.length ? `<div class="peq no-pc">🔒 ${nPresas(em)} ${nPresas(em) > 1 ? "vinculadas" : "vinculada"}</div>` : ""}${sep ? `<div class="peq mut">${sep} separada(s) para OS aprovada</div>` : ""}${vem ? `<div class="peq mut">🚚 ${valIn(vem)} a chegar</div>` : ""}${volta ? `<div class="peq mut">↩️ ${valIn(volta)} para devolver</div>` : ""}</div>
        <div class="dado"><div class="r">Custo médio · valor total</div><b>${reais(e.medio)}</b> · ${reais(e.total)}</div>
        <div class="dado"><div class="r">${p.montagem ? "" : "Marca · "}Categoria · condição</div>${p.montagem ? "" : esc(marcaDe(p)) + " · "}${esc(categoriaDe(p))} · ${esc(p.condicao || "-")}</div>${capacidadeDe(p) ? `<div class="dado"><div class="r">${infoCap(categoriaDe(p), p.nome)?.rot || "Capacidade"}</div><b>${esc(capacidadeDe(p))}</b></div>` : ""}<div class="dado"><div class="r">Entraram / saíram</div>${e.ent} / ${e.sai}</div></div>
      ${em.length ? `<div class="dado"><div class="r">🔒 Vinculada: está dentro de</div>${em.map(x => `<div class="entre" style="margin-top:6px"><span>🔗 ${x.qtd} un. em <a href="#/estoque/${x.dono.id}">${esc(x.dono.nome)}</a>${est(x.dono.id).saldo > 0 ? "" : `<div class="peq mut">Desvincule antes este produto do outro em que ele está.</div>`}</span>${est(x.dono.id).saldo > 0 ? `<button class="btn peq" data-desvincular="${x.mov.id}">Desvincular</button>` : ""}</div>`).join("")}</div>` : ""}
      ${p.obs && !pecas.length ? `<div class="dado"><div class="r">Observação</div><div class="longo">${esc(p.obs)}</div></div>` : ""}
      <div class="acoes">${e.saldo > 0 ? `<button class="btn pri" id="vender">Vender</button>` : ""}<button class="btn" id="ajustar">Ajustar quantidade</button><button class="btn ok" data-mov="entrada">+ Entrada</button><button class="btn" data-mov="saida" ${e.saldo > 0 ? "" : "disabled"}>− Dar baixa</button>${e.saldo > 0 ? `<button class="btn" id="vincA">Colocar em outro produto</button><button class="btn" id="vincDe">Adicionar peça neste</button>` : ""}<a class="btn" href="#/estoque/${id}/editar">Editar</a>
        ${podeDesmontar ? `<button class="btn" id="desmontar">Desmontar PC</button>` : ""}</div></div>
      ${pecas.length ? dobra("pc-" + id, `Peças dentro dele (${pecas.length})`, "", `<div class="lista">${pecas.map(m => { const x = porId("produtos", m.produtoId); return `<a class="item" href="#/estoque/${m.produtoId}"><div class="num">${m.qtd}</div><div class="meio"><div class="l1">${esc(x?.nome || "Peça excluída")}</div><div class="l2">${x ? esc([categoriaDe(x), capFora(x)].filter(Boolean).join(" · ")) : ""}</div></div>${e.saldo > 0 ? `<button class="btn peq" data-desvincular="${m.id}">Desvincular</button>` : ""}</a>`; }).join("")}</div>`, true) : ""}
      ${prazo.length ? `<h3>Dentro do prazo de devolução</h3><div class="lista" id="prazo" style="margin-bottom:14px">${prazo.map(linhaDevolver).join("")}</div>` : ""}
      <h3>Movimentações (${movs.length})</h3><div class="lista">${listaLonga(movs.map(m => { const h = link(m); return `<${h ? `a href="${h}"` : "div"} class="item" style="${h ? "" : "cursor:default"}"><span class="tag ${m.tipo === "entrada" ? "st-pronto" : m.tipo === "custo" ? "" : "st-peca"}">${m.tipo === "custo" ? "🔗" : (m.tipo === "entrada" ? "+" : "−") + m.qtd}</span>
        <div class="meio"><div class="l1">${dataBR(m.data)}${m.tipo === "entrada" ? " · " + reais(m.valorUn) + " cada" : ""}</div><div class="l2">${esc([m.motivo, m.obs].filter(Boolean).join(" · ") || (m.tipo === "entrada" ? "Entrada" : "Saída"))}</div></div>
        ${["manual", "planilha"].includes(m.origem) ? `<button class="btn peq perigo" data-del="${m.id}" aria-label="Apagar movimentação">✕</button>` : ""}</${h ? "a" : "div"}>`; }), 8) || `<div class="vazio">Nenhuma movimentação.</div>`}</div>
      ${movs.length || vem || volta ? "" : `<button class="btn perigo" id="excluir" style="margin-top:14px">Excluir peça</button>`}` + nav("estoque");
    if ($("#prazo")) $("#prazo").onclick = aoTocarDevolver;
    $("#ajustar").onclick = () => modalAjuste(p);
    if ($("#vender")) $("#vender").onclick = () => { rascunho = { itens: [{ produtoId: id, nome: nomeCompleto(p), qtd: 1, custoUn: cent(e.medio) }], custo: cent(e.medio) }; ir("#/vendas/nova"); };
    $app.querySelectorAll("[data-mov]").forEach(b => b.onclick = () => {
      const entrada = b.dataset.mov === "entrada";
      modal(`<h2>${entrada ? "Entrada no estoque" : "Dar baixa no estoque"}</h2>${entrada ? "" : `<label for="mot">Motivo</label><select id="mot">${[...MOTIVOS, OUTRO_MOTIVO].map(x => `<option>${x}</option>`).join("")}</select>`}<div class="grade2"><div><label for="q">Quantidade${entrada ? "" : ` (tem ${e.saldo})`}</label>${campoQtd(`id="q"`, 1, { max: entrada ? "" : e.saldo })}</div>
        ${entrada ? `<div><label for="vu">Custo por unidade</label><input id="vu" inputmode="decimal" value="${valIn(e.medio)}"></div>` : ""}
        <div><label for="d">Data</label><input id="d" type="date" value="${hoje()}"></div></div>
        <label for="o">${entrada ? "Motivo" : "Detalhe (opcional)"}</label><input id="o" placeholder="${entrada ? "Ex.: retirada de outro PC" : "Ex.: garantia do PC de um cliente"}">
        <p class="peq mut">${entrada ? "" : "Garantia, defeito e perda descontam o custo da peça do lucro do mês. "}Compra e venda se registram nas telas delas, que já mexem no estoque.</p>
        <div class="acoes"><button class="btn pri" id="ok">Salvar</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
        m.querySelector("#ok").onclick = async ev => {
          const qtd = numIn(m.querySelector("#q").value); if (qtd <= 0) return toast("Coloque a quantidade");
          if (!entrada && qtd > e.saldo) return toast(`Só tem ${e.saldo} no estoque`);
          ev.target.disabled = true;
          const mot = entrada ? {} : { custoUn: cent(e.medio), motivo: m.querySelector("#mot").value === OUTRO_MOTIVO ? "Outro motivo" : m.querySelector("#mot").value };
          try { await gravar([novoMov(novoId("movs"), { ...mot, data: m.querySelector("#d").value || hoje(), tipo: b.dataset.mov, produtoId: id, qtd, valorUn: entrada ? numIn(m.querySelector("#vu").value) : 0, obs: m.querySelector("#o").value.trim() })]); fecharModal(); toast("Estoque atualizado"); }
          catch (x) { ev.target.disabled = false; falha(x); }
        };
      });
    });
    $app.querySelectorAll("[data-del]").forEach(b => b.onclick = () => confirmar("Apagar esta movimentação?", "O saldo da peça é recalculado.", () => gravar([{ t: "del", c: "movs", id: b.dataset.del }]), "Apagar"));
    $("#vincA")?.addEventListener("click", () => escolherPeca(x => modalVincular(p, x), { titulo: "Colocar em qual produto?", fora: id }));
    $("#vincDe")?.addEventListener("click", () => escolherPeca(x => modalVincular(x, p), { titulo: "Qual peça vai neste produto?", fora: id }));
    $app.querySelectorAll("[data-desvincular]").forEach(b => b.onclick = ev => { ev.preventDefault(); const m = porId("movs", b.dataset.desvincular); if (m) modalDesvincular(m); });
    $("#desmontar")?.addEventListener("click", () => confirmar("Desmontar este PC?", "As peças voltam para o estoque e o PC sai da lista.", async () => {
      await gravar([...apagarMovs("montagem", id), ...apagarMovs("vinculo", id), { t: "del", c: "produtos", id }]); toast("PC desmontado"); ir("#/estoque");
    }, "Desmontar"));
    $("#excluir")?.addEventListener("click", () => confirmar("Excluir esta peça?", p.nome, async () => { await gravar([{ t: "del", c: "produtos", id }]); ir("#/estoque"); }));
  }

  /* ================= inventário =================
     inventarios: { aberto, inicio, contagem: { [produtoId]: { q: contado, app: saldo no app na hora } } } enquanto conta;
     ao concluir: { aberto: false, data, conferidos, total, ajustes: [{ produtoId, nome, de, para }] }.
     O ajuste é a diferença (q − app), então venda ou compra feita no meio da contagem não atrapalha. */
  const inventarioAberto = () => D.inventarios.find(i => i.aberto);
  const inventariosFeitos = () => D.inventarios.filter(i => !i.aberto).sort((a, b) => b.data.localeCompare(a.data) || (b.feitoEm || 0) - (a.feitoEm || 0));
  const haDias = iso => { const n = Math.round((parseIso(hoje()) - parseIso(iso)) / 864e5); return n > 0 ? `há ${n} ${n > 1 ? "dias" : "dia"}` : "hoje"; };
  const difInv = c => Math.round((c.q - c.app) * 1000) / 1000;
  const nInv = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  function linhaInventario() { // para a tela Estoque
    const ab = inventarioAberto(), ult = inventariosFeitos()[0], n = ab ? Object.values(ab.contagem || {}).filter(Boolean).length : 0;
    return `<div class="entre" style="margin-top:12px;border-top:1px solid var(--linha);padding-top:12px"><div><div class="mut peq">Último inventário</div><b>${ult ? dataBR(ult.data) : "Nenhum ainda"}</b>${ult ? ` <span class="mut peq">${haDias(ult.data)}</span>` : ""}${ab ? `<div class="peq no-pc">Em andamento: ${nInv(n, "conferido", "conferidos")}</div>` : ""}</div>
      <a class="btn peq" href="#/inventario">${ab ? "Continuar" : "Fazer inventário"}</a></div>`;
  }
  function telaInventario() {
    const inv = inventarioAberto();
    if (!inv) return telaInventarioInicio();
    k.editando(true);
    const cont = {}, vinc = vinculos();
    for (const [id, c] of Object.entries(inv.contagem || {})) if (c && porId("produtos", id)) cont[id] = c;
    const itens = D.produtos.map(p => ({ p, saldo: est(p.id).saldo, cat: categoriaDe(p), em: vinc.get(p.id) || [] }));
    const temQtd = itens.filter(x => x.saldo !== 0 || cont[x.p.id]?.app), sem = itens.filter(x => !temQtd.includes(x));
    const faltam = () => temQtd.filter(x => !cont[x.p.id]).length, difs = () => Object.values(cont).filter(c => difInv(c)).length;
    let busca = "", filtro = "falta", pend = {}, timer = null;
    const guardar = () => { clearTimeout(timer); timer = null; const d = pend; pend = {}; return Object.keys(d).length ? gravar([{ t: "upd", c: "inventarios", id: inv.id, d }]) : Promise.resolve(); };
    const marcar = (id, c) => { if (c) cont[id] = c; else delete cont[id]; pend[`contagem.${id}`] = c; clearTimeout(timer); timer = setTimeout(() => guardar().catch(falha), 500); };
    const estado = c => !c ? "" : difInv(c) ? `<span style="color:#fcd34d">✓ Vai ajustar: de ${valIn(c.app)} para ${valIn(c.q)}</span>` : `<span style="color:#86efac">✓ Confere</span>`;
    const linha = ({ p, saldo, em }) => { const c = cont[p.id]; return `<div class="item" data-inv="${p.id}" style="cursor:default;flex-wrap:wrap"><div class="meio" style="flex-basis:100%"><div class="l1">${esc(p.nome)}</div><div class="l2">${esc([marcaCap(p), p.condicao].filter(Boolean).join(" · "))} · no app: <b>${valIn(c ? c.app : saldo)}</b></div>
      ${em.map(x => `<div class="l2 no-pc">🔒 ${valIn(x.qtd)} em ${esc(x.dono.nome)}: não conte</div>`).join("")}<div class="peq" data-estado>${estado(c)}</div></div>
      <div style="flex:1;min-width:150px">${campoQtd(`data-q aria-label="Quantidade contada"`, valIn(c ? c.q : Math.max(0, saldo)), { min: 0 })}</div><button type="button" class="btn ${c ? "" : "pri"}" data-ok>${c ? "Desfazer" : "Confere"}</button></div>`; };
    const cabecalho = () => {
      const f = faltam(), feitos = temQtd.length - f, d = difs();
      $("#prog").innerHTML = `<div class="entre"><div><div class="mut peq">Conferidos</div><span class="total">${feitos} de ${temQtd.length}</span></div><div style="text-align:right"><div class="mut peq">Com diferença</div><span class="total">${d}</span></div></div>
        <div style="height:6px;border-radius:3px;background:var(--linha);margin-top:10px;overflow:hidden"><div style="height:100%;width:${temQtd.length ? 100 * feitos / temQtd.length : 100}%;background:var(--azul)"></div></div>`;
    };
    const desenhar = () => {
      const t = semAcento(busca.trim()).split(/\s+/).filter(Boolean);
      const passa = x => (filtro === "todos" || (filtro === "falta") === !cont[x.p.id]) && t.every(y => semAcento([x.p.nome, marcaDe(x.p), capacidadeDe(x.p), x.p.condicao, x.cat].join(" ")).includes(y));
      const l = temQtd.filter(passa), z = sem.filter(passa);
      $("#lista").innerHTML = (CATS_ESTOQUE.concat([...new Set(l.map(x => x.cat))].filter(c => !CATS_ESTOQUE.includes(c))).map(c => {
        const g = l.filter(x => x.cat === c); // produtos já vêm em ordem alfabética
        return g.length ? `<h3 class="entre cat-busca"><span>${esc(c)}</span><span>${nInv(g.length, "item", "itens")}</span></h3><div class="lista">${g.map(linha).join("")}</div>` : "";
      }).join("") || `<div class="vazio">${t.length ? "Nenhum item encontrado." : filtro === "falta" ? "Todos os itens com quantidade foram conferidos." : "Nada aqui ainda."}</div>`)
        + (z.length ? dobra("inv-sem", "Sem quantidade no app", nInv(z.length, "item", "itens"), `<p class="peq mut">Não precisa conferir. Se achar algum destes, coloque a quantidade.</p><div class="lista">${z.map(linha).join("")}</div>`, t.length > 0) : "");
    };
    $app.innerHTML = topo("Inventário", "#/estoque") + `<div class="card"><div id="prog"></div>
        <p class="peq mut">Conte cada item. Se bater com o app, toque em Confere. Se não bater, coloque a quantidade certa. Dá para sair e continuar depois: o estoque só muda quando você concluir.</p>
        <div class="acoes"><button class="btn ok" id="concluir">Concluir inventário</button><button class="btn" id="descartar">Descartar</button></div></div>
      <input class="busca" id="busca" type="search" placeholder="Buscar peça, marca ou categoria">
      <div class="chips">${[["falta", "Falta conferir"], ["feitos", "Conferidos"], ["todos", "Todos"]].map(([i, n]) => `<button class="chip ${filtro === i ? "sel" : ""}" data-f="${i}">${n}</button>`).join("")}</div>
      <div id="lista"></div>` + nav("estoque");
    cabecalho(); desenhar();
    $("#busca").oninput = e => { busca = e.target.value; desenhar(); };
    $app.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filtro = b.dataset.f; $app.querySelectorAll("[data-f]").forEach(x => x.classList.toggle("sel", x === b)); desenhar(); });
    // o item conferido continua na tela até trocar o filtro, para dar tempo de corrigir
    const atualizar = (el, c) => { el.querySelector("[data-estado]").innerHTML = estado(c); const b = el.querySelector("[data-ok]"); b.textContent = c ? "Desfazer" : "Confere"; b.classList.toggle("pri", !c); cabecalho(); };
    const saldoNa = id => cont[id]?.app ?? est(id).saldo;
    $("#lista").oninput = e => {
      const el = e.target.closest("[data-inv]"); if (!el || !e.target.matches("[data-q]") || !/\d/.test(e.target.value)) return;
      const c = { q: Math.max(0, numIn(e.target.value)), app: saldoNa(el.dataset.inv) };
      marcar(el.dataset.inv, c); atualizar(el, c);
    };
    $("#lista").onclick = e => {
      const b = e.target.closest("[data-ok]"); if (!b) return;
      const el = b.closest("[data-inv]"), id = el.dataset.inv, inp = el.querySelector("[data-q]");
      if (cont[id]) { marcar(id, null); inp.value = valIn(Math.max(0, est(id).saldo)); return atualizar(el, null); }
      if (!/\d/.test(inp.value)) return toast("Coloque a quantidade");
      const c = { q: Math.max(0, numIn(inp.value)), app: saldoNa(id) }; marcar(id, c); atualizar(el, c);
    };
    $("#descartar").onclick = () => confirmar("Descartar este inventário?", "A contagem feita até agora se perde. O estoque não muda.", async () => {
      clearTimeout(timer); pend = {}; await gravar([{ t: "del", c: "inventarios", id: inv.id }]); toast("Inventário descartado"); ir("#/estoque");
    }, "Descartar");
    $("#concluir").onclick = () => {
      const feitos = Object.keys(cont).length, f = faltam();
      if (!feitos) return toast("Confira pelo menos um item");
      const aj = Object.entries(cont).filter(([, c]) => difInv(c)).map(([id, c]) => ({ p: porId("produtos", id), c, dif: difInv(c), medio: est(id).medio }));
      const valor = soma(aj, x => x.dif * x.medio);
      modal(`<h2>Concluir inventário</h2>${f ? `<p style="color:#fcd34d">${f > 1 ? `Faltam ${f} itens sem conferir. Eles ficam` : "Falta 1 item sem conferir. Ele fica"} com a quantidade que está no app.</p>` : `<p>Todos os itens foram conferidos.</p>`}
        <label for="d">Data do inventário</label><input id="d" type="date" value="${hoje()}" max="${hoje()}">
        <p><b>${aj.length ? nInv(aj.length, "quantidade vai ser ajustada", "quantidades vão ser ajustadas") : "Nenhuma quantidade para ajustar"}</b></p>
        ${aj.length ? `<div class="lista">${listaLonga(aj.map(x => `<div class="item" style="cursor:default"><div class="meio"><div class="l1">${esc(x.p.nome)}</div><div class="l2">de ${valIn(x.c.app)} para ${valIn(x.c.q)}</div></div><b>${x.dif > 0 ? "+" : "−"}${valIn(Math.abs(x.dif))}</b></div>`), 6)}</div>
        <p class="peq mut">Valor do estoque: ${valor < 0 ? "−" : "+"}${reais(Math.abs(valor))}. O ajuste não muda o lucro.</p>` : ""}
        <div class="acoes"><button class="btn pri" id="ok">Concluir</button><button class="btn" data-fechar>Voltar</button></div>`, m => {
        m.querySelector("#ok").onclick = async ev => {
          const data = m.querySelector("#d").value || hoje();
          if (data > hoje()) return toast("A data não pode ser no futuro");
          if (!porId("inventarios", inv.id)?.aberto) { fecharModal(); toast("Este inventário já foi concluído em outro aparelho"); return ir("#/estoque"); }
          ev.target.disabled = true; clearTimeout(timer); pend = {};
          try {
            await gravar([...aj.map(x => novoMov(`inv_${inv.id}_${x.p.id}`, { data, tipo: x.dif > 0 ? "entrada" : "saida", produtoId: x.p.id, qtd: Math.abs(x.dif), valorUn: x.dif > 0 ? x.medio : 0, obs: `Inventário: de ${valIn(x.c.app)} para ${valIn(x.c.q)}` })),
              { t: "upd", c: "inventarios", id: inv.id, d: { aberto: false, data, feitoEm: Date.now(), conferidos: temQtd.length - f, total: temQtd.length, contagem: {}, ajustes: aj.map(x => ({ produtoId: x.p.id, nome: nomeCompleto(x.p), de: x.c.app, para: x.c.q })) } }]);
            fecharModal(); toast("Inventário concluído"); ir("#/estoque");
          } catch (x) { ev.target.disabled = false; falha(x); }
        };
      });
    };
  }
  function telaInventarioInicio() {
    const feitos = inventariosFeitos(), n = D.produtos.filter(p => est(p.id).saldo !== 0).length;
    $app.innerHTML = topo("Inventário", "#/estoque") + `<div class="card"><h3>Novo inventário</h3>
        <p>${n ? `${nInv(n, "item tem", "itens têm")} quantidade no app para você conferir.` : "Nenhum item tem quantidade no app. Dá para começar e colocar a quantidade do que você achar."}</p>
        <p class="peq mut">Você passa por cada item, confirma ou corrige a quantidade e, no fim, conclui com a data. A contagem fica guardada: pode parar e continuar depois, até em outro aparelho.</p>
        <button class="btn pri bloco" id="comecar">Começar inventário</button></div>
      ${feitos.length ? `<h3>Inventários feitos</h3>${feitos.map(i => dobra("inv-" + i.id, dataBR(i.data), `${i.conferidos} de ${i.total} · ${nInv((i.ajustes || []).length, "ajuste", "ajustes")}`, i.ajustes?.length ? `<div class="lista">${listaLonga(i.ajustes.map(a => `<a class="item" href="#/estoque/${a.produtoId}"><div class="meio"><div class="l1">${esc(a.nome)}</div><div class="l2">de ${valIn(a.de)} para ${valIn(a.para)}</div></div></a>`), 10)}</div>` : `<p class="peq mut">Tudo o que foi conferido estava certo.</p>`)).join("")}` : ""}` + nav("estoque");
    $("#comecar").onclick = async e => {
      e.target.disabled = true;
      try { await gravar([{ t: "set", c: "inventarios", id: novoId("inventarios"), d: { aberto: true, inicio: hoje(), contagem: {}, criado: Date.now() } }]); }
      catch (x) { e.target.disabled = false; falha(x); }
    };
  }

  // campos da montagem: cada um lista só as peças da sua categoria; o último pega o que sobrar
  const PARTES = [["Processador", "Processadores"], ["Placa-mãe", "Placas-mãe"], ["Kit de placa e processador", "Kits de placa e processador"], ["Memória RAM", "Memória RAM"], ["Placa de vídeo", "Placas de vídeo"], ["SSD e HD", "SSD e HD"], ["Fonte", "Fontes"], ["Gabinete", "Gabinetes"], ["Coolers e fans", "Coolers e fans"], ["Monitor", "Monitores"], ["Teclado, mouse e mousepad", "Teclado, mouse e mousepad"], ["Cabos e adaptadores", "Cabos e adaptadores"], ["Outras peças", ""]];
  function telaMontar() {
    k.editando(true);
    const vinc = vinculos(), partes = PARTES.map(([nome, cat]) => {
      const so = p => { const c = categoriaDe(p); return cat ? c === cat : c !== "PCs montados" && !PARTES.some(x => x[1] === c); };
      return { nome, so, itens: [], tem: D.produtos.filter(p => so(p) && est(p.id).saldo > 0).length, presas: D.produtos.filter(p => so(p) && vinc.has(p.id)).length };
    });
    const todos = () => partes.flatMap(p => p.itens);
    $app.innerHTML = topo("Montar PC", "#/estoque") + `<div class="card"><h3>Peças</h3>${partes.map((p, i) => `<div class="parte"><div class="entre"><div><b>${p.nome}</b><div class="peq mut">${p.tem ? `${p.tem} ${p.tem > 1 ? "opções" : "opção"} no estoque` : p.presas ? "nenhuma disponível" : "nada no estoque"}${p.presas ? ` · 🔒 ${p.presas} em uso` : ""}</div></div>
        <button class="btn peq" data-parte="${i}" aria-label="Adicionar ${p.nome}" ${p.tem || p.presas ? "" : "disabled"}>+ Adicionar</button></div><div data-itens="${i}"></div></div>`).join("")}
        <p class="peq mut">Dá para colocar mais de uma peça no mesmo campo. Se uma peça estiver no campo errado, troque a categoria dela em Estoque → Editar.</p></div>
      <div class="card"><div class="grade2"><div><label for="margem">Margem (%)</label><input id="margem" inputmode="decimal" value="${valIn(cfg().margemPC)}"></div>
        <div class="dado"><div class="r" style="margin-top:10px">Custo das peças</div><span class="total" id="custo"></span></div></div>
        <div class="entre" style="margin-top:10px"><span>Preço de venda sugerido</span><span class="total" id="preco"></span></div></div>
      <div class="card"><label for="nome" style="margin-top:0">Nome do PC</label><input id="nome" placeholder="Ex.: PC Ryzen 5 5500 + RTX 3060">
        <label class="check" style="margin-top:12px"><input type="checkbox" id="vinc" checked> Vincular as peças a este PC</label>
        <p class="peq mut">Vinculada, a peça mostra em qual PC ela está quando você pesquisar por ela no estoque.</p>
        <div class="acoes"><button class="btn pri" id="vender">Registrar a venda</button><button class="btn" id="guardar">Já montei: guardar no estoque</button></div>
        <p class="peq mut">Só para calcular? É só sair da tela: nada muda no estoque. Ao guardar, as peças saem e o PC pronto entra com o custo somado.</p></div>`;
    const preco = () => Math.ceil(custoPecas(todos()) * (1 + numIn($("#margem").value) / 100));
    const conta = () => { $("#custo").textContent = reais(custoPecas(todos())); $("#preco").textContent = reais(preco()); };
    partes.forEach((p, i) => { $(`[data-parte="${i}"]`).onclick = editorPecas($(`[data-itens="${i}"]`), p.itens, { so: p.so, titulo: p.nome }, conta).adicionar; });
    $("#margem").oninput = conta;
    const usados = () => todos().filter(i => i.qtd > 0);
    $("#vender").onclick = () => {
      if (!usados().length) return toast("Escolha as peças");
      rascunho = { item: $("#nome").value.trim(), categoria: "PC gamer", categoriaPronta: true, itens: usados(), custo: custoPecas(usados()), valor: preco() };
      trocarPara("#/vendas/nova");
    };
    $("#guardar").onclick = async e => {
      const nome = $("#nome").value.trim(), l = usados();
      if (!l.length || !nome) return toast("Escolha as peças e dê um nome ao PC");
      if (D.produtos.some(x => chaveProduto(x.nome) === chaveProduto(nome))) return toast("Já existe um item com esse nome: mude um detalhe");
      e.target.disabled = true;
      try {
        const id = novoId("produtos"), o = { data: hoje(), origem: "montagem", origemId: id };
        await gravar([{ t: "set", c: "produtos", id, d: { nome, condicao: "Montado", categoria: "PCs montados", montagem: true, vinculado: $("#vinc").checked, obs: l.map(i => `${i.qtd}x ${i.nome}`).join("; "), criado: Date.now() } },
          ...l.map((i, n) => novoMov(`mont_${id}_${n}`, { ...o, tipo: "saida", produtoId: i.produtoId, qtd: i.qtd, custoUn: i.custoUn, obs: `Montagem: ${nome}` })),
          novoMov(`mont_${id}_pc`, { ...o, tipo: "entrada", produtoId: id, qtd: 1, valorUn: custoPecas(l), obs: "PC montado" })]);
        toast("PC guardado no estoque"); trocarPara(`#/estoque/${id}`);
      } catch (x) { e.target.disabled = false; falha(x); }
    };
  }

  /* ================= contas a receber ================= */
  const osSemConta = () => osEntregues().filter(o => o.pagamento?.pago === false && !porId("contas", `os_${o.id}`));
  const situacao = p => !p ? `<span class="tag st-pronto">Quitada</span>` : !p.venc ? `<span class="tag">Sem data</span>` : p.venc < hoje() ? `<span class="tag" style="background:#991b1b">Venceu ${dataBR(p.venc)}</span>` : p.venc === hoje() ? `<span class="tag st-aprovacao">Vence hoje</span>` : `<span class="tag">Vence ${dataBR(p.venc)}</span>`;
  const itemConta = c => { const p = proxima(c); return `<a class="item" href="#/receber/${c.id}"><div class="meio"><div class="l1">${esc(c.nome)} · ${esc(c.item)}</div><div class="l2">${p ? `próxima: ${reais(p.valor)}` : `total ${reais(totalConta(c))}`}</div></div><div style="text-align:right"><b>${reais(p ? aberto(c) : 0)}</b><div style="margin-top:4px">${situacao(p)}</div></div></a>`; };
  function telaReceber(q) {
    const quitadas = q.get("f") === "quitadas", abertas = D.contas.filter(c => aberto(c) > 0);
    const venc = soma(abertas.flatMap(c => c.parcelas.filter(p => !p.pago && p.venc && p.venc < hoje())), p => p.valor);
    const l = quitadas ? D.contas.filter(c => aberto(c) <= 0).sort((a, b) => String(b.data).localeCompare(String(a.data))) : abertas.sort((a, b) => (proxima(a).venc || "9").localeCompare(proxima(b).venc || "9"));
    const pend = quitadas ? [] : osSemConta();
    $app.innerHTML = topo("Contas a receber", "#/mais") + `<div class="card"><div class="entre"><div><div class="mut peq">Falta receber</div><span class="total">${reais(soma(abertas, aberto) + soma(osSemConta(), o => k.calc(o).total))}</span></div>
        <div style="text-align:right"><div class="mut peq">Vencido</div><span class="total">${reais(venc)}</span></div></div></div>
      <div class="chips"><a class="chip ${quitadas ? "" : "sel"}" href="#/receber" style="text-decoration:none">Em aberto</a><a class="chip ${quitadas ? "sel" : ""}" href="#/receber?f=quitadas" style="text-decoration:none">Quitadas</a></div>
      <div class="lista">${pend.map(o => `<a class="item" href="#/receber/nova?os=${o.id}"><div class="meio"><div class="l1">${esc(o.clienteNome)} · OS ${k.numOS(o.num)}</div><div class="l2">Entregue sem parcelas definidas: toque para definir</div></div><b>${reais(k.calc(o).total)}</b></a>`).join("")}${l.map(itemConta).join("") || (pend.length ? "" : `<div class="vazio">${quitadas ? "Nenhuma conta quitada ainda." : "Ninguém te deve nada."}</div>`)}</div>
      <button class="fab" data-ir="#/receber/nova" aria-label="Nova conta">+</button>` + nav("mais");
  }
  function telaFormConta(id, q) {
    const c = id ? porId("contas", id) : null, os = !id && q.get("os") ? k.oss().find(o => o.id === q.get("os")) : null;
    if (id && !c) return ir("#/receber");
    k.editando(true);
    const cli = os && k.cliPorId(os.clienteId);
    const o = c || (os ? { nome: os.clienteNome, fone: cli?.fone || os.clienteFone, item: `OS ${k.numOS(os.num)} – ${k.aparelho(os)}` } : {});
    $app.innerHTML = topo(c ? "Editar conta" : "Nova conta a receber", c ? `#/receber/${c.id}` : "#/receber") + `<form id="f" class="card" autocomplete="off">
      <div class="grade2"><div><label for="nome">Quem deve</label><input id="nome" required list="dlc" value="${esc(o.nome || "")}"><datalist id="dlc">${k.clientes().map(x => `<option value="${esc(x.nome)}">`).join("")}</datalist></div>
      <div><label for="fone">WhatsApp</label><input id="fone" type="tel" value="${esc(fmtFone(o.fone || ""))}"></div></div>
      <label for="item">Do quê</label><input id="item" required value="${esc(o.item || "")}">
      ${c ? "" : `<label for="total">Valor total</label><input id="total" inputmode="decimal" required value="${os ? valIn(k.calc(os).total) : ""}">${htmlParcelas()}`}
      <label for="obs">Observação</label><input id="obs" value="${esc(o.obs || "")}">
      <button class="btn pri bloco" type="submit" style="margin-top:14px">Salvar</button></form>`;
    $("#nome").onchange = e => { const x = k.clientes().find(y => semAcento(y.nome) === semAcento(e.target.value.trim())); if (x?.fone && !$("#fone").value) $("#fone").value = fmtFone(x.fone); };
    $("#f").onsubmit = async ev => {
      ev.preventDefault(); const btn = ev.submitter;
      const nome = $("#nome").value.trim(), d = { nome, clienteId: k.clientes().find(x => semAcento(x.nome) === semAcento(nome))?.id || o.clienteId || "", fone: soDig($("#fone").value), item: $("#item").value.trim(), obs: $("#obs").value.trim() };
      const total = c ? 0 : numIn($("#total").value); if (!c && total <= 0) return toast("Coloque o valor total");
      if (btn) btn.disabled = true;
      try {
        const cid = c?.id || (os ? `os_${os.id}` : novoId("contas"));
        await gravar([c ? { t: "upd", c: "contas", id: cid, d } : { t: "set", c: "contas", id: cid, d: { ...d, data: hoje(), parcelas: lerParcelas($app, total, hoje()), origem: os ? "os" : "manual", origemId: os?.id || "", criado: Date.now() } }]);
        toast("Conta salva"); trocarPara(`#/receber/${cid}`);
      } catch (e) { falha(e); if (btn) btn.disabled = false; }
    };
  }
  async function salvarParcelas(c, parcelas) {
    const ops = [{ t: "upd", c: "contas", id: c.id, d: { parcelas } }];
    const os = c.origem === "os" && k.oss().find(o => o.id === c.origemId);
    if (os?.pagamento) ops.push({ t: "upd", c: "os", id: os.id, d: { "pagamento.pago": parcelas.every(p => p.pago) } });
    await gravar(ops);
  }
  const textoCobranca = (c, p) => `Olá, ${k.primeiroNome(c.nome)}! Tudo bem? Passando para lembrar da parcela de *${reais(p.valor)}* (${c.item})${p.venc ? (p.venc < hoje() ? `, que venceu em ${dataBR(p.venc)}` : p.venc === hoje() ? ", que vence hoje" : `, que vence em ${dataBR(p.venc)}`) : ""}.\n\nPode ser por Pix. Qualquer coisa, me chama por aqui!\n\n${cfg().nome} · ${cfg().fone}`;
  const foneConta = c => c.fone || k.cliPorId(c.clienteId)?.fone || "";
  function telaConta(id) {
    const c = porId("contas", id);
    if (!c) { $app.innerHTML = topo("Conta", "#/receber") + `<div class="vazio">Conta não encontrada.</div>` + nav("mais"); return; }
    const p = proxima(c), fone = foneConta(c), falta = aberto(c);
    const origem = c.origem === "os" ? `<a href="#/os/${c.origemId}">Ver a OS</a>` : c.origem === "venda" ? `<a href="#/vendas/${c.origemId}">Ver a venda</a>` : "";
    $app.innerHTML = topo(esc(c.nome), "#/receber") + `<div class="card"><div class="entre"><b>${esc(c.item)}</b>${situacao(p)}</div>
      <div class="grade2" style="margin-top:10px"><div class="dado"><div class="r">Falta receber</div><span class="total">${reais(falta)}</span></div><div class="dado"><div class="r">Total · já pago</div>${reais(totalConta(c))} · ${reais(totalConta(c) - falta)}</div></div>
      ${c.obs ? `<p class="peq">${esc(c.obs)}</p>` : ""}${origem}
      <div class="acoes">${p && fone ? `<a class="btn wa" href="${k.linkWa(fone, textoCobranca(c, p))}" target="_blank" rel="noopener">Lembrar no WhatsApp</a>` : ""}<a class="btn" href="#/receber/${id}/editar">Editar</a></div>
      ${p && !fone ? `<p class="peq mut">Cadastre o WhatsApp em Editar para mandar o lembrete.</p>` : ""}</div>
      <h3>Parcelas</h3><div class="lista">${c.parcelas.map((x, i) => `<div class="item" style="cursor:default"><div class="meio"><div class="l1">${esc(x.rot)} · ${reais(x.valor)}</div><div class="l2">${x.pago ? `Pago${x.pagoEm ? " em " + dataBR(x.pagoEm) : ""}${x.forma ? " · " + esc(x.forma) : ""}` : x.venc ? "Vence " + dataBR(x.venc) : "Sem vencimento"}</div></div>
        ${x.pago ? `<button class="btn peq" data-desf="${i}">Desfazer</button>` : `<button class="btn peq" data-venc="${i}">Data</button><button class="btn peq ok" data-rec="${i}">Receber</button>`}</div>`).join("")}</div>
      ${c.origem === "os" || c.origem === "venda" ? "" : `<button class="btn perigo" id="excluir" style="margin-top:14px">Excluir conta</button>`}` + nav("mais");
    $app.querySelectorAll("[data-rec]").forEach(b => b.onclick = () => {
      const i = +b.dataset.rec, x = c.parcelas[i];
      modal(`<h2>Receber ${esc(x.rot)}</h2><div class="grade2"><div><label for="v">Valor recebido</label><input id="v" inputmode="decimal" value="${valIn(x.valor)}"></div><div><label for="d">Data</label><input id="d" type="date" value="${hoje()}"></div>
        <div><label for="fp">Forma</label><select id="fp">${k.PAGAMENTOS.filter(f => !f.startsWith("A receber")).map(f => `<option>${f}</option>`).join("")}</select></div></div>
        <p class="peq mut">Se receber menos ou mais, a diferença vai para a próxima parcela.</p><div class="acoes"><button class="btn ok" id="ok">Confirmar</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
        m.querySelector("#ok").onclick = async ev => {
          const v = cent(numIn(m.querySelector("#v").value));
          if (v <= 0) return toast("Coloque o valor recebido"); if (v > falta) return toast(`Só faltam ${reais(falta)}`);
          ev.target.disabled = true;
          try { await salvarParcelas(c, receber(c.parcelas, i, v, m.querySelector("#d").value || hoje(), m.querySelector("#fp").value)); fecharModal(); toast("Recebimento registrado"); } catch (e) { ev.target.disabled = false; falha(e); }
        };
      });
    });
    $app.querySelectorAll("[data-desf]").forEach(b => b.onclick = () => confirmar("Desfazer este recebimento?", "A parcela volta a ficar em aberto.", () => salvarParcelas(c, c.parcelas.map((x, i) => i === +b.dataset.desf ? { ...x, pago: false, pagoEm: "", forma: "" } : x)), "Desfazer"));
    $app.querySelectorAll("[data-venc]").forEach(b => b.onclick = () => { const i = +b.dataset.venc; modal(`<h2>Mudar vencimento</h2><label for="d">Nova data</label><input id="d" type="date" value="${c.parcelas[i].venc || hoje()}"><div class="acoes"><button class="btn pri" id="ok">Salvar</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
      m.querySelector("#ok").onclick = async () => { try { await salvarParcelas(c, c.parcelas.map((x, j) => j === i ? { ...x, venc: m.querySelector("#d").value } : x)); fecharModal(); } catch (e) { falha(e); } };
    }); });
    $("#excluir")?.addEventListener("click", () => confirmar("Excluir esta conta?", "As parcelas somem do app. Isso não pode ser desfeito.", async () => { await gravar([{ t: "del", c: "contas", id }]); ir("#/receber"); }));
  }

  /* ================= resumo no início ================= */
  function cartoesInicio() {
    const ym = hoje().slice(0, 7), r = resumo(ym), limite = isoDe(new Date(Date.now() + 7 * 864e5));
    const perto = D.contas.filter(c => { const p = proxima(c); return p && p.venc && p.venc <= limite; }).sort((a, b) => proxima(a).venc.localeCompare(proxima(b).venc));
    const recPerto = recorrentes().filter(c => c.recorrente.proxima <= limite);
    const ultVendas = D.vendas.map(v => [v.data, v.criado || 0, itemVenda(v)]).concat(osEntregues().map(o => [o.entregueEm, o.criado || 0, itemOSVenda(o)])).sort((a, b) => b[0].localeCompare(a[0]) || b[1] - a[1]).slice(0, 15).map(x => x[2]);
    const ultCompras = D.compras.slice().sort((a, b) => b.data.localeCompare(a.data) || (b.criado || 0) - (a.criado || 0)).slice(0, 15).map(itemCompra);
    const bloco = (rt, nome, novo, total, l) => dobra("ini-" + rt, nome, `${reais(total)} no mês`, `<div class="lin" style="margin-bottom:10px"><a class="btn pri peq" href="#/${rt}/${novo}">+ Registrar</a><a class="btn peq" href="#/${rt}">Ver todas por mês</a></div>
        <div class="lista">${listaLonga(l, 5) || `<div class="mut">Nada registrado ainda.</div>`}</div>`);
    return `<a class="card tres" href="#/faturamento"><span><span class="mut peq">Faturado no mês</span><b>${reais(r.bruto)}</b></span><span><span class="mut peq">Lucro do mês</span><b>${reais(r.lucro)}</b></span><span><span class="mut peq">Saldo do mês</span><b class="${r.saldo < 0 ? "desce" : ""}">${reais(r.saldo)}</b></span></a>
      ${recPerto.length ? `<h3>Compras recorrentes para registrar</h3><div class="lista" style="margin-bottom:14px">${recPerto.map(itemRecorrente).join("")}</div>` : ""}
      ${bloco("vendas", "Vendas", "nova", r.bruto, ultVendas)}
      ${bloco("compras", "Compras", "nova", r.compras, ultCompras)}
      ${perto.length ? `<h3>Para receber (vencidas e próximos 7 dias)</h3><div class="lista" style="margin-bottom:14px">${perto.map(itemConta).join("")}</div>` : ""}`;
  }
  function telaMais() {
    const it = [["receber", "💰", "Contas a receber", `Faltam ${reais(soma(D.contas, aberto) + soma(osSemConta(), o => k.calc(o).total))}`], ["clientes", "👥", "Clientes", `${k.clientes().length} cadastrados`], ["diagnostico", "🩺", "Guia de diagnóstico", "Causas prováveis e panic full"], ["montar", "🖥️", "Montar PC", "Calcular custo e preço"], ["importar", "📥", "Importar planilhas", "Vendas, compras, estoque e dívidas"], ["ajustes", "⚙️", "Ajustes", "Preços, textos, cópia de segurança"]];
    $app.innerHTML = topo("Mais") + `<div class="lista">${it.map(([r, i, t, s]) => `<a class="item" href="#/${r}"><span style="font-size:24px">${i}</span><div class="meio"><div class="l1">${t}</div><div class="l2">${s}</div></div></a>`).join("")}</div>` + nav("mais");
  }

  /* ================= importação ================= */
  let xlsxPronto = null;
  const carregarXLSX = () => xlsxPronto ??= new Promise((ok, erro) => {
    if (window.XLSX) return ok(window.XLSX);
    const s = document.createElement("script"); s.src = "xlsx.mini.min.js";
    s.onload = () => ok(window.XLSX); s.onerror = () => { xlsxPronto = null; erro(new Error("não achei o arquivo xlsx.mini.min.js no site")); };
    document.head.appendChild(s);
  });
  function telaImportar() {
    k.editando(true);
    const importados = COLECOES.reduce((s, c) => s + D[c].filter(x => x.importado).length, 0);
    $app.innerHTML = topo("Importar planilhas", "#/mais") + `<div class="card"><p style="margin-top:0">Escolha as duas planilhas: <b>Manutenção e compra e venda de eletrônicos</b> e <b>Estoque PC</b>. Pode selecionar as duas juntas.</p>
      <input type="file" id="arq" accept=".xlsx" multiple>
      <p class="peq mut">Antes de gravar, o app mostra um resumo para você conferir. As planilhas não são alteradas, e importar de novo não duplica as linhas que já entraram.</p></div>
      <div id="previa"></div>
      ${importados ? `<div class="card"><h3>Já importado</h3><p>${importados} registros vieram das planilhas.</p><button class="btn perigo" id="apagar">Apagar tudo que foi importado</button><p class="peq mut">Serve para recomeçar a importação. O que você cadastrou direto no app continua.</p></div>` : ""}` + nav("mais");
    $("#arq").onchange = async e => {
      const arqs = [...e.target.files]; if (!arqs.length) return;
      $("#previa").innerHTML = `<div class="card mut">Lendo…</div>`;
      try {
        const X = await carregarXLSX(), abas = {};
        for (const a of arqs) { const w = X.read(await a.arrayBuffer(), { type: "array" }); for (const n of w.SheetNames) abas[n] = X.utils.sheet_to_json(w.Sheets[n], { header: 1, raw: true, defval: null, blankrows: true }); }
        previa(lerAbas(abas, D.produtos));
      } catch (x) { console.error(x); $("#previa").innerHTML = `<div class="aviso erro">Não consegui ler: ${esc(x.message || x)}</div>`; }
    };
    $("#apagar")?.addEventListener("click", () => confirmar("Apagar tudo que foi importado?", "Vendas, compras, estoque e contas vindos das planilhas são apagados, inclusive o que você mudou neles depois. Isso não pode ser desfeito.", async () => {
      if (!navigator.onLine) throw new Error("conecte à internet primeiro");
      const usados = new Set(D.movs.filter(m => !m.importado).map(m => m.produtoId)); // peça usada em algo do app continua cadastrada
      await gravar(COLECOES.flatMap(c => D[c].filter(x => x.importado && !(c === "produtos" && usados.has(x.id)))
        .flatMap(x => [{ t: "del", c, id: x.id }, ...(c === "vendas" ? apagarMovs("venda", x.id) : c === "compras" ? apagarMovs("compra", x.id) : [])])));
      toast("Importação apagada"); setTimeout(telaImportar, 300);
    }, "Apagar"));
  }
  function previa(r) {
    if (!r.achou.length) { $("#previa").innerHTML = `<div class="aviso erro">Não achei nessas planilhas nenhuma aba conhecida (Vendas, Compras, Estoque, Movimentações, Dividas a receber).</div>`; return; }
    const novos = {}; for (const c of COLECOES) { const tem = new Set(D[c].map(x => x.id)); novos[c] = r[c].filter(x => !tem.has(x.id)); }
    const n = COLECOES.reduce((s, c) => s + novos[c].length, 0), perto = (a, b) => Math.abs(a - b) < 0.05;
    const ent = {}; for (const m of r.movs) { const p = ent[m.produtoId] ??= { e: 0, s: 0, v: 0 }; if (m.tipo === "entrada") { p.e += m.qtd; p.v += m.qtd * m.valorUn; } else p.s += m.qtd; }
    const valEst = soma(Object.values(ent), p => p.e ? (p.e - p.s) * p.v / p.e : 0), valContas = soma(r.contas, aberto);
    const conf = [], cf = r.conferencia;
    if (cf.meses && r.achou.includes("vendas")) { const ms = cf.meses.map(m => m.mes), dentro = l => l.filter(x => ms.includes(x.data.slice(0, 7))); conf.push(["Total vendido", soma(cf.meses, m => m.bruto), soma(dentro(r.vendas), x => x.valor)], ["Total de compras", soma(cf.meses, m => m.compras), soma(dentro(r.compras), x => x.valor)]); }
    if (cf.estoque !== undefined) conf.push(["Valor do estoque", cf.estoque, valEst]);
    if (cf.contas !== undefined) conf.push(["Falta receber", cf.contas, valContas]);
    const semCat = novos.vendas.filter(v => v.semCategoria), nomes = { vendas: "Vendas", compras: "Compras", produtos: "Peças", movs: "Movimentações de estoque", contas: "Contas a receber" };
    $("#previa").innerHTML = `<div class="card"><h3>O que vai entrar</h3><table class="tab"><tr><th></th><th class="v">Na planilha</th><th class="v">Novos</th></tr>
        ${COLECOES.filter(c => r[c].length).map(c => `<tr><td>${nomes[c]}</td><td class="v">${r[c].length}</td><td class="v"><b>${novos[c].length}</b></td></tr>`).join("")}</table></div>
      ${conf.length ? `<div class="card"><h3>Conferência</h3><table class="tab"><tr><th></th><th class="v">Planilha</th><th class="v">App</th></tr>${conf.map(([t, a, b]) => `<tr><td>${perto(a, b) ? "✅" : "⚠️"} ${t}</td><td class="v">${reais(a)}</td><td class="v">${reais(b)}</td></tr>`).join("")}</table></div>` : ""}
      ${semCat.length ? `<div class="card"><h3>Vendas sem categoria</h3>${semCat.map((v, i) => `<label for="sc${i}">${esc(v.item)}</label><select id="sc${i}" data-sc="${i}">${CATEGORIAS.map(c => `<option ${v.categoria === c ? "selected" : ""}>${c}</option>`).join("")}</select>`).join("")}</div>` : ""}
      ${r.avisos.length ? `<div class="aviso">${r.avisos.map(esc).join("<br>")}</div>` : ""}
      ${n ? `<button class="btn pri bloco" id="gravar" style="margin-bottom:12px">Importar ${n} registros</button>` : `<div class="aviso">Tudo que está nas planilhas já foi importado.</div>`}`;
    $app.querySelectorAll("[data-sc]").forEach(s => s.onchange = () => { semCat[+s.dataset.sc].categoria = s.value; });
    $("#gravar")?.addEventListener("click", async e => {
      if (!navigator.onLine) return toast("Conecte à internet para importar");
      const b = e.target; b.disabled = true; b.textContent = "Importando…";
      try {
        // peças primeiro: se a internet cair no meio, é só importar de novo que entra o que faltou
        await gravar(["produtos", "movs", "vendas", "compras", "contas"].flatMap(c => novos[c].map(x => { const { semCategoria, ...d } = semId(x); return { t: "set", c, id: x.id, d }; })));
        toast(`${n} registros importados`); ir(`#/faturamento?a=${hoje().slice(0, 4)}`);
      } catch (x) { b.disabled = false; b.textContent = "Tentar de novo"; falha(x); }
    });
  }

  document.addEventListener("click", e => { const b = e.target.closest("[data-ir]"); if (b) ir(b.dataset.ir); });

  /* ================= rotas deste arquivo ================= */
  function abrir([a, b, c], q) {
    if (a === "mais") telaMais();
    else if (a === "lucro") trocarPara(`#/faturamento${/^\d{4}$/.test(q.get("a") || "") ? `?a=${q.get("a")}` : ""}`); // endereço antigo
    else if (a === "faturamento") telaFaturamento(q);
    else if (a === "importar") telaImportar();
    else if (a === "montar") telaMontar();
    else if (a === "inventario") telaInventario();
    else if (a === "vendas") b ? telaFormVenda(b === "nova" ? null : b) : telaVendas(q);
    else if (a === "compras") b ? telaFormCompra(b === "nova" ? null : b) : telaCompras(q);
    else if (a === "estoque") b === "novo" ? telaFormProduto(null) : b && c === "editar" ? telaFormProduto(b) : b ? telaProduto(b) : telaEstoque();
    else if (a === "receber") b === "nova" ? telaFormConta(null, q) : b && c === "editar" ? telaFormConta(b, q) : b ? telaConta(b) : telaReceber(q);
    else return false;
    return true;
  }
  return { D, COLECOES, abrir, recalcular, gravar, est, escolherPeca, nomeCap, htmlParcelas, lerParcelas, opsEntregaOS, opsDesfazerOS, cartoesInicio, porId };
}
