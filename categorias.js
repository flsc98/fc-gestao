/* FC TECH Gestão — categorias do estoque. Quem não tem categoria escolhida é classificado pelo nome. */
export const CATS_ESTOQUE = ["PCs montados", "Processadores", "Placas-mãe", "Memória RAM", "Placas de vídeo", "SSD e HD", "Fontes", "Gabinetes", "Coolers e fans", "Monitores", "Teclado, mouse e mousepad", "Cabos e adaptadores", "Kits de placa e processador", "Celulares", "Notebooks", "Tablets", "Peças de celular e notebook", "Ferramentas", "Outros"];
const sem = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// a ordem importa: "cooler processador" é cooler, "teclado para notebook" é peça, e assim por diante
const REGRAS = [
  ["PCs montados", /^(pc|computador|setup)\b/],
  ["Peças de celular e notebook", /\b(tela|frontal|display|touch|tampa|conector|camera|subplaca|auricular|flex|carcaca|alto.?falante)\b|\bbateria\b(?!.*\b(cr ?\d{4}|parafus))|(teclado|memoria|ram|fonte|carregador|canaleta).*\b(notebook|laptop)\b/],
  ["Ferramentas", /\b(parafusadeira|furadeira|ferramenta|alicate|chave|solda|estacao|espatula|multimetro|pasta termica)\b/],
  ["Kits de placa e processador", /^kit\b.*\b(xeon|ryzen|i[3579]|x99|x79|placa.?mae|a520|b450)\b/],
  ["Teclado, mouse e mousepad", /\b(teclado|mouse|mouse ?pad|headset|fone|webcam)\b/],
  ["Tablets", /\b(tablet|ipad|galaxy tab|tab [as]\d*)\b/],
  ["Notebooks", /\b(notebook|laptop|macbook|vivobook|ideapad|aspire|inspiron|chromebook|lenovo)\b/],
  ["Cabos e adaptadores", /\b(cabo|adaptador|hub|extensao|filtro de linha|controladora|wifi|wi-fi|carregador)\b/],
  ["Gabinetes", /\bgabinete\b/],
  ["Coolers e fans", /\b(cooler|water ?cooler|air ?cooler|fan|fans|ventoinha|ventoinhas)\b(?!.*\bbox\b)/],
  ["Fontes", /\bfonte\b/],
  ["Monitores", /\bmonitor\b/],
  ["SSD e HD", /\b(ssd|hd|hdd|nvme|m\.2|pendrive|cartao de memoria)\b/],
  ["Placas-mãe", /\bplaca.?mae\b|\bmotherboard\b/],
  ["Placas de vídeo", /\bplaca de video\b|\b(gtx|rtx|rx|gt|r[579]) ?\d{3,4}|\bgeforce\b|\bradeon\b/],
  ["Memória RAM", /\bram\b|\bmemoria\b|\bddr[2345]\b/],
  ["Processadores", /\bprocessador\b|\bryzen\b|\bxeon\b|\bi[3579][- ]?\d{3,5}|\bpentium\b|\bceleron\b|\bathlon\b/],
  ["Celulares", /\b(celular|iphone|smartphone|galaxy|redmi|poco|moto(rola)?|xiaomi|realme|samsung [asjm]\d{1,2})\b|^[asjm]\d{2}[a-z+]*\b/]
];
export const adivinhar = nome => { const n = sem(nome); return (REGRAS.find(([, r]) => r.test(n)) || ["Outros"])[0]; };
export const categoriaDe = p => p.categoria || (p.montagem ? "PCs montados" : adivinhar(p.nome));

/* Categorias de compra. As compras antigas guardam só o texto da planilha (grupo), que é encaixado aqui. */
export const TRABALHO = "Ferramentas de trabalho"; // ferramentas de uso próprio: nunca entram no estoque
export const CATS_COMPRA = ["Estoque", "Ferramenta", TRABALHO, "Reparo", "Marketing", "Outros"];
export function categoriaCompra(c) {
  if (c.categoria) return c.categoria;
  const g = sem(c.grupo).trim();
  if (/estoque/.test(g)) return "Estoque";
  if (/ferrament/.test(g)) return "Ferramenta";
  if (/reparo|conserto/.test(g)) return "Reparo";
  if (/publicidade|marketing|anuncio/.test(g)) return "Marketing";
  return !g || /^outros?$/.test(g) ? "Outros" : "Estoque"; // nome de aparelho (A32, iPhone 13…): comprado para revender
}
// o aparelho ou conserto da compra, quando o texto não é só o nome de uma categoria
export const referenciaCompra = c => /^(estoque|ferramentas?|reparo|publicidade|marketing|outros?)\b/.test(sem(c.grupo).trim()) ? "" : String(c.grupo || "").trim();
