/**
 * Parser universal de comprovantes brasileiros (PIX, TED, cartão, boleto).
 * Base: campos padronizados do PIX (BCB) + labels comuns dos apps
 * (Nubank, Inter, BB, Caixa, Itaú, Bradesco, Santander, C6, PicPay,
 * Mercado Pago, PagBank, Neon, Original, Next, Will, etc.).
 */

function limparOcr(texto) {
  return String(texto || "")
    .replace(/\u00a0/g, " ")
    .replace(/\bR[S5]\s?(?=\d)/g, "R$ ")
    .replace(/[|]/g, "I")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function paraNumero(raw) {
  if (raw == null) return 0;
  let s = String(raw).trim();
  if (!s) return 0;
  s = s.replace(/[^\d.,]/g, "");
  if (s.includes(",") && s.includes(".")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

function campo(texto, nomes) {
  const lines = String(texto).split(/\n+/);
  for (const nome of nomes) {
    const reLinha = new RegExp(
      "^\\s*" + nome + "\\s*[:\\-–]?\\s*(.+)$",
      "i"
    );
    for (const line of lines) {
      const m = line.match(reLinha);
      if (m && m[1] && m[1].trim().length > 1) return m[1].trim();
    }
    const reInline = new RegExp(
      nome + "\\s*[:\\-–]\\s*([^\\n]+)",
      "i"
    );
    const m2 = String(texto).match(reInline);
    if (m2 && m2[1] && m2[1].trim().length > 1) return m2[1].trim();
  }
  return null;
}

/** Rótulo sozinho numa linha e o valor na linha de baixo (comum em print de app com tema escuro). */
function campoProximaLinha(texto, nomes) {
  const lines = String(texto).split(/\n+/).map((l) => l.trim());
  for (const nome of nomes) {
    const re = new RegExp("^" + nome + "\\s*[:\\-–]?$", "i");
    for (let i = 0; i < lines.length - 1; i++) {
      if (re.test(lines[i]) && lines[i + 1]) return lines[i + 1];
    }
  }
  return null;
}

/**
 * Tira o que NÃO ajuda a decidir entre cartão, Pix e débito: nome do banco/cooperativa, agência, CPF/CNPJ,
 * ID da transação e "crédito em conta". Assim "Cooperativa de Crédito" não vira compra no cartão.
 */
function semRuido(low) {
  const SKIP = /^(?:institui[cç][aã]o|banco|cooperativa|ag[eê]ncia|ag\b|conta\b|tipo de conta|cnpj|cpf|id\b|protocolo|autentica[cç][aã]o|chave|end ?to ?end|c[oó]digo)/;
  const out = [];
  let pular = false;
  for (const l of String(low).split("\n")) {
    const f = l.trim();
    if (pular) {
      pular = false;
      continue;
    }
    if (SKIP.test(f)) {
      pular = !f.includes(":") && f.split(/\s+/).length <= 3; // rótulo sozinho: o valor está na linha de baixo
      continue;
    }
    out.push(f);
  }
  return out
    .join("\n")
    .replace(/cooperativas?\s+(?:de\s+)?cr[eé]dito[^\n]*|sociedade\s+de\s+cr[eé]dito[^\n]*|cr[eé]dito,?\s+financiamento[^\n]*/g, " ")
    .replace(/cr[eé]dito\s+(?:em\s+conta|de\s+sal[aá]rio|de\s+proventos|de\s+benef[ií]cio)/g, " ");
}

/** Data da operação: prefere "Data do pagamento/da compra/da transferência" e ignora vencimento. */
function extrairData(texto) {
  const linhas = String(texto).split("\n");
  const rotulo = /data\s*(?:do|da|de)?\s*(?:pagamento|compra|transfer[eê]ncia|transa[cç][aã]o|pix|opera[cç][aã]o|efetiva[cç][aã]o)|pago em|efetivad[oa] em|realizad[oa] em|agendad[oa] para|data\s*(?:e\s*hora)?\s*[:\-]/i;
  for (let i = 0; i < linhas.length; i++) {
    if (!rotulo.test(linhas[i]) || /vencimento|venc\./i.test(linhas[i])) continue;
    const d = dataDeTexto(linhas[i] + "\n" + (linhas[i + 1] || ""));
    if (d) return d;
  }
  return dataDeTexto(linhas.filter((l) => !/vencimento|venc\.|validade|fecha em|melhor dia/i.test(l)).join("\n"));
}

function dataDeTexto(texto) {
  const t = String(texto);
  // ISO: 2026-10-12 14:32:08
  const iso = t.match(/(?<!\d)(20\d{2})-(\d{2})-(\d{2})(?!\d)/);
  if (iso) {
    const mes = parseInt(iso[2], 10) - 1;
    const dia = parseInt(iso[3], 10);
    if (dia >= 1 && dia <= 31 && mes >= 0 && mes <= 11) return { dia, mes, ano: parseInt(iso[1], 10) };
  }
  let m = t.match(
    /(?<!\d)(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (m) {
    let dia = parseInt(m[1], 10);
    let mes = parseInt(m[2], 10) - 1;
    let ano = parseInt(m[3], 10);
    if (ano < 100) ano += 2000;
    if (dia >= 1 && dia <= 31 && mes >= 0 && mes <= 11) {
      return { dia, mes, ano };
    }
  }
  const meses = { jan: 0, fev: 1, mar: 2, abr: 3, mai: 4, jun: 5, jul: 6, ago: 7, set: 8, out: 9, nov: 10, dez: 11 };
  const hoje = new Date();
  const comAno = (dia, mes, anoTxt) => {
    if (anoTxt) return { dia, mes, ano: parseInt(anoTxt, 10) };
    let ano = hoje.getFullYear();
    if (new Date(ano, mes, dia) > new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 2)) ano -= 1;
    return { dia, mes, ano };
  };
  // "12 OUT 2026", "12 out. 2026", "12 de outubro de 2026", "12 out às 14:32"
  const reMes = /(?<![\d.,])(\d{1,2})\s*(?:de\s+)?(janeiro|jan|fevereiro|fev|março|marco|mar|abril|abr|maio|mai|junho|jun|julho|jul|agosto|ago|setembro|set|outubro|out|novembro|nov|dezembro|dez)\b\.?(?:\s*(?:de\s+)?(\d{4}))?/gi;
  for (const mm of t.matchAll(reMes)) {
    const dia = parseInt(mm[1], 10);
    if (dia >= 1 && dia <= 31) return comAno(dia, meses[mm[2].toLowerCase().slice(0, 3).replace("ç", "c")], mm[3]);
  }
  // "12/10 às 14:32" (sem ano, com hora)
  m = t.match(/(?<![\d\/])(\d{1,2})\/(\d{1,2})(?!\s*[\/\-.]\s*\d)(?=\s*(?:às|as|-|,)?\s*\d{1,2}:\d{2})/i);
  if (m) {
    const dia = parseInt(m[1], 10);
    const mes = parseInt(m[2], 10) - 1;
    if (dia >= 1 && dia <= 31 && mes >= 0 && mes <= 11) return comAno(dia, mes);
  }
  // "hoje" / "ontem"
  if (/\bontem\b/i.test(t)) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
    return { dia: d.getDate(), mes: d.getMonth(), ano: d.getFullYear() };
  }
  if (/\bhoje\b/i.test(t)) return { dia: hoje.getDate(), mes: hoje.getMonth(), ano: hoje.getFullYear() };
  return null;
}

function extrairParcelas(texto) {
  const raw = String(texto || "");
  const low = raw.toLowerCase();

  // 0) Por extenso: "3 parcelas de R$ 100", "em 3 vezes sem juros"
  let m = low.match(/(?<![\d.,])(\d{1,2})\s*(?:vezes|parcelas?)\b/);
  if (m) {
    const total = parseInt(m[1], 10);
    if (total >= 2 && total <= 48) return { atual: 1, total, fonte: "extenso" };
  }

  // 1) Explícito: "em 10x" / "parcelado em 10 x"
  m = low.match(/(?:em|parcelad[oa]s?\s+em)\s*(\d{1,2})\s*x\b/);
  if (m) {
    const total = parseInt(m[1], 10);
    if (total >= 2 && total <= 48) return { atual: 1, total, fonte: "em_nx" };
  }

  // 2) "Parcelas: 10" / "Parcela 10"
  m = low.match(/\bparcelas?\s*[:\-]?\s*(\d{1,2})\b/);
  if (m) {
    const total = parseInt(m[1], 10);
    if (total >= 2 && total <= 48) return { atual: 1, total, fonte: "label" };
  }

  // 3) "10x" / "10 x de R$" — mas não "10x" solto em contexto de horário
  m = low.match(/\b(\d{1,2})\s*x\b(?:\s*(?:de\s*)?r\$|\s*$|\s*[,;.)])/);
  if (!m) m = low.match(/\b(\d{1,2})\s*x\b/);
  if (m) {
    const total = parseInt(m[1], 10);
    // Evitar falso positivo raro: "x" de multiplicação isolada
    if (total >= 2 && total <= 48) return { atual: 1, total, fonte: "nx" };
  }

  // 4) Fração "02/06" ou "2/6" — NUNCA data "10/11/2026"
  //    Só aceita se:
  //    - não houver ano colado ( /yyyy ou -yyyy )
  //    - atual <= total, total 2–48
  //    - preferir se houver palavra parc* perto
  const reFrac = /\b(\d{1,2})\s*\/\s*(\d{1,2})\b/g;
  let best = null;
  let fm;
  while ((fm = reFrac.exec(low)) !== null) {
    const atual = parseInt(fm[1], 10);
    const total = parseInt(fm[2], 10);
    const after = low.slice(fm.index + fm[0].length, fm.index + fm[0].length + 6);
    // "05/11 às 14:32" é data com hora, não parcela
    if (/^\s*(?:às|as|-|,)?\s*\d{1,2}:\d{2}/.test(low.slice(fm.index + fm[0].length, fm.index + fm[0].length + 14))) continue;
    // Data: 10/11/2026 ou 10/11/26
    if (/^\s*[\/\-.]\s*\d{2,4}\b/.test(after)) continue;
    // Data com ano já no match adjacente tratado acima
    if (!(total >= 2 && total <= 48 && atual >= 1 && atual <= total)) continue;

    const window = low.slice(Math.max(0, fm.index - 24), fm.index + fm[0].length + 12);
    // numa nota de Pix, "crédito" costuma ser nome de banco/cooperativa: só "parc" ou "x" contam
    const nearParc = /\bpix\b/.test(low) ? /parc|\bx\b/.test(window) : /parc|cart[aã]o|cr[eé]dito|\bx\b/.test(window);
    const nearData = /\bdata\b|\bhora\b|emissão|emissao/.test(window);
    if (nearData && !nearParc) continue;

    const cand = { atual, total, fonte: "fracao", nearParc };
    if (!best || (cand.nearParc && !best.nearParc) || (cand.nearParc === best.nearParc && cand.total >= best.total)) {
      best = cand;
    }
  }
  if (best) return { atual: best.atual, total: best.total, fonte: best.fonte };

  return null;
}

function extrairDescricao(texto, estabelecimento) {
  if (estabelecimento && estabelecimento.length > 2) return estabelecimento.slice(0, 80);
  const lines = String(texto)
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2 && l.length < 60);
  const skip =
    /^(valor|data|hora|pix|comprovante|banco|ag[eê]ncia|conta|cpf|cnpj|id\b|e2e|autentica|total|pago|status)/i;
  for (const l of lines) {
    if (skip.test(l)) continue;
    if (/^r\$\s*\d/i.test(l)) continue;
    if (/^\d{1,2}[\/\-.]\d{1,2}/.test(l)) continue;
    return l.slice(0, 80);
  }
  return "Lançamento";
}

function categorizar(desc, low) {
  const t = (low + " " + desc).toLowerCase();
  if (/uber|99\b|transporte|gasolina|posto|shell|ipiranga|combust/i.test(t)) return "Transporte";
  if (/ifood|rappi|lanche|restaurante|supermercado|mercado|aliment|padaria|acai|açaí/i.test(t) && !/mercado\s*liv/i.test(t))
    return "Alimentação";
  if (/farm|rem[eé]dio|sa[uú]de|drogaria|hospital|dentista|m[eé]dic/i.test(t)) return "Saúde";
  if (/cinema|netflix|spotify|lazer|academia|steam|playstation|xbox/i.test(t)) return "Lazer";
  if (/shein|shopee|amazon|magazine|magalu|mercado\s*liv|mercadoliv|renner|zara|americanas|compra/i.test(t))
    return "Compras";
  if (/casa|aluguel|luz|energia|água|agua|internet|vivo|claro|tim|oi\b|condom/i.test(t)) return "Casa";
  if (/escola|faculdade|curso|udemy|estudo|livro/i.test(t)) return "Estudos";
  return "Outros";
}

/** Bancos e carteiras mais usados no Brasil (rótulos que aparecem no OCR). */
function detectarBanco(low, cartaoTxt) {
  const c = ((cartaoTxt || "") + " " + low).toLowerCase();
  const regras = [
    [/nubank|nu\s*pagamentos|\bnu\b.*roxo|roxinho/i, "NU"],
    [/banco do brasil|\bbb\b|fac[ií]l\s*bb|bb\s*digital/i, "BB"],
    [/\binter\b|banco inter/i, "Inter"],
    [/\bc6\b|c6\s*bank/i, "C6"],
    [/ita[uú]|itau\s*unibanco/i, "Itau"],
    [/bradesco/i, "Bradesco"],
    [/santander/i, "Santander"],
    [/caixa\s*econ[oô]mica|\bcef\b|caixa\s*tem/i, "Caixa"],
    [/mercado\s*pago|mercadopago/i, "MercadoPago"],
    [/picpay|pic\s*pay/i, "PicPay"],
    [/pag(bank|seguro)|pagseguro/i, "PagBank"],
    [/\bneon\b/i, "Neon"],
    [/original/i, "Original"],
    [/\bnext\b/i, "Next"],
    [/will\s*bank|\bwill\b/i, "Will"],
    [/btg|\bbank\b.*btg/i, "BTG"],
    [/safra/i, "Safra"],
    [/sicoob/i, "Sicoob"],
    [/sicredi/i, "Sicredi"],
    [/stone/i, "Stone"],
    [/asaas/i, "Asaas"],
  ];
  for (const [re, nome] of regras) {
    if (re.test(c)) return nome;
  }
  return null;
}

/**
 * Ordem importa: crédito/parcelas > débito > PIX > dinheiro.
 * Evita classificar compra no crédito como PIX por causa de texto residual.
 */
function detectarForma(low, funcaoTxt) {
  const t = ((funcaoTxt || "") + " " + semRuido(low)).toLowerCase();
  const contextoCartao = /cart[aã]o|no cr[eé]dito|cr[eé]dito\s+(?:[aà]\s+vista|parcelado)|\bfinal\s*\d{4}|parcelad|fatura/.test(t);
  // Pix escrito no comprovante só vira cartão se o texto falar de cartão de verdade
  if (/\bpix\b|transfer[eê]ncia\s*instant|pagamento\s*instant/.test(t) && !contextoCartao) return "pix";
  if (
    /cr[eé]dito|compra no cr[eé]dito|fun[cç][aã]o\s*cr[eé]dito|cart[aã]o de cr[eé]dito|modalidade\s*cr[eé]dito/.test(t) ||
    /\b\d{1,2}\s*x\b|parcelad|parcela\s*\d+\s*\/\s*\d+/.test(t)
  ) {
    return "credito";
  }
  if (/d[eé]bito|compra no d[eé]bito|fun[cç][aã]o\s*d[eé]bito|cart[aã]o de d[eé]bito/.test(t)) {
    return "debito";
  }
  if (/\bpix\b|transfer[eê]ncia\s*instant|pagamento\s*instant/.test(t)) return "pix";
  if (/\bted\b|\bdoc\b|transfer[eê]ncia\s*(banc[aá]ria|entre\s*contas)/.test(t)) return "ted";
  if (/boleto|linha\s*digit[aá]vel|c[oó]digo\s*de\s*barras/.test(t)) return "boleto";
  if (/dinheiro|esp[eé]cie/.test(t)) return "dinheiro";
  return null;
}

/** PIX/TED: recebido = entrada; enviado/pago = gasto */
function detectarDirecao(low) {
  const t = String(low || "").toLowerCase();
  if (
    /pix\s*recebid|recebido\s*via\s*pix|voc[eê]\s*recebeu|entrada\s*via\s*pix|recebimento|valor\s*recebido|transfer[eê]ncia\s*recebid|cr[eé]dito\s*em\s*conta|depositado\s*na\s*sua\s*conta|(?:ted|doc|pix|dep[oó]sito)\s*recebid|dep[oó]sito\s*(?:identificado|em\s*conta)|cr[eé]dito\s*de\s*sal[aá]rio|sal[aá]rio\s*(?:recebido|creditado)|\b(?:estorno|reembolso|devolu[cç][aã]o)\b/.test(
      t
    )
  ) {
    return "entrada";
  }
  if (
    /pix\s*enviad|enviado\s*via\s*pix|voc[eê]\s*enviou|pagamento\s*via\s*pix|pagou\s*com\s*pix|valor\s*enviado|transfer[eê]ncia\s*enviad|comprovante\s*de\s*pagamento|pagamento\s*realizado|pix\s*realizado/.test(
      t
    )
  ) {
    return "gasto";
  }
  // Labels clássicos: "Para" = destino (saída); "De" sozinho é ambíguo
  if (/\bpara\b/.test(t) && (/\bpix\b/.test(t) || /transfer/.test(t)) && !/recebid/.test(t)) {
    return "gasto";
  }
  return null;
}

function extrairValoresMonetarios(texto) {
  const encontrados = [];
  const re =
    /r\$\s*(\d{1,3}(?:[. ]\d{3})*,\d{2})|r\$\s*(\d+[.,]\d{2})|(?<![\d.,])(\d{1,3}(?:\.\d{3})*,\d{2})|(\d+,\d{2})/gi;
  let m;
  while ((m = re.exec(texto)) !== null) {
    const v = paraNumero(m[1] || m[2] || m[3] || m[4]);
    if (v > 0) encontrados.push({ valor: v, index: m.index });
  }
  return encontrados;
}

function valorPreferencial(limpo, valores) {
  // Labels de valor total da operação (universal nos apps BR)
  const labels = [
    "Valor",
    "Valor da transferência",
    "Valor do pagamento",
    "Valor da compra",
    "Valor total",
    "Total",
    "Você pagou",
    "Você enviou",
    "Você recebeu",
    "Quantia",
  ];
  for (const lb of labels) {
    const raw = campo(limpo, [lb]) || campoProximaLinha(limpo, [lb]);
    if (raw) {
      const v = paraNumero(raw);
      if (v > 0) return v;
    }
  }
  if (!valores.length) return 0;
  // sem rótulo de valor: ignora linhas de saldo, limite, tarifa e juros antes de escolher o maior
  const util = extrairValoresMonetarios(
    limpo
      .split("\n")
      .filter((l) => !/\b(saldo|limite|tarifa|juros|iof|desconto|cashback|dispon[ií]vel)\b/i.test(l))
      .join("\n")
  );
  const lista = util.length ? util : valores;
  return [...lista].sort((a, b) => b.valor - a.valor)[0].valor;
}

function montarDescricao(limpo, forma, tipo, estabelecimento) {
  const para = campo(limpo, [
    "Para",
    "Destino",
    "Destinatário",
    "Destinatario",
    "Recebedor",
    "Nome do recebedor",
    "Favorecido",
  ]);
  const de = campo(limpo, [
    "De",
    "Origem",
    "Remetente",
    "Pagador",
    "Nome do pagador",
    "Quem enviou",
  ]);
  const estab =
    estabelecimento ||
    campo(limpo, ["Estabelecimento", "Loja", "Comércio", "Comercio", "Local"]);

  if (forma === "pix" || forma === "ted") {
    if (tipo === "entrada" && de) return ("PIX de " + de).slice(0, 80);
    if (tipo === "gasto" && para) return ("PIX para " + para).slice(0, 80);
    if (tipo === "entrada") return "PIX recebido";
    if (tipo === "gasto") return "PIX enviado";
  }
  if (forma === "credito" || forma === "debito") {
    if (estab) return estab.slice(0, 80);
  }
  if (forma === "boleto") {
    const ben = campo(limpo, ["Beneficiário", "Beneficiario", "Cedente"]);
    if (ben) return ("Boleto " + ben).slice(0, 80);
    return "Pagamento de boleto";
  }
  return extrairDescricao(limpo, estab);
}

function parseTextoLivre(limpo, low) {
  const valores = extrairValoresMonetarios(limpo);
  if (!valores.length) return [];
  const v = valorPreferencial(limpo, valores) || valores[0].valor;
  const parcInfo = extrairParcelas(limpo);
  const parcelas = parcInfo && parcInfo.total > 1 ? parcInfo.total : 1;
  const data = extrairData(limpo);
  const forma = detectarForma(low, null);
  const banco = detectarBanco(low, null);
  const isCartao =
    forma === "credito" ||
    !!(parcInfo && parcelas > 1) ||
    /cart[aã]o|cr[eé]dito|\d+\s*x/i.test(low);
  const dir = detectarDirecao(low);
  let tipo = "gasto";
  if (isCartao) tipo = "compraCartao";
  else if (dir === "entrada") tipo = "entrada";
  else if (forma === "pix" || forma === "ted" || forma === "boleto" || forma === "debito")
    tipo = "gasto";

  const descricao = montarDescricao(limpo, forma || (isCartao ? "credito" : "pix"), tipo, null);
  return [
    {
      tipo,
      forma: forma || (isCartao ? "credito" : /\bpix\b/i.test(low) ? "pix" : "debito"),
      descricao,
      valor: parcelas > 1 ? v : v,
      valorTotal: parcelas > 1 ? v * (parcInfo && parcInfo.fonte === "fracao" ? 1 : 1) : v,
      categoria: tipo === "entrada" ? "Outros" : categorizar(descricao, low),
      tipoGasto: "Variavel",
      recorrente: false,
      dia: data ? data.dia : null,
      parcelas: isCartao ? parcelas : 1,
      banco,
      cartaoFinal: null,
      ano: data ? data.ano : null,
      mes: data ? data.mes : null,
    },
  ];
}

export function parseLocal(texto) {
  const limpo = limparOcr(texto);
  const low = limpo.toLowerCase();
  if (limpo.length < 8) return [];

  const estabelecimento = campo(limpo, [
    "Estabelecimento",
    "Loja",
    "Comércio",
    "Comercio",
    "Local da compra",
    "Nome fantasia",
  ]);
  const cartaoTxt = campo(limpo, ["Cartão", "Cartao", "Final", "Cartão final"]);
  const funcaoTxt = campo(limpo, ["Função", "Funcao", "Tipo", "Modalidade", "Forma de pagamento"]);
  const rotulosValor = [
    "Valor",
    "Valor da transferência",
    "Valor do pagamento",
    "Valor da compra",
    "Valor total",
    "Total",
    "Você pagou",
    "Você enviou",
    "Você recebeu",
  ];
  const valorCampoRaw = campo(limpo, rotulosValor) || campoProximaLinha(limpo, rotulosValor);
  const valorCampo = valorCampoRaw ? paraNumero(valorCampoRaw) : 0;
  const valores = extrairValoresMonetarios(limpo);
  const parcInfo = extrairParcelas(limpo);
  const data = extrairData(limpo);

  let parcelas = 1;
  let valorParcela = 0;
  let valorTotal = 0;

  if (parcInfo && parcInfo.total > 1) {
    parcelas = parcInfo.total;
  }

  const porParcela = limpo.match(/(?<![\d.,])(\d{1,2})\s*(?:x|parcelas?|vezes)\s*(?:de\s*)?(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/i);
  if (porParcela && parcelas > 1 && parseInt(porParcela[1], 10) === parcelas) {
    // o valor ao lado de "Nx" é a PARCELA; o total é o maior valor próximo de N × parcela
    const p = paraNumero(porParcela[2]);
    const alvo = p * parcelas;
    const maiores = valores.map((v) => v.valor).filter((v) => v > p * 1.5);
    valorTotal = maiores.length ? maiores.sort((a, b) => Math.abs(a - alvo) - Math.abs(b - alvo))[0] : alvo;
    valorParcela = valorTotal / parcelas;
  } else if (valorCampo && parcelas > 1) {
    // Fracao 3/10 no texto: valor do comprovante costuma ser a parcela
    if (parcInfo && parcInfo.fonte === "fracao") {
      valorParcela = valorCampo;
      valorTotal = valorParcela * parcelas;
    } else {
      valorTotal = valorCampo;
      valorParcela = valorTotal / parcelas;
    }
  } else if (valorCampo) {
    valorParcela = valorCampo;
    valorTotal = valorCampo;
  } else if (valores.length) {
    const prefer = valorPreferencial(limpo, valores);
    if (parcelas > 1) {
      valorTotal = prefer;
      valorParcela = prefer / parcelas;
    } else {
      valorParcela = prefer;
      valorTotal = prefer;
    }
  }

  if (!valorParcela && !valorTotal) return parseTextoLivre(limpo, low);

  const forma = detectarForma(low, funcaoTxt);
  const banco = detectarBanco(low, cartaoTxt);
  // palavras inteiras: antes "elo" era achado dentro de "Marcelo" e "pelo", e "crédito" dentro do nome do banco
  const marcaCartao = /\bcart[aã]o\b|\b(?:visa|mastercard|master|elo|amex|hipercard)\b|\bcr[eé]dito\b/i.test(
    semRuido(low) + " " + (funcaoTxt || "")
  );
  // pagar a fatura do cartão pelo app é saída da conta, não compra no cartão
  const pagouFatura = /pagamento\s+(?:de|da)\s+fatura|fatura\s+paga|pagou\s+a\s+fatura/.test(low);
  const isCartao =
    !pagouFatura &&
    (forma === "credito" || !!(parcInfo && parcelas > 1) || (marcaCartao && forma !== "pix" && forma !== "debito"));

  const dir = detectarDirecao(low);

  let tipo;
  if (isCartao || forma === "credito") tipo = "compraCartao";
  else if ((forma === "pix" || forma === "ted") && dir === "entrada") tipo = "entrada";
  else if (dir === "entrada") tipo = "entrada";
  else tipo = "gasto";

  const formaFinal =
    forma ||
    (tipo === "compraCartao" ? "credito" : tipo === "entrada" ? "pix" : /\bpix\b/i.test(low) ? "pix" : "debito");

  const descricao = montarDescricao(limpo, formaFinal, tipo, estabelecimento);
  const finalMatch = (cartaoTxt || limpo).match(/final\s*(\d{4})/i);

  return [
    {
      tipo,
      forma: formaFinal,
      descricao,
      valor: valorParcela || valorTotal,
      valorTotal: valorTotal || valorParcela,
      categoria: tipo === "entrada" ? "Outros" : categorizar(descricao, low),
      tipoGasto: "Variavel",
      recorrente: false,
      dia: data ? data.dia : null,
      parcelas: tipo === "compraCartao" ? Math.max(1, parcelas) : 1,
      banco,
      cartaoFinal: finalMatch ? finalMatch[1] : null,
      ano: data ? data.ano : null,
      mes: data ? data.mes : null,
    },
  ];
}

export async function parseQuickAdd(texto) {
  const local = parseLocal(texto);
  if (local.length) return local;
  return parseLocal(limparOcr(texto));
}

export async function ocrImagem(fileOrBlob, onProgress) {
  const Tesseract = (await import("tesseract.js")).default;
  let result;
  try {
    result = await Tesseract.recognize(fileOrBlob, "por", {
      logger: (m) => {
        if (m.status === "recognizing text" && m.progress != null && onProgress) {
          onProgress(Math.round(m.progress * 100));
        }
      },
    });
  } catch (e1) {
    try {
      result = await Tesseract.recognize(fileOrBlob, "por", {
        logger: (m) => {
          if (m.status === "recognizing text" && m.progress != null && onProgress) {
            onProgress(Math.round(m.progress * 100));
          }
        },
      });
    } catch (e2) {
      throw new Error("Falha no OCR. Verifique a internet e tente de novo.");
    }
  }
  const text = limparOcr(result?.data?.text || "");
  if (!text || text.length < 3) {
    throw new Error("Nao li texto na imagem. Use um print mais nitido da area do comprovante.");
  }
  return text;
}
