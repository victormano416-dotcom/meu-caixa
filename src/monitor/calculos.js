/**
 * Cálculos puros do Meu Caixa (sem React).
 * Mês sempre 0–11. Comportamento atual preservado (etapa 0).
 */

export const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
export const MESES_LONGOS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
export const CATEGORIAS = [
  "Casa", "Alimentação", "Transporte", "Estudos", "Lazer", "Compras", "Saúde", "Outros",
];

/** @param {Date} [refDate] */
export function hoje(refDate = new Date()) {
  const d = refDate instanceof Date ? refDate : new Date();
  return { ano: d.getFullYear(), mes: d.getMonth() };
}

export function somaMes({ ano, mes }, n) {
  const total = ano * 12 + mes + n;
  return { ano: Math.floor(total / 12), mes: ((total % 12) + 12) % 12 };
}

export function indice({ ano, mes }) {
  return ano * 12 + mes;
}

export function rotulo({ ano, mes }) {
  return `${MESES[mes]}/${String(ano).slice(2)}`;
}

export function rotuloLongo({ ano, mes }) {
  return `${MESES_LONGOS[mes]} de ${ano}`;
}

/** Início da recorrência: inicioAno/inicioMes, senão ano/mes do lançamento. */
export function inicioRecorrencia(item) {
  if (item?.inicioAno != null && item?.inicioMes != null) {
    return { ano: Number(item.inicioAno), mes: Number(item.inicioMes) };
  }
  if (item?.ano != null && item?.mes != null) {
    return { ano: Number(item.ano), mes: Number(item.mes) };
  }
  return null;
}

/** Fim opcional da recorrência. */
export function fimRecorrencia(item) {
  if (item?.fimAno != null && item?.fimMes != null) {
    return { ano: Number(item.fimAno), mes: Number(item.fimMes) };
  }
  return null;
}

/**
 * Avulso: só no mês lançado.
 * Recorrente: a partir do início (e até o fim, se houver).
 * Campos novos opcionais: inicioAno/inicioMes, fimAno/fimMes.
 */
export function contaNesteMes(item, alvo) {
  if (!item?.recorrente) {
    return item?.ano === alvo.ano && item?.mes === alvo.mes;
  }
  const ini = inicioRecorrencia(item);
  if (ini && indice(alvo) < indice(ini)) return false;
  const fim = fimRecorrencia(item);
  if (fim && indice(alvo) > indice(fim)) return false;
  return true;
}

export function valorNoMes(item, alvo) {
  return contaNesteMes(item, alvo) ? Number(item.valor) || 0 : 0;
}

export function periodoCompra(compra) {
  const inicio = { ano: compra.ano, mes: compra.mes };
  const fim = somaMes(inicio, compra.parcelas - 1);
  return { inicio, fim, valorParcela: compra.valorTotal / compra.parcelas };
}

export function parcelaNoMes(compra, alvo) {
  const { inicio } = periodoCompra(compra);
  const n = indice(alvo) - indice(inicio) + 1;
  return n >= 1 && n <= compra.parcelas ? n : null;
}

export function compraQuitada(compra, alvo) {
  const atual = indice(alvo) - indice({ ano: compra.ano, mes: compra.mes }) + 1;
  const pagas = Math.min(compra.parcelas, Math.max(0, atual));
  return pagas >= compra.parcelas;
}

export function gastoConcluido(gasto, alvo) {
  return !gasto.recorrente && indice({ ano: gasto.ano, mes: gasto.mes }) < indice(alvo);
}

export function faturaDoMes(compras, alvo, cartaoId = null) {
  return compras.reduce((s, c) => {
    if (cartaoId && c.cartaoId !== cartaoId) return s;
    return parcelaNoMes(c, alvo) ? s + c.valorTotal / c.parcelas : s;
  }, 0);
}

export function totaisPorCategoria(gastos, compras, alvo) {
  const mapa = {};
  CATEGORIAS.forEach((c) => {
    mapa[c] = 0;
  });
  gastos.forEach((g) => {
    mapa[g.categoria] = (mapa[g.categoria] || 0) + valorNoMes(g, alvo);
  });
  compras.forEach((c) => {
    const n = parcelaNoMes(c, alvo);
    if (n) mapa[c.categoria] = (mapa[c.categoria] || 0) + c.valorTotal / c.parcelas;
  });
  return mapa;
}

export function chaveMes(alvo) {
  return `${alvo.ano}-${String(alvo.mes + 1).padStart(2, "0")}`;
}

export function montarContasDoMes({ gastos, cartoes, compras, alvo }) {
  const contas = [];
  gastos.forEach((g) => {
    if (!contaNesteMes(g, alvo)) return;
    const dia = Number(g.dia) || 10;
    contas.push({
      key: `g:${g.id}`,
      tipo: "gasto",
      id: g.id,
      titulo: g.descricao || "Gasto",
      detalhe: g.recorrente ? `Todo dia ${dia}` : rotulo({ ano: g.ano, mes: g.mes }),
      valor: Number(g.valor) || 0,
      dia,
      categoria: g.categoria,
    });
  });
  cartoes.forEach((card) => {
    const fat = faturaDoMes(compras, alvo, card.id);
    if (fat <= 0) return;
    const dia = Number(card.vencimento) || 10;
    contas.push({
      key: `f:${card.id}`,
      tipo: "fatura",
      id: card.id,
      titulo: card.nome || "Cartão",
      detalhe: card.vencimento ? `Fatura · vence dia ${card.vencimento}` : "Fatura do mês",
      valor: fat,
      dia,
      categoria: "Cartão",
    });
  });
  contas.sort((a, b) => a.dia - b.dia || a.titulo.localeCompare(b.titulo));
  return contas;
}

/**
 * @param {object} conta
 * @param {{ano:number,mes:number}} alvo
 * @param {number} diaSalario
 * @param {Date} [refDate]
 */
export function defaultPagoConta(conta, alvo, diaSalario, refDate = new Date()) {
  const hojeDia = refDate.getDate();
  const mesAgora = hoje(refDate);
  if (indice(alvo) !== indice(mesAgora)) return false;
  if (hojeDia < (Number(diaSalario) || 10)) return false;
  return conta.dia < (Number(diaSalario) || 10) || conta.dia <= hojeDia;
}

export function resumoFinanceiroMes(entradas, gastos, compras, alvo) {
  const entradasMes = entradas.filter((e) => contaNesteMes(e, alvo));
  const totalEntradas = entradasMes.reduce((s, e) => s + (Number(e.valor) || 0), 0);
  const gastosMes = gastos.filter((g) => contaNesteMes(g, alvo));
  const fixos = gastosMes.filter((g) => g.tipo === "Fixo");
  const variaveis = gastosMes.filter((g) => g.tipo === "Variável");
  const totalFixos = fixos.reduce((s, g) => s + (Number(g.valor) || 0), 0);
  const totalVariaveis = variaveis.reduce((s, g) => s + (Number(g.valor) || 0), 0);
  const fatura = faturaDoMes(compras, alvo);
  const parcelas = [];
  compras.forEach((c) => {
    const n = parcelaNoMes(c, alvo);
    if (!n) return;
    parcelas.push({
      id: c.id,
      descricao: c.descricao || "Compra",
      cartaoId: c.cartaoId,
      parcela: n,
      totalParcelas: c.parcelas,
      valor: (Number(c.valorTotal) || 0) / (Number(c.parcelas) || 1),
      categoria: c.categoria,
    });
  });
  const saida = totalFixos + totalVariaveis + fatura;
  return {
    alvo,
    totalEntradas,
    totalFixos,
    totalVariaveis,
    fatura,
    saida,
    sobra: totalEntradas - saida,
    entradasMes,
    fixos,
    variaveis,
    parcelas,
    temDados: totalEntradas > 0 || saida > 0,
  };
}

/** No ano atual, só até o mês de hoje. */
export function mesesDoAnoVisiveis(ano, agora = hoje()) {
  const fim = ano < agora.ano ? 11 : ano > agora.ano ? -1 : agora.mes;
  if (fim < 0) return [];
  return Array.from({ length: fim + 1 }, (_, mes) => mes);
}

/** Resumos dos meses visíveis do ano (para o Monitor). */
export function resumosMesesDoAno(entradas, gastos, compras, ano, agora = hoje()) {
  return mesesDoAnoVisiveis(ano, agora).map((mes) => {
    const r = resumoFinanceiroMes(entradas, gastos, compras, { ano, mes });
    return {
      key: `${ano}-${mes}`,
      mes,
      nome: MESES[mes],
      ...r,
    };
  });
}

export function totaisAnoAPartirDosMeses(mesesAno) {
  const anoEntradas = mesesAno.reduce((s, m) => s + m.totalEntradas, 0);
  const anoSaidas = mesesAno.reduce((s, m) => s + m.saida, 0);
  return {
    anoEntradas,
    anoSaidas,
    anoFixos: mesesAno.reduce((s, m) => s + m.totalFixos, 0),
    anoVar: mesesAno.reduce((s, m) => s + m.totalVariaveis, 0),
    anoFaturas: mesesAno.reduce((s, m) => s + m.fatura, 0),
    anoSobra: anoEntradas - anoSaidas,
    maxSaida: Math.max(1, ...mesesAno.map((m) => m.saida), 0),
  };
}


/** Status do orçamento mensal de uma categoria. limite <= 0 = sem limite. */
export function statusOrcamento(gasto, limite) {
  const g = Number(gasto) || 0;
  const lim = Number(limite) || 0;
  if (lim <= 0) {
    return { temLimite: false, gasto: g, limite: 0, pct: 0, sobra: null, nivel: "sem" };
  }
  const pct = g / lim;
  let nivel = "ok";
  if (pct >= 1) nivel = "estourou";
  else if (pct >= 0.8) nivel = "alerta";
  return {
    temLimite: true,
    gasto: g,
    limite: lim,
    pct,
    sobra: lim - g,
    nivel,
  };
}

/** Lista categorias com gasto ou limite definido. */
export function linhasOrcamento(mapaGastos, orcamentos) {
  const orc = orcamentos || {};
  return CATEGORIAS.map((categoria) => {
    const gasto = Number(mapaGastos?.[categoria]) || 0;
    const limite = Number(orc[categoria]) || 0;
    return { categoria, ...statusOrcamento(gasto, limite) };
  }).filter((l) => l.gasto > 0 || l.temLimite);
}
