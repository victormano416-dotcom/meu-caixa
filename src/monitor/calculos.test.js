import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  contaNesteMes,
  valorNoMes,
  parcelaNoMes,
  compraQuitada,
  gastoConcluido,
  faturaDoMes,
  totaisPorCategoria,
  resumoFinanceiroMes,
  mesesDoAnoVisiveis,
  resumosMesesDoAno,
  totaisAnoAPartirDosMeses,
  periodoCompra,
  somaMes,
  indice,
  statusOrcamento,
  linhasOrcamento,
} from "./calculos.js";

describe("contaNesteMes / valorNoMes (comportamento atual)", () => {
  it("avulso só no mês lançado", () => {
    const g = { recorrente: false, ano: 2026, mes: 11, valor: 50 };
    assert.equal(contaNesteMes(g, { ano: 2026, mes: 11 }), true);
    assert.equal(contaNesteMes(g, { ano: 2026, mes: 10 }), false);
    assert.equal(valorNoMes(g, { ano: 2026, mes: 11 }), 50);
    assert.equal(valorNoMes(g, { ano: 2026, mes: 10 }), 0);
  });

  it("recorrente só a partir do mês de início", () => {
    const g = { recorrente: true, ano: 2026, mes: 11, valor: 1500 };
    assert.equal(contaNesteMes(g, { ano: 2026, mes: 0 }), false);
    assert.equal(contaNesteMes(g, { ano: 2026, mes: 10 }), false);
    assert.equal(contaNesteMes(g, { ano: 2026, mes: 11 }), true);
    assert.equal(valorNoMes(g, { ano: 2026, mes: 5 }), 0);
    assert.equal(valorNoMes(g, { ano: 2026, mes: 11 }), 1500);
  });

  it("recorrente respeita inicioAno/inicioMes e fimAno/fimMes", () => {
    const g = {
      recorrente: true,
      ano: 2026,
      mes: 0,
      inicioAno: 2026,
      inicioMes: 3,
      fimAno: 2026,
      fimMes: 5,
      valor: 100,
    };
    assert.equal(contaNesteMes(g, { ano: 2026, mes: 2 }), false);
    assert.equal(contaNesteMes(g, { ano: 2026, mes: 3 }), true);
    assert.equal(contaNesteMes(g, { ano: 2026, mes: 5 }), true);
    assert.equal(contaNesteMes(g, { ano: 2026, mes: 6 }), false);
  });
});

describe("compras parceladas", () => {
  const compra = {
    id: "c1",
    descricao: "TV",
    valorTotal: 1200,
    parcelas: 6,
    categoria: "Compras",
    ano: 2026,
    mes: 9,
    cartaoId: "nu",
  };

  it("periodoCompra e parcelaNoMes", () => {
    const { inicio, fim, valorParcela } = periodoCompra(compra);
    assert.deepEqual(inicio, { ano: 2026, mes: 9 });
    assert.deepEqual(fim, { ano: 2027, mes: 2 });
    assert.equal(valorParcela, 200);
    assert.equal(parcelaNoMes(compra, { ano: 2026, mes: 9 }), 1);
    assert.equal(parcelaNoMes(compra, { ano: 2026, mes: 10 }), 2);
    assert.equal(parcelaNoMes(compra, { ano: 2027, mes: 2 }), 6);
    assert.equal(parcelaNoMes(compra, { ano: 2026, mes: 8 }), null);
    assert.equal(parcelaNoMes(compra, { ano: 2027, mes: 3 }), null);
  });

  it("faturaDoMes soma só parcelas do mês", () => {
    assert.equal(faturaDoMes([compra], { ano: 2026, mes: 9 }), 200);
    assert.equal(faturaDoMes([compra], { ano: 2026, mes: 0 }), 0);
    assert.equal(faturaDoMes([compra], { ano: 2026, mes: 9 }, "outro"), 0);
    assert.equal(faturaDoMes([compra], { ano: 2026, mes: 9 }, "nu"), 200);
  });

  it("compraQuitada depois da última parcela", () => {
    assert.equal(compraQuitada(compra, { ano: 2026, mes: 9 }), false);
    assert.equal(compraQuitada(compra, { ano: 2027, mes: 2 }), true);
    assert.equal(compraQuitada(compra, { ano: 2027, mes: 3 }), true);
  });

  it("totaisPorCategoria usa valor da parcela", () => {
    const mapa = totaisPorCategoria([], [compra], { ano: 2026, mes: 9 });
    assert.equal(mapa.Compras, 200);
  });
});

describe("gastoConcluido", () => {
  it("avulso de mês passado é concluído", () => {
    const g = { recorrente: false, ano: 2026, mes: 8, valor: 10 };
    assert.equal(gastoConcluido(g, { ano: 2026, mes: 11 }), true);
    assert.equal(gastoConcluido(g, { ano: 2026, mes: 8 }), false);
  });
  it("recorrente nunca é concluído por essa regra", () => {
    const g = { recorrente: true, ano: 2025, mes: 0, valor: 10 };
    assert.equal(gastoConcluido(g, { ano: 2026, mes: 11 }), false);
  });
});

describe("resumoFinanceiroMes", () => {
  it("separa fixo, variável e fatura", () => {
    const entradas = [{ id: "e1", valor: 3000, recorrente: true, ano: 2026, mes: 0 }];
    const gastos = [
      { id: "g1", descricao: "Aluguel", valor: 1500, tipo: "Fixo", recorrente: true, ano: 2026, mes: 11, categoria: "Casa" },
      { id: "g2", descricao: "Uber", valor: 40, tipo: "Variável", recorrente: false, ano: 2026, mes: 11, categoria: "Transporte" },
    ];
    const compras = [
      { id: "c1", descricao: "TV", valorTotal: 1200, parcelas: 6, categoria: "Compras", ano: 2026, mes: 11, cartaoId: "nu" },
    ];
    const r = resumoFinanceiroMes(entradas, gastos, compras, { ano: 2026, mes: 11 });
    assert.equal(r.totalEntradas, 3000);
    assert.equal(r.totalFixos, 1500);
    assert.equal(r.totalVariaveis, 40);
    assert.equal(r.fatura, 200);
    assert.equal(r.saida, 1740);
    assert.equal(r.sobra, 1260);
    assert.equal(r.parcelas.length, 1);
    assert.equal(r.parcelas[0].parcela, 1);
  });
});

describe("mesesDoAnoVisiveis / ano", () => {
  it("no ano atual só até o mês de referência", () => {
    const ref = new Date(2026, 11, 15);
    assert.deepEqual(mesesDoAnoVisiveis(2026, hojeLike(ref)), [
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
    const refJun = new Date(2026, 5, 10);
    assert.deepEqual(mesesDoAnoVisiveis(2026, hojeLike(refJun)), [0, 1, 2, 3, 4, 5]);
  });

  it("ano passado = 12 meses; ano futuro = vazio", () => {
    const agora = { ano: 2026, mes: 11 };
    assert.equal(mesesDoAnoVisiveis(2025, agora).length, 12);
    assert.equal(mesesDoAnoVisiveis(2027, agora).length, 0);
  });

  it("recorrente de dezembro soma só dezembro no ano (etapa 1)", () => {
    const ref = { ano: 2026, mes: 11 };
    const gastos = [
      { id: "g1", valor: 1500, tipo: "Fixo", recorrente: true, ano: 2026, mes: 11, categoria: "Casa" },
    ];
    const meses = resumosMesesDoAno([], gastos, [], 2026, ref);
    const totais = totaisAnoAPartirDosMeses(meses);
    assert.equal(totais.anoSaidas, 1500);
  });
});

describe("somaMes / indice", () => {
  it("avança e volta meses", () => {
    assert.deepEqual(somaMes({ ano: 2026, mes: 11 }, 1), { ano: 2027, mes: 0 });
    assert.deepEqual(somaMes({ ano: 2026, mes: 0 }, -1), { ano: 2025, mes: 11 });
    assert.equal(indice({ ano: 2026, mes: 0 }) + 1, indice({ ano: 2026, mes: 1 }));
  });
});

function hojeLike(d) {
  return { ano: d.getFullYear(), mes: d.getMonth() };
}


describe("orçamento por categoria", () => {
  it("sem limite", () => {
    const s = statusOrcamento(100, 0);
    assert.equal(s.temLimite, false);
    assert.equal(s.nivel, "sem");
  });
  it("alerta em 80% e estourou em 100%", () => {
    assert.equal(statusOrcamento(80, 100).nivel, "alerta");
    assert.equal(statusOrcamento(100, 100).nivel, "estourou");
    assert.equal(statusOrcamento(50, 100).nivel, "ok");
    assert.equal(statusOrcamento(50, 100).sobra, 50);
  });
  it("linhasOrcamento inclui só quem tem gasto ou limite", () => {
    const linhas = linhasOrcamento({ Casa: 200, Lazer: 0 }, { Lazer: 300 });
    const cats = linhas.map((l) => l.categoria);
    assert.ok(cats.includes("Casa"));
    assert.ok(cats.includes("Lazer"));
    assert.ok(!cats.includes("Saúde"));
  });
});
