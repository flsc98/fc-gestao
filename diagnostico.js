/* FC TECH Gestão — guia de diagnóstico: tela de perguntas, causas prováveis e leitura do panic-full.
   O conteúdo fica em roteiros.js e panic.js. Na OS, grava em os.diag { prob, resp, lembrar [], conclusao, panic, em }. */
import { familia, problema, sugerir, leitura, lerMedida, avaliar, ehApple, GRUPOS } from "./roteiros.js?v=2.12";
import { lerPanic, pistasDoPanic } from "./panic.js?v=2.12";

export function criarDiagnostico(k) {
  const { $app, esc } = k, $ = s => $app.querySelector(s);
  let avulso = { tipo: "Celular", diag: {} }; // guia aberto pelo Mais: não grava em lugar nenhum
  const diagDe = os => { const d = os.diag || {}; return { ...d, prob: problema(os.tipo, d.prob) ? d.prob : sugerir(os.tipo, os.defeito), resp: { ...(d.resp || {}) }, lembrar: [...(d.lembrar || [])] }; };
  const conta = (tipo, d) => avaliar(tipo, d.prob, d.resp, pistasDoPanic(d.panic));
  const temAlgo = d => d && (Object.keys(d.resp || {}).length || d.panic || d.conclusao);

  // resumo na página da OS
  function cartao(os) {
    const d = os.diag, r = temAlgo(d) && conta(os.tipo, d), c = r && r.causas[0];
    return `<div class="card"><h3>Diagnóstico</h3>
      ${d?.conclusao ? `<div class="dado"><div class="r">Causa encontrada</div><b class="longo">${esc(d.conclusao)}</b></div>` : ""}
      ${c && !d.conclusao ? `<div class="dado"><div class="r">${esc(problema(os.tipo, d.prob)?.nome || "")} · ${r.feitos} teste(s)</div><b>${esc(c.nome)}</b> <span class="tag ${c.cls}">${c.nivel}</span></div>` : ""}
      ${d?.panic?.achados?.length ? `<div class="dado"><div class="r">Panic full</div>${esc([...new Set(d.panic.achados.map(a => a.nome))].join(", "))}</div>` : ""}
      ${!temAlgo(d) ? `<p class="mut peq" style="margin-top:0">Responda aos testes e veja as causas mais prováveis e o que conferir em seguida.</p>` : ""}
      <a class="btn ${temAlgo(d) ? "" : "pri"}" href="#/os/${os.id}/diagnostico">${temAlgo(d) ? "Continuar diagnóstico" : "Começar diagnóstico"}</a></div>`;
  }

  function telaDaOS(id) {
    const os = k.osPorId(id);
    if (!os) return k.ir("#/os");
    const d = diagDe(os);
    // grava a cada resposta; sem internet, fica guardado no aparelho e sobe depois
    tela({ tipo: os.tipo, os, d, salvar: () => k.salvarOS(id, { diag: { ...d, em: Date.now() } }).catch(k.falha) });
  }
  const telaAvulsa = () => tela({ tipo: avulso.tipo, d: avulso.diag, salvar: () => {} });

  function tela({ tipo, os, d, salvar }) {
    k.editando(true);
    d.resp ??= {}; d.lembrar ??= [];
    const f = familia(tipo), cel = tipo === "Celular" || tipo === "Tablet";
    const falta = os ? [["modelo", "modelo"], ["defeito", "defeito informado"], ["estado", "estado na entrada"], ["serie", "IMEI ou nº de série"]].filter(([c]) => !os[c]).map(([, n]) => n) : [];
    if (os && !os.senha && !(os.padrao || []).length) falta.push("senha");
    $app.innerHTML = k.topo(os ? `Diagnóstico ${k.numOS(os.num)}` : "Guia de diagnóstico", os ? `#/os/${os.id}` : "#/mais") + `
      ${os ? `<div class="card"><div class="mut peq">${esc(os.clienteNome)} · ${esc(k.aparelho(os))}</div><div class="longo">${esc(os.defeito)}</div>
        ${falta.length ? `<p class="peq" style="margin-bottom:0">⚠️ Falta na OS: ${falta.join(", ")}. <a href="#/os/${os.id}/editar">Preencher</a></p>` : ""}</div>`
        : `<div class="card"><label for="gtipo" style="margin-top:0">Aparelho</label><select id="gtipo">${k.TIPOS.map(t => `<option ${t === tipo ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
          <p class="peq mut" style="margin-bottom:0">Consulta rápida: nada fica gravado. Para guardar, abra o diagnóstico pela OS.</p></div>`}
      <div class="card"><h3>Qual é o problema?</h3><div class="chips quebra">${f.problemas.map(p => `<button type="button" class="chip" data-prob="${p.id}">${esc(p.nome)}</button>`).join("")}</div></div>
      ${cel ? k.dobra("guia-panic", "Panic full (iPhone)", d.panic ? "lido" : "", `
        <p class="peq mut" style="margin-top:0">Para iPhone que reinicia sozinho. No iPhone: Ajustes → Privacidade e Segurança → Análise e Melhorias → Dados de Análise, e abra o arquivo mais novo que começa com <b>panic-full</b>. Se ele reinicia antes disso, tire pelo PC com o 3uTools. Copie o texto inteiro.</p>
        <textarea id="ptxt" placeholder="Cole aqui o texto do panic-full" autocapitalize="off" spellcheck="false"></textarea>
        <div class="acoes" style="margin-top:8px"><button type="button" class="btn pri" id="pler">Ler panic full</button><button type="button" class="btn" id="plimpa">Limpar</button></div><div id="pres"></div>`, !!os && ehApple(os)) : ""}
      <div id="roteiro"></div><div class="guia-barra" id="barra" hidden></div>`;

    // ---- panic full ----
    const desenharPanic = () => {
      const p = d.panic, alvo = $("#pres"); if (!alvo) return;
      if (!p) { alvo.innerHTML = ""; return; }
      const semNada = !p.achados.length;
      alvo.innerHTML = `<div class="teste"><div class="peq mut">${esc([p.modelo ? p.modelo + (p.modeloDaOS ? " (modelo escrito na OS)" : "") : "Modelo não identificado", p.ios && "iOS " + p.ios].filter(Boolean).join(" · "))}</div>
        ${p.achados.map(a => `<div style="margin-top:8px"><b>${esc(a.nome)}</b> ${a.duv ? `<span class="tag st-aprovacao">Não confirmado</span>` : ""}<div class="peq mut">Código: ${esc(a.cod)}</div><div class="peq">${esc(a.fazer)}</div></div>`).join("")}
        ${p.estranhos.length ? `<div class="aviso" style="margin:10px 0 0"><b>Código não reconhecido:</b> ${esc(p.estranhos.join("; "))}<div class="peq">${p.modelo ? "Ainda não tenho a tradução dele para esse modelo." : "O significado muda de modelo para modelo. Cole o texto inteiro, com a linha “product”, ou escreva o modelo na OS."} <a href="https://www.ifixit.com/Wiki/iPhone_SMC_Panic_Assertion_Failed" target="_blank" rel="noopener">Ver a tabela do iFixit</a></div></div>` : ""}
        ${semNada && !p.estranhos.length ? `<div class="aviso" style="margin:10px 0 0">Não reconheci a causa neste texto. Pode ser um tipo de panic que ainda não está cadastrado, ou faltou parte do texto.</div>` : ""}
        ${p.linha && (semNada || p.achados.some(a => a.duv)) ? `<div class="peq mut" style="margin-top:8px;overflow-wrap:anywhere">${esc(p.linha)}</div>` : ""}
        ${p.achados.some(a => a.duv) ? `<p class="peq mut">“Não confirmado”: as fontes discordam, ou o texto só dá uma pista. Teste a peça antes de comprar.</p>` : ""}
        <p class="peq mut" style="margin-bottom:0">Compare dois ou três arquivos do mesmo iPhone: se o código se repete, a indicação é mais forte.</p></div>`;
    };
    $("#pler")?.addEventListener("click", () => {
      const r = lerPanic($("#ptxt").value, os?.modelo);
      if (!r.valido) return k.toast("Esse texto não parece um panic full");
      const { valido, ...p } = r; d.panic = p; // só o resultado é gravado, não o texto
      if (!d.prob) d.prob = "reinicia";
      salvar(); desenharPanic(); desenharRoteiro();
    });
    $("#plimpa")?.addEventListener("click", () => { $("#ptxt").value = ""; if (!d.panic) return; delete d.panic; salvar(); desenharPanic(); atualizar(); });

    // ---- perguntas ----
    const htmlTeste = tid => {
      const t = f.testes[tid], v = d.resp[tid];
      return `<div class="teste" data-teste="${tid}"><b>${esc(t.nome)}</b>${t.como ? `<div class="peq mut">${esc(t.como)}</div>` : ""}
        ${t.faixas ? `<div class="medida"><input data-med="${tid}" inputmode="decimal" autocomplete="off" aria-label="${esc(t.nome)}" placeholder="${t.un === "A" ? "Ex.: 0,05" : "Ex.: 3,85"}" value="${esc(v ?? "")}"><span>${t.un === "A" ? "ampères" : "volts"}</span></div>`
          : `<div class="chips quebra">${t.ops.map(o => `<button type="button" class="chip" data-op="${o.id}">${esc(o.t)}</button>`).join("")}</div>`}
        <div class="peq leit"></div></div>`;
    };
    function desenharRoteiro() {
      const pr = problema(tipo, d.prob);
      $app.querySelectorAll("[data-prob]").forEach(b => b.classList.toggle("sel", b.dataset.prob === d.prob));
      if (!pr) { $("#roteiro").innerHTML = `<p class="mut">Escolha o problema para ver os testes.</p>`; $("#barra").hidden = true; return; }
      $("#roteiro").innerHTML = `
        <div class="card"><h3>Lembre de conferir</h3>${pr.lembrar.map(l => `<label class="check" style="margin-bottom:6px"><input type="checkbox" data-lem="${esc(l)}" ${d.lembrar.includes(l) ? "checked" : ""}> ${esc(l)}</label>`).join("")}</div>
        ${[1, 2, 3].map(g => { const l = pr.testes.filter(t => f.testes[t].g === g); return l.length ? `<div class="card"><h3>${GRUPOS[g]}</h3>${l.map(htmlTeste).join("")}</div>` : ""; }).join("")}
        <div class="card" id="causas"></div>
        <div class="card"><label for="concl" style="margin-top:0">Causa encontrada (preencha quando confirmar)</label><input id="concl" value="${esc(d.conclusao || "")}" placeholder="Ex.: curto no capacitor da linha principal">
          <div class="acoes"><button type="button" class="btn perigo peq" id="zerar">Limpar respostas</button>${os ? `<a class="btn pri" href="#/os/${os.id}">Voltar para a OS</a>` : ""}</div></div>`;
      $("#concl").onchange = e => { d.conclusao = e.target.value.trim(); salvar(); };
      $("#zerar").onclick = () => k.modal(`<h2>Limpar as respostas?</h2><p class="mut">Os testes, o panic full e a causa encontrada são apagados.</p><div class="acoes"><button class="btn perigo" id="sim">Limpar</button><button class="btn" data-fechar>Cancelar</button></div>`, m => {
        m.querySelector("#sim").onclick = () => { d.resp = {}; d.lembrar = []; d.conclusao = ""; delete d.panic; salvar(); k.fecharModal(); desenharPanic(); desenharRoteiro(); };
      });
      atualizar();
    }
    // muda só o que depende das respostas: os campos não são refeitos, para não perder o toque nem o teclado
    function atualizar() {
      const pr = problema(tipo, d.prob); if (!pr) return;
      const r = conta(tipo, d), prox = r.proximo && f.testes[r.proximo];
      $app.querySelectorAll("[data-teste]").forEach(el => {
        const tid = el.dataset.teste, t = f.testes[tid], v = d.resp[tid];
        el.hidden = !!t.se && !t.se(d.resp);
        el.classList.toggle("proximo", tid === r.proximo);
        el.querySelectorAll("[data-op]").forEach(b => b.classList.toggle("sel", Array.isArray(v) ? v.includes(b.dataset.op) : v === b.dataset.op));
        if (t.faixas) { const [l] = leitura(t, v); el.querySelector(".leit").textContent = l ? `${lerMedida(v, t.un).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} ${t.un}: ${l.t}.` : v ? "Digite só o número." : ""; }
      });
      const boas = r.causas.filter(c => c.pontos >= 0), fracas = r.causas.filter(c => c.pontos < 0);
      const linha = (c, i) => `<div class="teste"><div class="entre"><b>${i + 1}. ${esc(c.nome)}</b><span class="tag ${c.cls}">${c.nivel}</span></div>
        ${c.favor.length ? `<div class="peq">✔ ${c.favor.map(esc).join("<br>✔ ")}</div>` : ""}${c.contra.length ? `<div class="peq mut">✖ ${c.contra.map(esc).join("<br>✖ ")}</div>` : ""}
        <div class="peq mut" style="margin-top:4px">Para confirmar: ${esc(c.confirmar)}</div><button type="button" class="btn peq" data-foi="${esc(c.nome)}" style="margin-top:8px">Era isso</button></div>`;
      const semPista = !r.feitos && !d.panic;
      $("#causas").innerHTML = `<h3>Causas prováveis</h3>
        ${semPista ? `<p class="peq mut">Ainda sem respostas: a ordem abaixo é só do mais comum para o menos comum.</p>` : ""}
        ${boas.slice(0, 5).map(linha).join("")}
        ${boas.length > 5 ? k.dobra("guia-mais", "Outras possíveis", `${boas.length - 5}`, boas.slice(5).map((c, i) => linha(c, i + 5)).join("")) : ""}
        ${fracas.length ? k.dobra("guia-fracas", "Pouco prováveis", `${fracas.length}`, fracas.map((c, i) => linha(c, i + boas.length)).join("")) : ""}
        <p class="peq mut" style="margin-bottom:0">É uma indicação para guiar os testes, não um diagnóstico garantido. Os valores de consumo variam por modelo: na dúvida, compare com uma placa boa ou com o esquema.</p>`;
      const b = $("#barra"); b.hidden = false;
      b.innerHTML = `<button type="button" data-vai="#causas"><small>${semPista ? "Mais comum" : "Causa: " + r.causas[0].nivel.toLowerCase()}</small>${esc(r.causas[0].nome)}</button>${prox ? `<button type="button" class="azul" data-vai="[data-teste='${r.proximo}']"><small>Próximo teste</small>${esc(prox.nome)}</button>` : ""}`;
    }

    // a tela é refeita dentro do $app; por isso os toques ficam presos ao que foi criado agora
    const raiz = $("#roteiro");
    $app.querySelectorAll("[data-prob]").forEach(b => b.onclick = () => { d.prob = b.dataset.prob; salvar(); desenharRoteiro(); });
    raiz.addEventListener("click", e => {
      const op = e.target.closest("[data-op]"), foi = e.target.closest("[data-foi]");
      if (op) {
        const tid = op.closest("[data-teste]").dataset.teste, id = op.dataset.op, v = d.resp[tid];
        let novo;
        if (f.testes[tid].multi) { const l = Array.isArray(v) ? v : []; novo = l.includes(id) ? l.filter(x => x !== id) : [...l, id]; if (!novo.length) novo = undefined; }
        else novo = v === id ? undefined : id; // tocar de novo desmarca
        if (novo === undefined) delete d.resp[tid]; else d.resp[tid] = novo;
        salvar(); atualizar();
      } else if (foi) { d.conclusao = foi.dataset.foi; $("#concl").value = d.conclusao; salvar(); k.toast("Causa encontrada anotada"); }
    });
    raiz.addEventListener("input", e => { const t = e.target.dataset.med; if (!t) return; const v = e.target.value.trim(); if (v) d.resp[t] = v; else delete d.resp[t]; atualizar(); });
    raiz.addEventListener("change", e => {
      if (e.target.dataset.med) return salvar();
      const l = e.target.dataset.lem; if (!l) return;
      d.lembrar = e.target.checked ? [...d.lembrar, l] : d.lembrar.filter(x => x !== l); salvar();
    });
    $("#barra").addEventListener("click", e => { const b = e.target.closest("[data-vai]"); if (b) $(b.dataset.vai)?.scrollIntoView({ behavior: "smooth", block: "start" }); });
    $("#gtipo")?.addEventListener("change", e => { avulso = { tipo: e.target.value, diag: {} }; telaAvulsa(); });
    desenharPanic(); desenharRoteiro();
  }
  return { cartao, telaDaOS, telaAvulsa };
}
