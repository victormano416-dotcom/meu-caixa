import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  MESES, MESES_LONGOS, CATEGORIAS,
  hoje, somaMes, indice, rotulo, rotuloLongo,
  contaNesteMes, valorNoMes, periodoCompra, parcelaNoMes,
  compraQuitada, gastoConcluido, faturaDoMes, totaisPorCategoria,
  chaveMes, montarContasDoMes, defaultPagoConta,
  resumoFinanceiroMes, mesesDoAnoVisiveis, resumosMesesDoAno, totaisAnoAPartirDosMeses,
  statusOrcamento, linhasOrcamento,
} from "./monitor/calculos";
import { parseLocal, ocrImagem, parseQuickAdd } from "./ocrHelpers";
import { consumirCompartilhamento, onCompartilhamento, confirmarCompartilhamentoConsumido } from "./shareQueue";
import {  adicionarComprovante,
  listarComprovantes,
  atualizarComprovante,
  removerComprovante,
  removerLancados,
} from "./comprovantesStore";

const bankaiAvatar = "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2064%2064%22%3E%3Ccircle%20cx%3D%2232%22%20cy%3D%2232%22%20r%3D%2230%22%20fill%3D%22%23111%22/%3E%3Ccircle%20cx%3D%2232%22%20cy%3D%2232%22%20r%3D%2228%22%20fill%3D%22none%22%20stroke%3D%22%23eee%22%20stroke-width%3D%222%22/%3E%3Ccircle%20cx%3D%2232%22%20cy%3D%2228%22%20r%3D%2212%22%20fill%3D%22%23f5f5f5%22/%3E%3Ccircle%20cx%3D%2227%22%20cy%3D%2226%22%20r%3D%222.5%22%20fill%3D%22%23111%22/%3E%3Ccircle%20cx%3D%2237%22%20cy%3D%2226%22%20r%3D%222.5%22%20fill%3D%22%23111%22/%3E%3C/svg%3E";

/* ---------------- constantes ---------------- */

const COR_CATEGORIA = {
  Casa: "bg-amber-200",
  "Alimentação": "bg-orange-300",
  Transporte: "bg-sky-400",
  Estudos: "bg-violet-300",
  Lazer: "bg-emerald-300",
  Compras: "bg-rose-300",
  "Saúde": "bg-red-400",
  Outros: "bg-stone-400",
};
const COR_HEX = {
  Casa: "#fde68a",
  "Alimentação": "#fdba74",
  Transporte: "#38bdf8",
  Estudos: "#c4b5fd",
  Lazer: "#6ee7b7",
  Compras: "#fda4af",
  "Saúde": "#f87171",
  Outros: "#a8a29e",
};
const CAT_ENTRADA = ["Salário", "Renda extra", "Freelance", "Investimentos", "Outros"];

const ABAS = [
  { chave: "inicio", nome: "Inicio", icone: "home" },
  { chave: "entradas", nome: "Entradas", icone: "in" },
  { chave: "gastos", nome: "Gastos", icone: "out" },
  { chave: "cartoes", nome: "Cartoes", icone: "card" },
  { chave: "monitoramento", nome: "Monitor", icone: "chart" },
  { chave: "comprovantes", nome: "Comprovantes", icone: "inbox" },
];


function IconEdit({ className = "w-4 h-4" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
    </svg>
  );
}

function IconeAba({ tipo, ativo }) {
  const stroke = ativo ? "#1a1408" : "#a3a3a3";
  const common = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" };
  if (tipo === "home") return (
    <svg {...common}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 10v10h14V10" /></svg>
  );
  if (tipo === "in") return (
    <svg {...common}><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></svg>
  );
  if (tipo === "out") return (
    <svg {...common}><path d="M12 21V9" /><path d="m7 14 5-5 5 5" /><path d="M5 3h14" /></svg>
  );
  if (tipo === "card") return (
    <svg {...common}><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18" /></svg>
  );
  if (tipo === "inbox") return (
    <svg {...common}><path d="M3 12h4l2 3h6l2-3h4" /><path d="M5.5 5h13L21 12v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6L5.5 5z" /></svg>
  );
  return (
    <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
  );
}

/* ---------------- helpers de mês ---------------- */

const uid = () => `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
const brl = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/* ---------------- armazenamento ---------------- */

function useSalvo(chave, inicial) {
  const [dado, setDado] = useState(() => {
    try {
      const raw = localStorage.getItem(chave);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return inicial;
  });
  const [pronto] = useState(true);
  const salvar = useCallback((novo) => {
    setDado(novo);
    try { localStorage.setItem(chave, JSON.stringify(novo)); } catch (e) {}
  }, [chave]);
  return [dado, salvar, pronto];
}

/* ---------------- UI base ---------------- */

const input = "w-full bg-white/[0.04] border border-white/10 rounded-2xl px-3.5 py-2.5 text-sm text-[#f3efe6] outline-none focus:border-amber-400/40 placeholder:text-neutral-600 backdrop-blur-sm";
const btn = "bg-gradient-to-b from-[#f0d78c] to-[#e8b84a] text-[#1a1408] font-semibold text-sm px-4 py-3 rounded-full hover:brightness-105 transition disabled:opacity-40 shadow-md shadow-amber-900/20";
const btnSec = "text-neutral-400 hover:text-neutral-100 text-sm px-4 py-2 rounded-full border border-white/10 bg-white/5 transition-colors";
const chip = (ativo) => `text-xs px-3.5 py-2 rounded-full border transition-colors whitespace-nowrap backdrop-blur-sm ${ativo ? "bg-white text-neutral-900 border-white" : "border-white/15 text-neutral-400 bg-white/5 hover:text-neutral-200"}`;
const glass = "bg-neutral-900/50 backdrop-blur-xl border border-white/10 rounded-3xl shadow-2xl shadow-black/40";

function Campo({ label, children }) {
  return (
    <div className="mb-3">
      <label className="block text-xs text-neutral-400 mb-1.5">{label}</label>
      {children}
    </div>
  );
}

/* Número em R$ que "sobe" até o valor (e acompanha quando o valor muda). Sem animação se o aparelho pede menos movimento. */
function CountBrl({ v }) {
  const alvo = Number.isFinite(v) ? v : 0;
  const reduz = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [n, setN] = useState(reduz ? alvo : 0);
  const de = useRef(reduz ? alvo : 0);
  useEffect(() => {
    if (reduz) {
      de.current = alvo;
      setN(alvo);
      return undefined;
    }
    const ini = de.current;
    const t0 = performance.now();
    const dur = 800;
    let raf = 0;
    const passo = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const x = ini + (alvo - ini) * (1 - Math.pow(1 - p, 3));
      de.current = x;
      setN(x);
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [alvo, reduz]);
  return <>{brl(n)}</>;
}

/** Exibe valor ou máscara estilo banco (••••). */
function Money({ v, ocultar, animar = true }) {
  if (ocultar) {
    return <span className="tracking-widest select-none">R$ ••••</span>;
  }
  return animar ? <CountBrl v={v} /> : <>{brl(v)}</>;
}

function Modal({ titulo, onFechar, children, hideHeader }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", k);
    document.body.classList.add("mc-modal-open");
    return () => {
      window.removeEventListener("keydown", k);
      document.body.classList.remove("mc-modal-open");
    };
  }, [onFechar]);
  return (
    <div className="mc-modal-bg fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4 pb-6 overflow-y-auto"
      onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className={`mc-modal-sheet ${glass} w-full max-w-md relative mb-2`}>
        {!hideHeader && (
          <div className="flex items-center justify-between px-5 pt-4 pb-2">
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto absolute left-1/2 -translate-x-1/2 top-2.5" />
            <h3 className="text-sm font-medium text-neutral-100 mt-2">{titulo}</h3>
            <button onClick={onFechar} className="text-neutral-500 hover:text-neutral-200 text-lg mt-2 w-8 h-8 rounded-full bg-white/5 flex items-center justify-center">{"×"}</button>
          </div>
        )}
        {hideHeader && (
          <button onClick={onFechar} className="absolute top-3 right-3 z-10 text-neutral-500 hover:text-neutral-200 text-lg w-8 h-8 rounded-full bg-white/5 flex items-center justify-center">{"×"}</button>
        )}
        <div className="p-5 pt-3 pb-6">{children}</div>
      </div>
    </div>
  );
}

function Vazio({ texto }) {
  return <div className="text-center py-10 text-sm text-neutral-500">{texto}</div>;
}

function Ponto({ cor }) {
  return <span className={`inline-block w-2 h-2 rounded-full ${cor} shrink-0`} />;
}

/** Campo de mês/ano ou recorrência, reutilizado em Gastos e Entradas. */

/** Garante inicio/fim de recorrência nos lançamentos (campos opcionais). */
function normalizarRecorrencia(item) {
  const out = { ...item };
  delete out.temFim;
  if (!out.recorrente) {
    out.inicioAno = null;
    out.inicioMes = null;
    out.fimAno = null;
    out.fimMes = null;
    return out;
  }
  out.inicioMes = out.inicioMes ?? out.mes;
  out.inicioAno = out.inicioAno ?? out.ano;
  out.mes = out.inicioMes;
  out.ano = out.inicioAno;
  if (out.fimAno == null || out.fimMes == null) {
    out.fimAno = null;
    out.fimMes = null;
  }
  return out;
}

function CampoQuando({ f, set, rotuloRecorrente = "Recorrente (todo mês)" }) {
  const inicioMes = f.inicioMes ?? f.mes;
  const inicioAno = f.inicioAno ?? f.ano;
  const temFim = f.temFim || (f.fimAno != null && f.fimMes != null);
  return (
    <>
      <Campo label={"Repetição"}>
        <label className="flex items-center gap-2 text-sm text-neutral-300">
          <input type="checkbox" checked={f.recorrente} onChange={(e) => set("recorrente", e.target.checked)} />
          {rotuloRecorrente}
        </label>
      </Campo>
      {f.recorrente ? (
        <>
          <Campo label={"Dia do mês (vencimento)"}>
            <input type="number" min="1" max="31" className={input} value={f.dia} onChange={(e) => set("dia", e.target.value)} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo label={"A partir de (mês)"}>
              <select
                className={input}
                value={inicioMes}
                onChange={(e) => {
                  const m = Number(e.target.value);
                  set("inicioMes", m);
                  set("mes", m);
                }}
              >
                {MESES_LONGOS.map((m, i) => <option key={m} value={i}>{m}</option>)}
              </select>
            </Campo>
            <Campo label={"A partir de (ano)"}>
              <input
                className={input}
                type="number"
                value={inicioAno}
                onChange={(e) => {
                  const a = Number(e.target.value);
                  set("inicioAno", a);
                  set("ano", a);
                }}
              />
            </Campo>
          </div>
          <Campo label={"Encerrar recorrência"}>
            <label className="flex items-center gap-2 text-sm text-neutral-300">
              <input
                type="checkbox"
                checked={!!temFim}
                onChange={(e) => {
                  if (e.target.checked) {
                    set("temFim", true);
                    if (f.fimMes == null) set("fimMes", inicioMes);
                    if (f.fimAno == null) set("fimAno", inicioAno);
                  } else {
                    set("temFim", false);
                    set("fimMes", null);
                    set("fimAno", null);
                  }
                }}
              />
              Tem data de término
            </label>
          </Campo>
          {temFim && (
            <div className="grid grid-cols-2 gap-3">
              <Campo label={"Até (mês)"}>
                <select className={input} value={f.fimMes ?? inicioMes} onChange={(e) => set("fimMes", Number(e.target.value))}>
                  {MESES_LONGOS.map((m, i) => <option key={m} value={i}>{m}</option>)}
                </select>
              </Campo>
              <Campo label={"Até (ano)"}>
                <input className={input} type="number" value={f.fimAno ?? inicioAno} onChange={(e) => set("fimAno", Number(e.target.value))} />
              </Campo>
            </div>
          )}
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Campo label={"Mês"}>
            <select className={input} value={f.mes} onChange={(e) => set("mes", Number(e.target.value))}>
              {MESES_LONGOS.map((m, i) => <option key={m} value={i}>{m}</option>)}
            </select>
          </Campo>
          <Campo label="Ano">
            <input className={input} type="number" value={f.ano} onChange={(e) => set("ano", Number(e.target.value))} />
          </Campo>
        </div>
      )}
    </>
  );
}

/* ---------------- tela: Início ---------------- */

function Inicio({
  entradas, gastos, setGastos, cartoes, compras, setCompras, irPara, notificar,
  ocultarSaldos, setOcultarSaldos, diaSalario, pagamentos, setPagamentos,
}) {
  const mesAtual = hoje();
  const kMes = chaveMes(mesAtual);
  const mapaPago = pagamentos?.[kMes] || {};

  const totalEntradas = entradas.reduce((s, e) => s + valorNoMes(e, mesAtual), 0);
  const totalFixos = gastos.filter((g) => g.tipo === "Fixo").reduce((s, g) => s + valorNoMes(g, mesAtual), 0);
  const totalVariaveis = gastos.filter((g) => g.tipo === "Variável").reduce((s, g) => s + valorNoMes(g, mesAtual), 0);
  const faturaAtual = faturaDoMes(compras, mesAtual);
  const totalGastos = totalFixos + totalVariaveis + faturaAtual;
  const sobra = totalEntradas - totalGastos;

  const contas = montarContasDoMes({ gastos, cartoes, compras, alvo: mesAtual });
  const statusConta = (c) => {
    if (Object.prototype.hasOwnProperty.call(mapaPago, c.key)) return !!mapaPago[c.key];
    return defaultPagoConta(c, mesAtual, diaSalario);
  };
  const totalPendente = contas.filter((c) => !statusConta(c)).reduce((s, c) => s + c.valor, 0);
  const totalPagoMes = contas.filter((c) => statusConta(c)).reduce((s, c) => s + c.valor, 0);
  const sobraAposPagos = totalEntradas - totalPagoMes;

  const togglePago = (key) => {
    const atual = statusConta(contas.find((c) => c.key === key) || { key, dia: 1 });
    const nextMap = { ...mapaPago, [key]: !atual };
    setPagamentos({ ...pagamentos, [kMes]: nextMap });
  };

  const marcarAteSalario = () => {
    const nextMap = { ...mapaPago };
    contas.forEach((c) => {
      if (c.dia <= (Number(diaSalario) || 10)) nextMap[c.key] = true;
    });
    setPagamentos({ ...pagamentos, [kMes]: nextMap });
    notificar?.("Contas até o dia do salário marcadas como pagas.");
  };

  const gastosConcluidos = gastos.filter((g) => gastoConcluido(g, mesAtual)).length;
  const comprasConcluidas = compras.filter((c) => compraQuitada(c, mesAtual)).length;
  const totalConcluidos = gastosConcluidos + comprasConcluidas;

  const limparConcluidos = () => {
    if (!confirm(`Remover ${totalConcluidos} lançamento(s) já encerrado(s) (parcelas quitadas e gastos de meses passados)? Isso não pode ser desfeito.`)) return;
    setGastos(gastos.filter((g) => !gastoConcluido(g, mesAtual)));
    setCompras(compras.filter((c) => !compraQuitada(c, mesAtual)));
    notificar(`${totalConcluidos} lançamento(s) removido(s).`);
  };

  const proximos = Array.from({ length: 6 }, (_, i) => {
    const m = somaMes(mesAtual, i);
    return { mes: m, total: faturaDoMes(compras, m) };
  });

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="mc-display text-2xl font-semibold text-[#f3efe6]">Resumo</h2>
          <p className="text-sm text-neutral-500">{rotuloLongo(mesAtual)}</p>
        </div>
        <button
          type="button"
          onClick={() => setOcultarSaldos(!ocultarSaldos)}
          className="shrink-0 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-neutral-300 hover:bg-white/10 transition"
          title={ocultarSaldos ? "Mostrar saldos" : "Ocultar saldos"}
        >
          {ocultarSaldos ? "Mostrar valores" : "Ocultar valores"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-neutral-900/60 backdrop-blur-md border border-neutral-800/60 rounded-xl px-4 py-3">
          <div className="text-xs text-neutral-500 mb-1">ENTRADAS</div>
          <div className="text-lg font-semibold text-white"><Money v={totalEntradas} ocultar={ocultarSaldos} /></div>
        </div>
        <div className="bg-neutral-900/60 backdrop-blur-md border border-neutral-800/60 rounded-xl px-4 py-3">
          <div className="text-xs text-neutral-500 mb-1">GASTOS FIXOS</div>
          <div className="text-lg font-semibold text-neutral-100"><Money v={totalFixos} ocultar={ocultarSaldos} /></div>
        </div>
        <div className="bg-neutral-900/60 backdrop-blur-md border border-neutral-800/60 rounded-xl px-4 py-3">
          <div className="text-xs text-neutral-500 mb-1">GASTOS VARIÁVEIS</div>
          <div className="text-lg font-semibold text-neutral-100"><Money v={totalVariaveis} ocultar={ocultarSaldos} /></div>
        </div>
        <div className="bg-neutral-900/60 backdrop-blur-md border border-neutral-800/60 rounded-xl px-4 py-3">
          <div className="text-xs text-neutral-500 mb-1">FATURA DO CARTÃO</div>
          <div className="text-lg font-semibold text-white"><Money v={faturaAtual} ocultar={ocultarSaldos} /></div>
        </div>
      </div>

      <div className="bg-neutral-900/60 backdrop-blur-md border border-neutral-800/60 rounded-xl px-4 py-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm text-neutral-300">Sobra planejada</span>
          <span className={`text-xl font-semibold ${sobra < 0 ? "text-red-400" : "text-white"}`}>
            <Money v={sobra} ocultar={ocultarSaldos} />
          </span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-neutral-500">Ainda a pagar neste mês</span>
          <span className={`font-medium ${totalPendente > 0 ? "text-amber-200/90" : "text-emerald-300/90"}`}>
            <Money v={totalPendente} ocultar={ocultarSaldos} animar={false} />
          </span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-neutral-500">Sobra após o que já pagou</span>
          <span className={`font-medium ${sobraAposPagos < 0 ? "text-red-400" : "text-neutral-200"}`}>
            <Money v={sobraAposPagos} ocultar={ocultarSaldos} animar={false} />
          </span>
        </div>
      </div>

      {/* Lista A pagar */}
      <div className="mc-card rounded-3xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#f3efe6]">A pagar neste mês</h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Marque o que já pagou. Dia do salário: {Number(diaSalario) || 10}
            </p>
          </div>
          <button type="button" className={btnSec + " text-[11px] px-3 py-1.5"} onClick={marcarAteSalario}>
            Pagar até dia {Number(diaSalario) || 10}
          </button>
        </div>

        {!contas.length ? (
          <p className="text-sm text-neutral-500 py-4 text-center">Nenhuma conta montada para este mês.</p>
        ) : (
          <ul className="space-y-2">
            {contas.map((c) => {
              const pago = statusConta(c);
              return (
                <li key={c.key}>
                  <button
                    type="button"
                    onClick={() => togglePago(c.key)}
                    className={`w-full flex items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition ${
                      pago
                        ? "border-emerald-500/20 bg-emerald-500/5 opacity-70"
                        : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 text-xs ${
                        pago
                          ? "border-emerald-400/50 bg-emerald-400/20 text-emerald-200"
                          : "border-white/20 text-transparent"
                      }`}
                    >
                      ✓
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm truncate ${pago ? "line-through text-neutral-400" : "text-[#f3efe6]"}`}>
                        {c.titulo}
                      </span>
                      <span className="block text-[11px] text-neutral-500">
                        Dia {c.dia} · {c.detalhe}
                      </span>
                    </span>
                    <span className={`text-sm font-medium tabular-nums shrink-0 ${pago ? "text-neutral-500" : "text-neutral-200"}`}>
                      <Money v={c.valor} ocultar={ocultarSaldos} animar={false} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-[11px] text-neutral-600">
          Pago: <Money v={totalPagoMes} ocultar={ocultarSaldos} animar={false} /> · Pendente:{" "}
          <Money v={totalPendente} ocultar={ocultarSaldos} animar={false} />
        </p>
      </div>

      <button onClick={() => irPara("monitoramento")}
        className="w-full text-left bg-neutral-900/60 backdrop-blur-md border border-neutral-800/60 rounded-xl p-4 hover:border-neutral-700 transition-colors">
        <div className="text-sm text-neutral-300 mb-1">{"Ver onde está indo o dinheiro →"}</div>
        <div className="text-xs text-neutral-500">Gasto por categoria neste mês</div>
      </button>

      <div className="bg-neutral-900/50 backdrop-blur-xl border border-white/10 rounded-3xl p-4">
        <div className="text-sm text-neutral-300 mb-3">Fatura nos próximos meses</div>
        {(() => {
          const vals = proximos.map((p) => p.total);
          const maxV = Math.max(1, ...vals);
          const w = 100;
          const h = 56;
          const padY = 4;
          const pts = vals.map((v, i) => {
            const x = vals.length === 1 ? w / 2 : (i / (vals.length - 1)) * w;
            const y = h - padY - ((v / maxV) * (h - padY * 2));
            return [x, y];
          });
          const line = pts.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt[0].toFixed(2)} ${pt[1].toFixed(2)}`).join(" ");
          const area = `${line} L ${w} ${h} L 0 ${h} Z`;
          return (
            <div>
              <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28 mc-wipe" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="fatGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(243,239,230,0.35)" />
                    <stop offset="100%" stopColor="rgba(243,239,230,0.02)" />
                  </linearGradient>
                </defs>
                <path d={area} fill="url(#fatGrad)" />
                <path d={line} fill="none" stroke="rgba(243,239,230,0.75)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
              </svg>
              <div className="flex justify-between text-[10px] text-neutral-500 mt-1">
                {proximos.map((p) => (
                  <span key={rotulo(p.mes)}>{rotulo(p.mes)}</span>
                ))}
              </div>
            </div>
          );
        })()}
      </div>

      {cartoes.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm text-neutral-400">Fatura por cartão</div>
          {cartoes.map((card) => {
            const fat = faturaDoMes(compras, mesAtual, card.id);
            return (
              <div key={card.id} className="bg-neutral-900/60 backdrop-blur-md border border-neutral-800/60 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm text-white truncate">{card.nome}</div>
                  {card.vencimento ? (
                    <span className="text-[10px] text-neutral-500">Vence dia {card.vencimento}</span>
                  ) : null}
                </div>
                <span className="text-base font-semibold text-white"><Money v={fat} ocultar={ocultarSaldos} /></span>
              </div>
            );
          })}
        </div>
      )}

      {totalConcluidos > 0 && (
        <div className="flex justify-center pt-1">
          <button className={btnSec} onClick={limparConcluidos}>Limpar {totalConcluidos} quitado(s)</button>
        </div>
      )}
    </div>
  );
}

function DonutChart({ linhas, total }) {
  const size = 168;
  const stroke = 18;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const slices = linhas.map((l) => {
    const frac = total > 0 ? l.valor / total : 0;
    const len = frac * c;
    const item = { ...l, len, offset, color: COR_HEX[l.categoria] || "#a8a29e" };
    offset += len;
    return item;
  });

  return (
    <div className="relative mx-auto w-[168px] h-[168px]">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="mc-donut -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
        {slices.map((s) => (
          <circle
            key={s.categoria}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={s.color}
            strokeWidth={stroke}
            strokeDasharray={`${s.len} ${c - s.len}`}
            strokeDashoffset={-s.offset}
            strokeLinecap="butt"
            className="transition-all duration-500"
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center rotate-0">
        <span className="text-[10px] uppercase tracking-widest text-neutral-500">Total</span>
        <span className="mc-display text-lg font-semibold text-[#f3efe6] leading-tight"><CountBrl v={total} /></span>
      </div>
    </div>
  );
}

function BarraSaidasAno({ meses, max }) {
  const h = 64;
  const gap = 2.5;
  const n = Math.max(meses.length, 1);
  const barW = (100 - gap * (n - 1)) / n;
  return (
    <svg viewBox={`0 0 100 ${h}`} className="w-full h-20" preserveAspectRatio="none">
      {meses.map((m, i) => {
        const v = Math.max(0, Number(m.saida) || 0);
        const bh = max > 0 ? (v / max) * (h - 6) : 0;
        const x = i * (barW + gap);
        return (
          <rect
            key={m.key}
            x={x}
            y={h - Math.max(bh, v > 0 ? 1.5 : 0)}
            width={barW}
            height={Math.max(bh, v > 0 ? 1.5 : 0)}
            rx={1.4}
            fill={m.ativo ? "rgba(243,239,230,0.85)" : "rgba(243,239,230,0.28)"}
          />
        );
      })}
    </svg>
  );
}

function BlocoRecolhivel({ titulo, total, aberto, onToggle, ocultarSaldos, children, vazio }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.02] overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-3 px-3.5 py-3 text-left"
      >
        <span className="text-sm text-neutral-200">{titulo}</span>
        <span className="flex items-center gap-2 shrink-0">
          <span className="text-sm tabular-nums text-neutral-400">
            <Money v={total} ocultar={ocultarSaldos} animar={false} />
          </span>
          <span className={`text-neutral-500 text-xs transition ${aberto ? "rotate-180" : ""}`}>▾</span>
        </span>
      </button>
      {aberto && (
        <div className="px-3.5 pb-3 border-t border-white/5 pt-2">
          {vazio ? <p className="text-sm text-neutral-600 py-1">{vazio}</p> : children}
        </div>
      )}
    </div>
  );
}


function ModalOrcamentos({ orcamentos, onFechar, onSalvar }) {
  const [f, setF] = useState(() => {
    const base = {};
    CATEGORIAS.forEach((c) => {
      base[c] = orcamentos?.[c] != null && orcamentos[c] !== "" ? String(orcamentos[c]) : "";
    });
    return base;
  });
  return (
    <Modal titulo="Orçamento por categoria" onFechar={onFechar}>
      <p className="text-xs text-neutral-500 mb-3">
        Limite mensal opcional. Deixe vazio para não controlar aquela categoria.
      </p>
      <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
        {CATEGORIAS.map((c) => (
          <div key={c} className="flex items-center gap-3">
            <span className="w-28 shrink-0 text-sm text-neutral-300 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full" style={{ background: COR_HEX[c] || "#a8a29e" }} />
              {c}
            </span>
            <input
              className={input}
              inputMode="decimal"
              placeholder="Sem limite"
              value={f[c]}
              onChange={(e) => setF((s) => ({ ...s, [c]: e.target.value }))}
            />
          </div>
        ))}
      </div>
      <div className="mt-4 flex gap-2 justify-end">
        <button type="button" className={btnSec} onClick={onFechar}>Cancelar</button>
        <button
          type="button"
          className={btn}
          onClick={() => {
            const out = {};
            CATEGORIAS.forEach((c) => {
              const n = parseFloat(String(f[c]).replace(",", "."));
              if (Number.isFinite(n) && n > 0) out[c] = n;
            });
            onSalvar(out);
          }}
        >
          Salvar
        </button>
      </div>
    </Modal>
  );
}

function Monitoramento({ entradas, gastos, compras, cartoes, ocultarSaldos, orcamentos, setOrcamentos }) {
  const agora = hoje();
  const [ano, setAno] = useState(agora.ano);
  const [mesSel, setMesSel] = useState(agora.mes);
  const [abertos, setAbertos] = useState({ entradas: false, fixos: false, variaveis: false, cartoes: false });
  const [modalOrc, setModalOrc] = useState(false);

  const toggle = (k) => setAbertos((s) => ({ ...s, [k]: !s[k] }));

  const alvo = useMemo(() => ({ ano, mes: mesSel }), [ano, mesSel]);
  const resumo = useMemo(
    () => resumoFinanceiroMes(entradas, gastos, compras, alvo),
    [entradas, gastos, compras, alvo],
  );
  const mapa = useMemo(
    () => totaisPorCategoria(gastos, compras, alvo),
    [gastos, compras, alvo],
  );
  const linhasOrc = useMemo(() => linhasOrcamento(mapa, orcamentos), [mapa, orcamentos]);
  const linhas = useMemo(
    () =>
      CATEGORIAS.map((c) => ({ categoria: c, valor: mapa[c] || 0 }))
        .filter((l) => l.valor > 0)
        .sort((a, b) => b.valor - a.valor),
    [mapa],
  );
  const totalCat = useMemo(() => linhas.reduce((s, l) => s + l.valor, 0), [linhas]);
  const maiorCat = useMemo(() => Math.max(1, ...linhas.map((l) => l.valor)), [linhas]);

  const mesesAno = useMemo(() => {
    const lista = resumosMesesDoAno(entradas, gastos, compras, ano);
    return lista.map((m) => ({ ...m, ativo: m.mes === mesSel }));
  }, [entradas, gastos, compras, ano, mesSel]);

  const indicesMes = useMemo(() => mesesAno.map((m) => m.mes), [mesesAno]);

  const mesesChart = useMemo(
    () =>
      Array.from({ length: 12 }, (_, mes) => {
        if (!indicesMes.includes(mes)) {
          return { key: `${ano}-${mes}`, mes, nome: MESES[mes], saida: 0, ativo: false };
        }
        return mesesAno.find((m) => m.mes === mes);
      }).filter(Boolean),
    [ano, indicesMes, mesesAno],
  );

  const {
    anoEntradas, anoSaidas, anoFixos, anoVar, anoFaturas, anoSobra, maxSaida,
  } = useMemo(() => totaisAnoAPartirDosMeses(mesesAno), [mesesAno]);

  const nomeCartao = (id) => cartoes.find((c) => c.id === id)?.nome || "Cartão";
  const rotuloAno = ano === agora.ano ? `Até ${MESES_LONGOS[agora.mes]}` : `Ano cheio`;

  const anosOpts = (() => {
    const set = new Set([agora.ano, ano, ano - 1, ano + 1]);
    [...entradas, ...gastos, ...compras].forEach((x) => {
      if (x?.ano) set.add(x.ano);
    });
    return [...set].sort((a, b) => b - a);
  })();

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="mc-display text-2xl font-semibold text-[#f3efe6]">Monitoramento</h2>
          <p className="text-sm text-neutral-500 mt-0.5">Resumo do ano e detalhe por mês</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" className={btnSec + " !px-2.5 !py-1.5"} onClick={() => setAno((y) => y - 1)}>←</button>
          <select
            className={input + " !w-auto !py-1.5 !px-2.5 text-sm"}
            value={ano}
            onChange={(e) => {
              const y = Number(e.target.value);
              setAno(y);
              if (y === agora.ano) setMesSel(Math.min(mesSel, agora.mes));
            }}
          >
            {anosOpts.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <button type="button" className={btnSec + " !px-2.5 !py-1.5"} onClick={() => setAno((y) => y + 1)}>→</button>
        </div>
      </div>

      {/* Resumo anual — só os números principais */}
      <div className="mc-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#f3efe6]">Ano {ano}</h3>
            <p className="text-[11px] text-neutral-500">{rotuloAno} · sem projetar meses futuros</p>
          </div>
          <span className={`text-sm font-medium tabular-nums ${anoSobra < 0 ? "text-red-400" : "text-emerald-300/90"}`}>
            <Money v={anoSobra} ocultar={ocultarSaldos} animar={false} />
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-wide text-neutral-500">Entrou</div>
            <div className="font-semibold text-neutral-100"><Money v={anoEntradas} ocultar={ocultarSaldos} animar={false} /></div>
          </div>
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-wide text-neutral-500">Saiu</div>
            <div className="font-semibold text-neutral-100"><Money v={anoSaidas} ocultar={ocultarSaldos} animar={false} /></div>
          </div>
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-wide text-neutral-500">Fixos</div>
            <div className="font-medium text-neutral-200"><Money v={anoFixos} ocultar={ocultarSaldos} animar={false} /></div>
          </div>
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-wide text-neutral-500">Variáveis</div>
            <div className="font-medium text-neutral-200"><Money v={anoVar} ocultar={ocultarSaldos} animar={false} /></div>
          </div>
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 px-3 py-2.5 col-span-2">
            <div className="text-[10px] uppercase tracking-wide text-neutral-500">Cartões</div>
            <div className="font-medium text-neutral-200"><Money v={anoFaturas} ocultar={ocultarSaldos} animar={false} /></div>
          </div>
        </div>

        <div>
          <div className="text-[11px] text-neutral-500 mb-1">Saídas por mês</div>
          <BarraSaidasAno meses={mesesChart} max={maxSaida} />
          <div className="flex justify-between mt-1">
            {MESES.map((nome, mes) => (
              <button
                key={nome}
                type="button"
                disabled={ano === agora.ano && mes > agora.mes}
                onClick={() => setMesSel(mes)}
                className={`text-[9px] ${mesSel === mes ? "text-[#f3efe6] font-semibold" : "text-neutral-600"} ${ano === agora.ano && mes > agora.mes ? "opacity-30" : ""}`}
              >
                {nome}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chips mês */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {mesesAno.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMesSel(m.mes)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs border transition ${
              mesSel === m.mes
                ? "bg-[#f3efe6] text-[#1a1408] border-transparent"
                : m.temDados
                  ? "border-white/15 text-neutral-300 bg-white/5"
                  : "border-white/5 text-neutral-600"
            }`}
          >
            {m.nome}
          </button>
        ))}
      </div>

      {/* Mês: totais + listas ocultas por tipo */}
      <div className="mc-card rounded-3xl p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-[#f3efe6]">{rotuloLongo(alvo)}</h3>
          <p className="text-xs text-neutral-500">Toque em cada tipo para ver o detalhe</p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 px-3 py-2.5">
            <div className="text-[10px] text-neutral-500">ENTROU</div>
            <div className="text-base font-semibold"><Money v={resumo.totalEntradas} ocultar={ocultarSaldos} animar={false} /></div>
          </div>
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 px-3 py-2.5">
            <div className="text-[10px] text-neutral-500">SAIU</div>
            <div className="text-base font-semibold"><Money v={resumo.saida} ocultar={ocultarSaldos} animar={false} /></div>
          </div>
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 px-3 py-2.5 col-span-2">
            <div className="text-[10px] text-neutral-500">SOBRA DO MÊS</div>
            <div className={`text-base font-semibold ${resumo.sobra < 0 ? "text-red-400" : "text-emerald-300/90"}`}>
              <Money v={resumo.sobra} ocultar={ocultarSaldos} animar={false} />
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <BlocoRecolhivel
            titulo="Entradas"
            total={resumo.totalEntradas}
            aberto={abertos.entradas}
            onToggle={() => toggle("entradas")}
            ocultarSaldos={ocultarSaldos}
            vazio={!resumo.entradasMes.length ? "Nada registrado." : null}
          >
            <ul className="space-y-1.5">
              {resumo.entradasMes.map((e) => (
                <li key={e.id} className="flex justify-between gap-2 text-sm">
                  <span className="truncate text-neutral-300">{e.descricao || e.categoria}</span>
                  <span className="tabular-nums text-neutral-400 shrink-0">
                    <Money v={e.valor} ocultar={ocultarSaldos} animar={false} />
                  </span>
                </li>
              ))}
            </ul>
          </BlocoRecolhivel>

          <BlocoRecolhivel
            titulo="Gastos fixos"
            total={resumo.totalFixos}
            aberto={abertos.fixos}
            onToggle={() => toggle("fixos")}
            ocultarSaldos={ocultarSaldos}
            vazio={!resumo.fixos.length ? "Nenhum fixo." : null}
          >
            <ul className="space-y-1.5">
              {resumo.fixos.map((g) => (
                <li key={g.id} className="flex justify-between gap-2 text-sm">
                  <span className="truncate text-neutral-300">{g.descricao}</span>
                  <span className="tabular-nums text-neutral-400 shrink-0">
                    <Money v={g.valor} ocultar={ocultarSaldos} animar={false} />
                  </span>
                </li>
              ))}
            </ul>
          </BlocoRecolhivel>

          <BlocoRecolhivel
            titulo="Gastos variáveis"
            total={resumo.totalVariaveis}
            aberto={abertos.variaveis}
            onToggle={() => toggle("variaveis")}
            ocultarSaldos={ocultarSaldos}
            vazio={!resumo.variaveis.length ? "Nenhum variável." : null}
          >
            <ul className="space-y-1.5">
              {resumo.variaveis.map((g) => (
                <li key={g.id} className="flex justify-between gap-2 text-sm">
                  <span className="truncate text-neutral-300">
                    {g.descricao}
                    <span className="text-neutral-600"> · {g.categoria}</span>
                  </span>
                  <span className="tabular-nums text-neutral-400 shrink-0">
                    <Money v={g.valor} ocultar={ocultarSaldos} animar={false} />
                  </span>
                </li>
              ))}
            </ul>
          </BlocoRecolhivel>

          <BlocoRecolhivel
            titulo="Cartões (parcelas)"
            total={resumo.fatura}
            aberto={abertos.cartoes}
            onToggle={() => toggle("cartoes")}
            ocultarSaldos={ocultarSaldos}
            vazio={!resumo.parcelas.length ? "Nenhuma parcela neste mês." : null}
          >
            <ul className="space-y-1.5">
              {resumo.parcelas.map((c) => (
                <li key={c.id + "-" + c.parcela} className="flex justify-between gap-2 text-sm">
                  <span className="truncate text-neutral-300">
                    {c.descricao}
                    <span className="text-neutral-600">
                      {" "}· {nomeCartao(c.cartaoId)} · {c.parcela}/{c.totalParcelas}
                    </span>
                  </span>
                  <span className="tabular-nums text-neutral-400 shrink-0">
                    <Money v={c.valor} ocultar={ocultarSaldos} animar={false} />
                  </span>
                </li>
              ))}
            </ul>
          </BlocoRecolhivel>
        </div>
      </div>

      {/* Círculo por categoria + orçamento */}
      <div className="mc-card rounded-3xl p-4 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#f3efe6]">Por categoria · {MESES_LONGOS[mesSel]}</h3>
            <p className="text-[11px] text-neutral-500 mt-0.5">Barras com limite mostram o quanto do orçamento já foi usado</p>
          </div>
          <button type="button" className={btnSec + " !text-[11px] !px-3 !py-1.5 shrink-0"} onClick={() => setModalOrc(true)}>
            Orçamentos
          </button>
        </div>
        {!linhas.length && !linhasOrc.some((l) => l.temLimite) ? (
          <Vazio texto="Sem gastos neste mês para o gráfico." />
        ) : (
          <>
            {linhas.length > 0 && (
              <div className="flex flex-col items-center">
                <DonutChart linhas={linhas} total={totalCat} />
              </div>
            )}
            <div className="space-y-3">
              {(linhasOrc.length ? linhasOrc : linhas.map((l) => ({ categoria: l.categoria, gasto: l.valor, temLimite: false, limite: 0, pct: 0, sobra: null, nivel: "sem" }))).map((l) => {
                const gasto = l.gasto ?? l.valor ?? 0;
                const cor = COR_HEX[l.categoria] || "#a8a29e";
                const pctBar = l.temLimite
                  ? Math.min(100, (gasto / l.limite) * 100)
                  : totalCat > 0
                    ? (gasto / Math.max(maiorCat, 1)) * 100
                    : 0;
                const barColor =
                  l.nivel === "estourou" ? "#f87171" : l.nivel === "alerta" ? "#fbbf24" : cor;
                return (
                  <div key={l.categoria}>
                    <div className="flex items-center justify-between mb-1 text-sm gap-2">
                      <span className="flex items-center gap-2 text-[#f3efe6] min-w-0">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: cor }} />
                        <span className="truncate">{l.categoria}</span>
                      </span>
                      <span className="text-neutral-400 tabular-nums text-xs shrink-0 text-right">
                        {ocultarSaldos ? (
                          "R$ ••••"
                        ) : l.temLimite ? (
                          <>
                            {brl(gasto)} / {brl(l.limite)}
                          </>
                        ) : totalCat > 0 ? (
                          `${brl(gasto)} · ${((gasto / totalCat) * 100).toFixed(0)}%`
                        ) : (
                          brl(gasto)
                        )}
                      </span>
                    </div>
                    <div className="h-2 bg-white/[0.06] rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pctBar}%`, background: barColor }}
                      />
                    </div>
                    {l.temLimite && (
                      <p
                        className={`text-[11px] mt-1 ${
                          l.nivel === "estourou"
                            ? "text-red-400"
                            : l.nivel === "alerta"
                              ? "text-amber-300/90"
                              : "text-neutral-500"
                        }`}
                      >
                        {l.nivel === "estourou"
                          ? `Estourou o limite · ${ocultarSaldos ? "••••" : brl(Math.abs(l.sobra))} a mais`
                          : l.nivel === "alerta"
                            ? `Já usou ${Math.round(l.pct * 100)}% do limite · sobra ${ocultarSaldos ? "••••" : brl(l.sobra)}`
                            : `Sobra ${ocultarSaldos ? "••••" : brl(l.sobra)} neste mês`}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
        {modalOrc && (
          <ModalOrcamentos
            orcamentos={orcamentos}
            onFechar={() => setModalOrc(false)}
            onSalvar={(o) => {
              setOrcamentos(o);
              setModalOrc(false);
            }}
          />
        )}
      </div>

      <p className="text-[11px] text-neutral-600 pb-2">
        Fixo e variável vêm da aba Gastos. Compras no crédito entram só em Cartões. No ano atual a soma para no mês de hoje.
      </p>
    </div>
  );
}

/* ---------------- tela: Cartões ---------------- */

function Cartoes({ cartoes, setCartoes, compras, setCompras }) {
  const [modalCartao, setModalCartao] = useState(null);
  const [modalCompra, setModalCompra] = useState(null);
  const [aberto, setAberto] = useState(null);
  const mesAtual = hoje();

  const excluirCartao = (id) => {
    if (!confirm("Excluir este cartão e todas as suas compras?")) return;
    setCartoes(cartoes.filter((c) => c.id !== id));
    setCompras(compras.filter((c) => c.cartaoId !== id));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h2 className="text-lg font-semibold text-white/80">{"Cartões"}</h2>
          <p className="text-sm text-neutral-500">Compras parceladas e fatura mensal</p>
        </div>
        <div className="flex gap-2">
          <button className={btnSec} onClick={() => setModalCartao({})}>{"+ Cartão"}</button>
          <button className={btn} disabled={!cartoes.length} onClick={() => setModalCompra({})}>+ Compra</button>
        </div>
      </div>

      {!cartoes.length && <Vazio texto="Cadastre um cartão para começar." />}

      {cartoes.map((cartao) => {
        const doCartao = compras.filter((c) => c.cartaoId === cartao.id);
        const faturaMes = faturaDoMes(compras, mesAtual, cartao.id);
        const aindaDevo = doCartao.reduce((s, c) => {
          const paga = Math.max(0, indice(mesAtual) - indice({ ano: c.ano, mes: c.mes }) + 1);
          const restam = Math.max(0, c.parcelas - paga);
          return s + restam * (c.valorTotal / c.parcelas);
        }, 0);
        const expandido = aberto === cartao.id;

        return (
          <div key={cartao.id} className="bg-neutral-900/60 backdrop-blur-md border border-neutral-800/60 rounded-xl overflow-hidden">
            <div className="p-4">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="text-sm font-medium text-neutral-100">{cartao.nome}</div>
                  <div className="text-xs text-neutral-500">{doCartao.length} compra(s)</div>
                </div>
                <div className="flex gap-2 text-neutral-500">
                  <button type="button" onClick={() => setModalCartao(cartao)} className="p-1.5 rounded-full text-neutral-500 hover:text-white hover:bg-white/10 transition-colors" title="Editar"><IconEdit className="w-3.5 h-3.5" /></button>
                  <button onClick={() => excluirCartao(cartao.id)} className="hover:text-red-400">{"×"}</button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <div className="text-xs text-neutral-500">Fatura deste mês</div>
                  <div className="text-base font-semibold text-white">{brl(faturaMes)}</div>
                </div>
                <div>
                  <div className="text-xs text-neutral-500">Ainda a pagar</div>
                  <div className="text-base font-semibold text-neutral-200">{brl(aindaDevo)}</div>
                </div>
                <div>
                  <div className="text-xs text-neutral-500">Limite</div>
                  {cartao.limite > 0 ? (
                    <div className="text-base font-semibold text-neutral-200">{brl(cartao.limite)}</div>
                  ) : (
                    <button className="text-xs text-neutral-500 underline hover:text-neutral-300" onClick={() => setModalCartao(cartao)}>
                      Definir limite
                    </button>
                  )}
                </div>
                <div>
                  <div className="text-xs text-neutral-500">Disponível</div>
                  <div className={`text-base font-semibold ${cartao.limite > 0 && cartao.limite - aindaDevo < 0 ? "text-red-400" : "text-neutral-200"}`}>
                    {cartao.limite > 0 ? brl(cartao.limite - aindaDevo) : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-neutral-500">Vencimento</div>
                  {cartao.vencimento ? (
                    <div className="text-base font-semibold text-neutral-200">Dia {cartao.vencimento}</div>
                  ) : (
                    <button className="text-xs text-neutral-500 underline hover:text-neutral-300" onClick={() => setModalCartao(cartao)}>
                      Definir dia
                    </button>
                  )}
                </div>
              </div>

              <button className="text-xs text-neutral-400 hover:text-neutral-200"
                onClick={() => setAberto(expandido ? null : cartao.id)}>
                {expandido ? "Ocultar compras" : "Ver compras"}
              </button>
            </div>

            {expandido && (
              <div className="border-t border-neutral-800 divide-y divide-neutral-800">
                {!doCartao.length && <div className="px-4 py-3 text-sm text-neutral-500">Nenhuma compra.</div>}
                {doCartao.map((c) => {
                  const { fim, valorParcela } = periodoCompra(c);
                  const atual = indice(mesAtual) - indice({ ano: c.ano, mes: c.mes }) + 1;
                  const pagas = Math.min(c.parcelas, Math.max(0, atual));
                  const quitada = compraQuitada(c, mesAtual);
                  return (
                    <div key={c.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-3 mb-1.5">
                        <div className="min-w-0">
                          <div className="text-sm text-neutral-100 truncate">{c.descricao}</div>
                          <div className="text-xs text-neutral-500 flex items-center gap-1.5">
                            <Ponto cor={COR_CATEGORIA[c.categoria]} />{c.categoria}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm text-neutral-100">{c.parcelas}x {brl(valorParcela)}</div>
                          <div className="text-xs text-neutral-500">total {brl(c.valorTotal)}</div>
                        </div>
                        <div className="flex gap-1.5 shrink-0 text-neutral-500">
                          <button type="button" onClick={() => setModalCompra(c)} className="p-1.5 rounded-full text-neutral-500 hover:text-white hover:bg-white/10 transition-colors" title="Editar"><IconEdit className="w-3.5 h-3.5" /></button>
                          <button onClick={() => setCompras(compras.filter((x) => x.id !== c.id))} className="hover:text-red-400">{"×"}</button>
                        </div>
                      </div>

                      <div className="h-1.5 bg-neutral-800 rounded-full overflow-hidden mb-1.5">
                        <div className={`mc-grow h-full rounded-full ${quitada ? "bg-white" : "bg-neutral-600"}`}
                          style={{ width: `${Math.min(100, (pagas / c.parcelas) * 100)}%` }} />
                      </div>

                      <div className="text-xs text-neutral-500">
                        {quitada ? `Quitada em ${rotulo(fim)}` : `Parcela ${Math.max(1, atual)} de ${c.parcelas} · vai até ${rotulo(fim)}`}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {modalCartao && (
        <ModalCartao
          inicial={modalCartao}
          onFechar={() => setModalCartao(null)}
          onSalvar={(d) => {
            if (modalCartao.id) setCartoes(cartoes.map((c) => (c.id === modalCartao.id ? { ...c, ...d } : c)));
            else setCartoes([...cartoes, { ...d, id: uid() }]);
            setModalCartao(null);
          }}
        />
      )}

      {modalCompra && (
        <ModalCompra
          inicial={modalCompra}
          cartoes={cartoes}
          onFechar={() => setModalCompra(null)}
          onSalvar={(d) => {
            if (modalCompra.id) setCompras(compras.map((c) => (c.id === modalCompra.id ? { ...c, ...d } : c)));
            else setCompras([{ ...d, id: uid() }, ...compras]);
            setModalCompra(null);
          }}
        />
      )}
    </div>
  );
}

function ModalCartao({ inicial, onFechar, onSalvar }) {
  const [nome, setNome] = useState(inicial.nome || "");
  const [limite, setLimite] = useState(inicial.limite != null && inicial.limite !== "" ? String(inicial.limite) : "");
  const [vencimento, setVencimento] = useState(inicial.vencimento != null ? String(inicial.vencimento) : "");
  const valido = nome.trim();
  return (
    <Modal titulo={inicial.id ? "Editar cartão" : "Novo cartão"} onFechar={onFechar}>
      <Campo label="Nome do cartão">
        <input className={input} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="" />
      </Campo>
      <Campo label="Limite do cartão">
        <input className={input} inputMode="decimal" value={limite}
          onChange={(e) => setLimite(e.target.value.replace(/[^0-9.,]/g, ""))} />
      </Campo>
      <Campo label="Dia do vencimento (1 a 31)">
        <input className={input} type="number" min={1} max={31} value={vencimento}
          onChange={(e) => setVencimento(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))} />
      </Campo>
      <div className="flex justify-end gap-2 mt-4 pb-2">
        <button className={btnSec} onClick={onFechar}>Cancelar</button>
        <button className={btn} disabled={!valido}
          onClick={() => {
            const dia = Math.min(31, Math.max(1, parseInt(vencimento, 10) || 0));
            onSalvar({
              nome: nome.trim(),
              limite: parseFloat(String(limite).replace(",", ".")) || 0,
              vencimento: dia || null,
            });
          }}>
          Salvar
        </button>
      </div>
    </Modal>
  );
}

function ModalCompra({ inicial, cartoes, onFechar, onSalvar }) {
  const agora = hoje();
  const [f, setF] = useState({
    cartaoId: inicial.cartaoId || cartoes[0]?.id || "",
    descricao: inicial.descricao || "",
    categoria: inicial.categoria || CATEGORIAS[0],
    valorTotal: inicial.valorTotal ?? "",
    parcelas: inicial.parcelas ?? "1",
    mes: inicial.mes ?? agora.mes,
    ano: inicial.ano ?? agora.ano,
  });
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  const total = parseFloat(String(f.valorTotal).replace(",", ".")) || 0;
  const n = Math.max(1, parseInt(f.parcelas) || 1);
  const fim = somaMes({ ano: f.ano, mes: f.mes }, n - 1);
  const valido = f.descricao.trim() && total > 0 && f.cartaoId;

  return (
    <Modal titulo={inicial.id ? "Editar compra" : "Nova compra no cartão"} onFechar={onFechar}>
      <Campo label="Cartão">
        <select className={input} value={f.cartaoId} onChange={(e) => set("cartaoId", e.target.value)}>
          {cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </Campo>
      <Campo label="Descrição">
        <input className={input} value={f.descricao} onChange={(e) => set("descricao", e.target.value)} placeholder="" />
      </Campo>
      <Campo label="Categoria">
        <select className={input} value={f.categoria} onChange={(e) => set("categoria", e.target.value)}>
          {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Valor total">
          <input className={input} value={f.valorTotal} placeholder=""
            onChange={(e) => set("valorTotal", e.target.value.replace(/[^0-9.,]/g, ""))} />
        </Campo>
        <Campo label="Parcelas">
          <input className={input} type="number" min="1" value={f.parcelas} onChange={(e) => set("parcelas", e.target.value)} />
        </Campo>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Primeira parcela (mês)">
          <select className={input} value={f.mes} onChange={(e) => set("mes", Number(e.target.value))}>
            {MESES_LONGOS.map((m, i) => <option key={m} value={i}>{m}</option>)}
          </select>
        </Campo>
        <Campo label="Ano">
          <input className={input} type="number" value={f.ano} onChange={(e) => set("ano", Number(e.target.value))} />
        </Campo>
      </div>
      {total > 0 && (
        <div className="bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2.5 text-xs text-neutral-400 space-y-1">
          <div>{n}x de <span className="text-white font-medium">{brl(total / n)}</span></div>
          <div>De {rotulo({ ano: f.ano, mes: f.mes })} até <span className="text-neutral-200">{rotulo(fim)}</span></div>
        </div>
      )}
      <div className="flex justify-end gap-2 mt-4">
        <button className={btnSec} onClick={onFechar}>Cancelar</button>
        <button className={btn} disabled={!valido} onClick={() => onSalvar({ ...f, valorTotal: total, parcelas: n })}>Salvar</button>
      </div>
    </Modal>
  );
}

/* ---------------- tela: Gastos (fixos + variáveis) ---------------- */

function Gastos({ gastos, setGastos }) {
  const [modal, setModal] = useState(null);
  const [filtro, setFiltro] = useState("todos");
  const mesAtual = hoje();

  const lista = gastos.filter((g) => filtro === "todos" || (filtro === "fixo" ? g.tipo === "Fixo" : g.tipo === "Variável"));
  const totalMes = gastos.reduce((s, g) => s + valorNoMes(g, mesAtual), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white/80">Gastos</h2>
          <p className="text-sm text-neutral-500">Fora do cartão · {brl(totalMes)} este mês</p>
        </div>
        <button className={btn} onClick={() => setModal({})}>+ Gasto</button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto">
        <button className={chip(filtro === "todos")} onClick={() => setFiltro("todos")}>Todos</button>
        <button className={chip(filtro === "fixo")} onClick={() => setFiltro("fixo")}>Fixos</button>
        <button className={chip(filtro === "variavel")} onClick={() => setFiltro("variavel")}>{"Variáveis"}</button>
      </div>

      {!lista.length ? <Vazio texto="Nada aqui ainda." /> : (
        <div className="bg-neutral-900/60 backdrop-blur-md border border-neutral-800/60 rounded-xl divide-y divide-neutral-800">
          {lista.map((g) => (
            <div key={g.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <div className="text-sm text-neutral-100 truncate">{g.descricao}</div>
                <div className="text-xs text-neutral-500 flex items-center gap-1.5 mt-0.5">
                  <Ponto cor={COR_CATEGORIA[g.categoria]} />
                  {g.categoria} · {g.tipo}
                  {g.recorrente ? ` · todo dia ${g.dia}` : ` · ${rotulo({ ano: g.ano, mes: g.mes })}`}
                </div>
              </div>
              <div className="text-sm text-neutral-100">{brl(g.valor)}</div>
              <button type="button" onClick={() => setModal(g)} className="p-1.5 rounded-full text-neutral-500 hover:text-white hover:bg-white/10 transition-colors" title="Editar"><IconEdit className="w-3.5 h-3.5" /></button>
              <button onClick={() => setGastos(gastos.filter((x) => x.id !== g.id))} className="text-neutral-600 hover:text-red-400">{"×"}</button>
            </div>
          ))}
        </div>
      )}

      {modal !== null && (
        <ModalGasto
          inicial={modal}
          onFechar={() => setModal(null)}
          onSalvar={(d) => {
            if (modal.id) setGastos(gastos.map((g) => (g.id === modal.id ? { ...g, ...d } : g)));
            else setGastos([{ ...d, id: uid() }, ...gastos]);
            setModal(null);
          }}
        />
      )}
    </div>
  );
}

function ModalGasto({ inicial, onFechar, onSalvar }) {
  const agora = hoje();
  const [f, setF] = useState({
    descricao: inicial.descricao || "",
    valor: inicial.valor ?? "",
    categoria: inicial.categoria || CATEGORIAS[0],
    tipo: inicial.tipo || "Fixo",
    recorrente: inicial.recorrente ?? (inicial.tipo ? inicial.recorrente : true),
    dia: inicial.dia || 10,
    mes: inicial.mes ?? agora.mes,
    ano: inicial.ano ?? agora.ano,
    inicioMes: inicial.inicioMes ?? inicial.mes ?? agora.mes,
    inicioAno: inicial.inicioAno ?? inicial.ano ?? agora.ano,
    fimMes: inicial.fimMes ?? null,
    fimAno: inicial.fimAno ?? null,
    temFim: inicial.fimAno != null && inicial.fimMes != null,
  });
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const total = parseFloat(String(f.valor).replace(",", ".")) || 0;
  const valido = f.descricao.trim() && total > 0;

  return (
    <Modal titulo={inicial.id ? "Editar gasto" : "Novo gasto"} onFechar={onFechar}>
      <Campo label="Descrição">
        <input className={input} value={f.descricao} onChange={(e) => set("descricao", e.target.value)} placeholder="" />
      </Campo>
      <Campo label="Valor">
        <input className={input} value={f.valor} placeholder="" onChange={(e) => set("valor", e.target.value.replace(/[^0-9.,]/g, ""))} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Categoria">
          <select className={input} value={f.categoria} onChange={(e) => set("categoria", e.target.value)}>
            {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Campo>
        <Campo label="Tipo">
          <select className={input} value={f.tipo} onChange={(e) => set("tipo", e.target.value)}>
            <option value="Fixo">Fixo</option>
            <option value={"Variável"}>{"Variável"}</option>
          </select>
        </Campo>
      </div>
      <CampoQuando f={f} set={set} />
      <div className="flex justify-end gap-2 mt-4">
        <button className={btnSec} onClick={onFechar}>Cancelar</button>
        <button className={btn} disabled={!valido} onClick={() => onSalvar(normalizarRecorrencia({ ...f, valor: total }))}>Salvar</button>
      </div>
    </Modal>
  );
}

/* ---------------- tela: Entradas ---------------- */

function Entradas({ entradas, setEntradas }) {
  const mesAtual = hoje();
  const [modal, setModal] = useState(null);
  const totalMes = entradas.reduce((s, e) => s + valorNoMes(e, mesAtual), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white/80">Entradas</h2>
          <p className="text-sm text-neutral-500">{brl(totalMes)} este mês</p>
        </div>
        <button className={btn} onClick={() => setModal({})}>+ Entrada</button>
      </div>

      {!entradas.length ? <Vazio texto="Nenhuma entrada cadastrada." /> : (
        <div className="bg-neutral-900/60 backdrop-blur-md border border-neutral-800/60 rounded-xl divide-y divide-neutral-800">
          {entradas.map((e) => (
            <div key={e.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <div className="text-sm text-neutral-100 truncate">{e.descricao}</div>
                <div className="text-xs text-neutral-500 mt-0.5">
                  {e.categoria}{e.recorrente ? ` · todo dia ${e.dia}` : ` · ${rotulo({ ano: e.ano, mes: e.mes })}`}
                </div>
              </div>
              <div className="text-sm font-medium text-white">{brl(e.valor)}</div>
              <button type="button" onClick={() => setModal(e)} className="p-1.5 rounded-full text-neutral-500 hover:text-white hover:bg-white/10 transition-colors" title="Editar"><IconEdit className="w-3.5 h-3.5" /></button>
              <button onClick={() => setEntradas(entradas.filter((x) => x.id !== e.id))} className="text-neutral-600 hover:text-red-400">{"×"}</button>
            </div>
          ))}
        </div>
      )}

      {modal !== null && (
        <ModalEntrada
          inicial={modal}
          onFechar={() => setModal(null)}
          onSalvar={(d) => {
            if (modal.id) setEntradas(entradas.map((e) => (e.id === modal.id ? { ...e, ...d } : e)));
            else setEntradas([{ ...d, id: uid() }, ...entradas]);
            setModal(null);
          }}
        />
      )}
    </div>
  );
}

function ModalEntrada({ inicial, onFechar, onSalvar }) {
  const agora = hoje();
  const [f, setF] = useState({
    descricao: inicial.descricao || "",
    valor: inicial.valor ?? "",
    categoria: inicial.categoria || CAT_ENTRADA[0],
    recorrente: inicial.recorrente ?? true,
    dia: inicial.dia || 5,
    mes: inicial.mes ?? agora.mes,
    ano: inicial.ano ?? agora.ano,
    inicioMes: inicial.inicioMes ?? inicial.mes ?? agora.mes,
    inicioAno: inicial.inicioAno ?? inicial.ano ?? agora.ano,
    fimMes: inicial.fimMes ?? null,
    fimAno: inicial.fimAno ?? null,
    temFim: inicial.fimAno != null && inicial.fimMes != null,
  });
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const total = parseFloat(String(f.valor).replace(",", ".")) || 0;
  const valido = f.descricao.trim() && total > 0;

  return (
    <Modal titulo={inicial.id ? "Editar entrada" : "Nova entrada"} onFechar={onFechar}>
      <Campo label="Descrição">
        <input className={input} value={f.descricao} onChange={(e) => set("descricao", e.target.value)} placeholder="" />
      </Campo>
      <Campo label="Valor">
        <input className={input} value={f.valor} placeholder="" onChange={(e) => set("valor", e.target.value.replace(/[^0-9.,]/g, ""))} />
      </Campo>
      <Campo label="Categoria">
        <select className={input} value={f.categoria} onChange={(e) => set("categoria", e.target.value)}>
          {CAT_ENTRADA.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </Campo>
      <CampoQuando f={f} set={set} />
      <div className="flex justify-end gap-2 mt-4">
        <button className={btnSec} onClick={onFechar}>Cancelar</button>
        <button className={btn} disabled={!valido} onClick={() => onSalvar(normalizarRecorrencia({ ...f, valor: total }))}>Salvar</button>
      </div>
    </Modal>
  );
}

/* ---------------- lançamento rápido (IA) ---------------- */

/* ---------------- tela: Comprovantes (Caixa de Entrada) ---------------- */

function ThumbComprovante({ item }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!item.blob) return;
    const u = URL.createObjectURL(item.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);
  const isPdf = (item.tipo || "").includes("pdf");
  if (isPdf) {
    return (
      <div className="w-14 h-14 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center shrink-0 text-[10px] text-neutral-300 font-medium">
        PDF
      </div>
    );
  }
  return (
    <div className="w-14 h-14 rounded-xl overflow-hidden border border-white/10 bg-white/5 shrink-0">
      {url && <img src={url} alt="" className="w-full h-full object-cover" />}
    </div>
  );
}

function Comprovantes({ aoRevisar, notificar }) {
  const [itens, setItens] = useState(null);
  const [analisando, setAnalisando] = useState(null); // id em analise

  const recarregar = async () => {
    try {
      const lista = await listarComprovantes();
      setItens(lista);
    } catch (e) {
      setItens([]);
    }
  };

  useEffect(() => { recarregar(); }, []);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await adicionarComprovante(file, file.name);
    recarregar();
  };

  const analisarIA = async (item) => {
    setAnalisando(item.id);
    try {
      const fd = new FormData();
      fd.append("arquivo", item.blob, item.nome || "comprovante");
      const resp = await fetch("/api/ler-comprovante", { method: "POST", body: fd });
      if (!resp.ok) {
        const msg = await resp.text().catch(() => "");
        throw new Error(msg || `Falha (${resp.status})`);
      }
      const dados = await resp.json();
      const texto = String(dados.texto || "").trim();
      if (!texto) throw new Error("IA nao retornou leitura.");
      await atualizarComprovante(item.id, { status: "analisado", textoIA: texto, erroIA: null });
      notificar?.("Comprovante analisado.");
    } catch (e) {
      await atualizarComprovante(item.id, {
        erroIA: "Leitura por IA indisponivel. Verifique se a chave de API foi configurada no Vercel.",
      });
      notificar?.("Nao foi possivel analisar com IA.");
    } finally {
      setAnalisando(null);
      recarregar();
    }
  };

  const excluir = async (item) => {
    if (!confirm("Excluir este comprovante?")) return;
    await removerComprovante(item.id);
    recarregar();
  };

  const limparLancados = async () => {
    const n = await removerLancados();
    if (n) notificar?.(`${n} comprovante(s) removido(s).`);
    recarregar();
  };

  if (itens === null) return <Vazio texto="Carregando..." />;

  const pendentes = itens.filter((i) => i.status !== "lancado");
  const lancados = itens.filter((i) => i.status === "lancado");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white">Caixa de entrada</h2>
          <p className="text-sm text-neutral-400">Comprovantes guardados para lancar depois</p>
        </div>
        <label className={btn + " cursor-pointer"}>
          + Comprovante
          <input type="file" accept="image/*,application/pdf,.pdf" className="hidden" onChange={onFile} />
        </label>
      </div>

      {!pendentes.length ? (
        <Vazio texto="Nada por aqui. Envie um print, foto ou PDF do comprovante." />
      ) : (
        <div className={glass + " divide-y divide-white/10 overflow-hidden"}>
          {pendentes.map((item) => (
            <div key={item.id} className="flex items-center gap-3 px-4 py-3">
              <ThumbComprovante item={item} />
              <div className="min-w-0 flex-1">
                <div className="text-sm text-neutral-100 truncate">{item.nome}</div>
                <div className="text-[11px] text-neutral-500">
                  {new Date(item.criadoEm).toLocaleDateString("pt-BR")}
                  {item.status === "analisado" ? " · lido pela IA" : ""}
                  {item.erroIA ? " · erro na IA" : ""}
                </div>
              </div>
              <div className="flex flex-col gap-1.5 shrink-0 items-end">
                <button
                  type="button"
                  className={btnSec + " text-xs px-3 py-1.5"}
                  disabled={analisando === item.id}
                  onClick={() => analisarIA(item)}
                >
                  {analisando === item.id ? "Analisando..." : item.status === "analisado" ? "Analisar de novo" : "Analisar com IA"}
                </button>
                <div className="flex gap-1.5">
                  <button type="button" className={btn + " text-xs px-3 py-1.5"} onClick={() => aoRevisar(item)}>
                    Revisar
                  </button>
                  <button type="button" className="text-neutral-500 hover:text-red-400 text-xs px-2" onClick={() => excluir(item)}>
                    {"\u00d7"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {lancados.length > 0 && (
        <div className="bg-neutral-900/50 backdrop-blur-xl border border-white/10 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="text-sm text-neutral-300">{lancados.length} ja lancado(s)</div>
          <button className={btnSec} onClick={limparLancados}>Limpar</button>
        </div>
      )}

      <p className="text-xs text-neutral-600">
        Comprovantes ficam guardados neste aparelho ate voce lancar ou excluir. A leitura por IA depende de uma chave de API configurada no servidor.
      </p>
    </div>
  );
}

// parseQuickAdd importado de ./ocrHelpers (sem fetch)

function ModalRapido({ entradas, setEntradas, gastos, setGastos, cartoes, compras, setCompras, onFechar, onLancado, notificar, arquivoInicial, textoInicial }) {
  const [texto, setTexto] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [ocrProgresso, setOcrProgresso] = useState(null);
  const [preview, setPreview] = useState(null);
  const [erro, setErro] = useState("");
  const [rascunho, setRascunho] = useState(null); // revisao antes de salvar
  const [listaRascunhos, setListaRascunhos] = useState(null); // extrato com varios itens
  const agora = hoje();

  const processarTexto = async (txt) => {
    const t = String(txt || "").trim();
    if (!t) return;
    setErro("");
    setRascunho(null);
    setTexto(t);
    await montarRascunho(t);
  };

  const processarImagem = async (fileOrBlob, textHint) => {
    if (!fileOrBlob) return;
    setErro("");
    setCarregando(true);
    setOcrProgresso(0);
    setRascunho(null);
    const type = (fileOrBlob.type || "").toLowerCase();
    const name = (fileOrBlob.name || "").toLowerCase();
    const isPdf = type.includes("pdf") || name.endsWith(".pdf");

    try {
      if (isPdf) {
        setPreview(null);
        setOcrProgresso(null);
        if (textHint && String(textHint).trim().length > 3) {
          await processarTexto(textHint);
          return;
        }
        setErro("Recebi um PDF. O reconhecimento automatico funciona melhor com print (imagem). Voce pode colar o texto do comprovante abaixo.");
        return;
      }

      setPreview(URL.createObjectURL(fileOrBlob));
      const extraido = await ocrImagem(fileOrBlob, setOcrProgresso);
      if (!extraido) {
        if (textHint && String(textHint).trim().length > 3) {
          setOcrProgresso(null);
          await processarTexto(textHint);
          return;
        }
        setErro("Nao consegui ler texto na imagem. Tente um print mais nitido.");
        setOcrProgresso(null);
        return;
      }
      setTexto(extraido);
      setOcrProgresso(null);
      await montarRascunho(extraido);
    } catch (e) {
      if (textHint && String(textHint).trim().length > 3) {
        setOcrProgresso(null);
        await processarTexto(textHint);
        return;
      }
      setErro(e.message || "Falha no OCR");
      setOcrProgresso(null);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (arquivoInicial) {
        const f = arquivoInicial.file || arquivoInicial;
        if (!cancelled) await processarImagem(f, arquivoInicial.textHint);
      } else if (textoInicial) {
        if (!cancelled) await processarTexto(textoInicial);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arquivoInicial, textoInicial]);

  const onFile = (e) => {
    const file = e.target.files?.[0];
    if (file) processarImagem(file);
    e.target.value = "";
  };

  const sugerirCartao = (banco, finalDigitos) => {
    if (!cartoes.length) return "";
    const b = String(banco || "").toLowerCase();
    const fin = String(finalDigitos || "").trim();
    const score = (card) => {
      const n = String(card.nome || "").toLowerCase();
      let s = 0;
      if (fin && n.includes(fin)) s += 15;
      if (b && n.includes(b)) s += 5;
      if ((b === "bb" || b === "brasil") && (n.includes("brasil") || n.includes("facil") || n.includes("banco"))) s += 10;
      if ((b === "nu" || b === "nubank") && (n.includes("nubank") || n === "nu")) s += 10;
      if (b && b !== "nu" && b !== "nubank" && (n.includes("nubank") || n === "nu")) s -= 5;
      return s;
    };
    let best = null, bestS = 0;
    for (const card of cartoes) {
      const sc = score(card);
      if (sc > bestS) { bestS = sc; best = card; }
    }
    if (best && bestS > 0) return best.id;
    if (cartoes.length === 1) return cartoes[0].id;
    if (b === "bb" || b === "brasil") {
      const c = cartoes.find((x) => /brasil|facil|banco/i.test(x.nome));
      if (c) return c.id;
    }
    return "";
  };

  const itemParaRascunho = (p, opts = {}) => {
    const parcelas = Math.max(1, parseInt(p.parcelas, 10) || 1);
    const valorParcela = Number(p.valor) || 0;
    let forma = "credito";
    if (p.tipo === "entrada") forma = "entrada";
    else if (p.tipo === "gasto") forma = "debito";
    else if (p.tipo === "compraCartao") forma = "credito";
    if (opts.singlePix) forma = "pix";
    if (opts.singleDebito) forma = "debito";
    return {
      descricao: p.descricao || "",
      valor: valorParcela ? String(valorParcela).replace(".", ",") : "",
      forma,
      cartaoId: sugerirCartao(p.banco, p.cartaoFinal) || (cartoes[0]?.id || ""),
      parcelas,
      ano: p.ano != null ? p.ano : agora.ano,
      mes: p.mes != null ? p.mes : agora.mes,
      categoria: CATEGORIAS.includes(p.categoria) ? p.categoria : "Outros",
      categoriaEntrada: CAT_ENTRADA.includes(p.categoria) ? p.categoria : "Outros",
      tipoGasto: p.tipoGasto === "Fixo" ? "Fixo" : "Variavel",
      marcado: true,
    };
  };

  const montarRascunho = async (txt) => {
    const lista = await parseQuickAdd(txt.trim());
    if (!lista.length) {
      setErro("Nao identifiquei valor. Ajuste o texto ou preencha manualmente.");
      setListaRascunhos(null);
      setRascunho({
        descricao: "",
        valor: "",
        forma: "credito",
        cartaoId: cartoes[0]?.id || "",
        parcelas: 1,
        ano: agora.ano,
        mes: agora.mes,
        categoria: "Outros",
        tipoGasto: "Variavel",
      });
      return;
    }

    const low = String(txt || "").toLowerCase();
    if (lista.length >= 2) {
      setRascunho(null);
      setListaRascunhos(lista.map((p) => itemParaRascunho(p)));
      setErro("");
      return;
    }

    const p = lista[0];
    const opts = {};
    if (/\bpix\b/.test(low) && p.tipo !== "compraCartao") opts.singlePix = true;
    if (/d[eé]bito/.test(low) && !/cr[eé]dito/.test(low)) opts.singleDebito = true;
    if (/cr[eé]dito|fatura|nubank|cart[aã]o|\d+\s*x/.test(low) && p.tipo !== "entrada") {
      // forma credito via tipo
    }
    setListaRascunhos(null);
    setRascunho(itemParaRascunho(p, opts));
    setErro("");
  };

  const analisar = async () => {
    if (!texto.trim() || carregando) return;
    setCarregando(true);
    setErro("");
    try {
      await montarRascunho(texto);
    } catch (e) {
      setErro(e.message || "Falha ao analisar");
    } finally {
      setCarregando(false);
    }
  };

  const parseValor = (s) => {
    let raw = String(s || "").trim().replace(/r\$/i, "").trim();
    if (raw.includes(",") && raw.includes(".")) raw = raw.replace(/\./g, "").replace(",", ".");
    else if (raw.includes(",")) raw = raw.replace(",", ".");
    return parseFloat(raw) || 0;
  };

  const confirmar = () => {
    if (!rascunho) return;
    const valor = parseValor(rascunho.valor);
    if (valor <= 0) {
      setErro("Informe um valor valido.");
      return;
    }
    const desc = (rascunho.descricao || "Lancamento").slice(0, 60);
    const ano = Number(rascunho.ano) || agora.ano;
    const mes = Number(rascunho.mes);
    const mesOk = mes >= 0 && mes <= 11 ? mes : agora.mes;

    if (rascunho.forma === "entrada") {
      setEntradas([...entradas, {
        id: uid(), descricao: desc, valor,
        categoria: CAT_ENTRADA.includes(rascunho.categoriaEntrada) ? rascunho.categoriaEntrada : "Outros",
        recorrente: false, dia: 5, ano, mes: mesOk,
      }]);
      notificar("Entrada adicionada.");
    } else if (rascunho.forma === "credito") {
      if (!cartoes.length) {
        setErro("Cadastre um cartao em Cartoes antes.");
        return;
      }
      if (!rascunho.cartaoId) {
        setErro("Escolha o cartao.");
        return;
      }
      const parcelas = Math.max(1, parseInt(rascunho.parcelas, 10) || 1);
      const valorTotal = parcelas > 1 ? valor * parcelas : valor;
      setCompras([...compras, {
        id: uid(),
        cartaoId: rascunho.cartaoId,
        descricao: desc,
        categoria: CATEGORIAS.includes(rascunho.categoria) ? rascunho.categoria : "Outros",
        valorTotal,
        parcelas,
        ano,
        mes: mesOk,
      }]);
      notificar(parcelas > 1 ? `Compra ${parcelas}x no cartao.` : "Compra no cartao adicionada.");
    } else {
      // debito, pix, dinheiro -> gasto variavel
      const sufixo = rascunho.forma === "pix" ? " (PIX)" : rascunho.forma === "debito" ? " (debito)" : rascunho.forma === "dinheiro" ? " (dinheiro)" : "";
      setGastos([...gastos, {
        id: uid(),
        descricao: desc + (desc.includes("(PIX)") || desc.includes("debito") ? "" : sufixo),
        valor,
        categoria: CATEGORIAS.includes(rascunho.categoria) ? rascunho.categoria : "Outros",
        tipo: "Variável",
        recorrente: false,
        dia: 10,
        ano,
        mes: mesOk,
      }]);
      notificar("Gasto adicionado.");
    }
    onLancado?.();
    onFechar();
  };

  const confirmarLista = () => {
    if (!listaRascunhos || !listaRascunhos.length) return;
    const escolhidos = listaRascunhos.filter((x) => x.marcado);
    if (!escolhidos.length) {
      setErro("Marque pelo menos um item.");
      return;
    }
    if (escolhidos.some((x) => x.forma === "credito") && !cartoes.length) {
      setErro("Cadastre um cartao em Cartoes antes.");
      return;
    }
    let novasCompras = [...compras];
    let novosGastos = [...gastos];
    let nC = 0, nG = 0;
    for (const item of escolhidos) {
      const valor = parseValor(item.valor);
      if (valor <= 0) continue;
      const desc = (item.descricao || "Lancamento").slice(0, 60);
      const ano = Number(item.ano) || agora.ano;
      const mes = Number(item.mes);
      const mesOk = mes >= 0 && mes <= 11 ? mes : agora.mes;
      if (item.forma === "credito") {
        const cartaoId = item.cartaoId || cartoes[0]?.id;
        if (!cartaoId) continue;
        const parcelas = Math.max(1, parseInt(item.parcelas, 10) || 1);
        const valorTotal = parcelas > 1 ? valor * parcelas : valor;
        novasCompras.push({
          id: uid(),
          cartaoId,
          descricao: desc,
          categoria: CATEGORIAS.includes(item.categoria) ? item.categoria : "Outros",
          valorTotal,
          parcelas,
          ano,
          mes: mesOk,
        });
        nC++;
      } else {
        novosGastos.push({
          id: uid(),
          descricao: desc,
          valor,
          categoria: CATEGORIAS.includes(item.categoria) ? item.categoria : "Outros",
          tipo: "Variável",
          recorrente: false,
          dia: item.dia || 10,
          ano,
          mes: mesOk,
        });
        nG++;
      }
    }
    if (nC) setCompras(novasCompras);
    if (nG) setGastos(novosGastos);
    notificar(`${nC + nG} lancamento(s) adicionados.`);
    onLancado?.();
    onFechar();
  };

  const setR = (campo, valor) => setRascunho((r) => r ? { ...r, [campo]: valor } : r);

  return (
    <Modal titulo="" onFechar={onFechar} hideHeader>
      {/* chip OCR */}
      {ocrProgresso != null && (
        <div className="flex justify-center mb-3">
          <span className="text-[11px] px-3 py-1 rounded-full bg-white/10 border border-white/15 text-neutral-300 backdrop-blur-md">
            OCR {ocrProgresso}%
          </span>
        </div>
      )}
      {ocrProgresso == null && preview && (
        <div className="flex justify-center mb-3">
          <span className="text-[11px] px-3 py-1 rounded-full bg-white/10 border border-white/15 text-neutral-300 backdrop-blur-md">
            OCR pronto
          </span>
        </div>
      )}

      {/* painel principal glass */}
      <div className="space-y-4">
        <div className="flex items-center justify-between mb-1">
          <span className="text-sm text-neutral-300 font-medium">Lancamento rapido</span>
        </div>

        {/* comprovante */}
        <div className="border border-dashed border-white/15 rounded-2xl p-3 text-center bg-white/[0.03]">
          {preview ? (
            <div className="relative">
              <img src={preview} alt="" className="max-h-24 mx-auto rounded-xl object-contain" />
              <button type="button" className="absolute top-0 right-0 text-neutral-400 hover:text-red-400 text-sm bg-black/50 rounded-full w-6 h-6" onClick={() => setPreview(null)}>×</button>
            </div>
          ) : (
            <div className="py-3 space-y-2">
              <p className="text-[11px] text-neutral-500 text-center px-2 leading-relaxed">
                Recebendo comprovante do banco… a leitura deve começar sozinha em instantes.
              </p>
              <div className="flex gap-2 justify-center">
                <label className={btnSec + " cursor-pointer text-xs"}>
                  Galeria
                  <input type="file" accept="image/*,application/pdf,.pdf" className="hidden" onChange={onFile} />
                </label>
                <label className={btnSec + " cursor-pointer text-xs"}>
                  Camera
                  <input type="file" accept="image/*,application/pdf,.pdf" capture="environment" className="hidden" onChange={onFile} />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Texto bruto do OCR fica oculto apos reconhecer — so formulario limpo */}
        {!rascunho && (
          <>
            <Campo label="">
              <textarea
                className={input + " min-h-[56px] resize-none"}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder=""
              />
            </Campo>
            <button type="button" className={btn + " w-full"} disabled={carregando || !texto.trim()} onClick={analisar}>
              {carregando ? "Analisando..." : "Reconhecer"}
            </button>
          </>
        )}

        {listaRascunhos && (
          <div className="space-y-3">
            <div className="text-sm text-neutral-300">
              Extrato: {listaRascunhos.filter((x) => x.marcado).length}/{listaRascunhos.length} itens
            </div>
            {cartoes.length > 0 && (
              <Campo label="Cartao para os marcados">
                <select
                  className={input}
                  value={listaRascunhos.find((x) => x.marcado)?.cartaoId || cartoes[0]?.id || ""}
                  onChange={(e) => {
                    const id = e.target.value;
                    setListaRascunhos((L) => L.map((x) => ({ ...x, cartaoId: id })));
                  }}
                >
                  {cartoes.map((card) => (
                    <option key={card.id} value={card.id}>{card.nome}</option>
                  ))}
                </select>
              </Campo>
            )}
            <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
              {listaRascunhos.map((item, idx) => (
                <label key={idx} className={`flex items-start gap-2 px-3 py-2 rounded-2xl border cursor-pointer ${item.marcado ? "border-white/20 bg-white/5" : "border-white/5 opacity-50"}`}>
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={!!item.marcado}
                    onChange={() => setListaRascunhos((L) => L.map((x, i) => i === idx ? { ...x, marcado: !x.marcado } : x))}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-neutral-100 truncate">{item.descricao || "—"}</div>
                    <div className="text-[11px] text-neutral-500">
                      {String(item.dia || "").padStart(2, "0")}/{MESES[item.mes] || "?"} · {item.categoria}
                    </div>
                  </div>
                  <div className="text-sm font-medium text-white shrink-0">{brl(parseValor(item.valor))}</div>
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" className={btnSec + " flex-1"} onClick={() => setListaRascunhos((L) => L.map((x) => ({ ...x, marcado: true })))}>Todos</button>
              <button type="button" className={btnSec + " flex-1"} onClick={() => setListaRascunhos((L) => L.map((x) => ({ ...x, marcado: false })))}>Nenhum</button>
            </div>
            <button type="button" className={btn + " w-full"} onClick={confirmarLista}>
              Lancar marcados
            </button>
            <button type="button" className={btnSec + " w-full"} onClick={() => setListaRascunhos(null)}>
              Voltar
            </button>
          </div>
        )}

        {rascunho && (
          <div className="space-y-4">
            <Campo label="Descricao">
              <input className={input} value={rascunho.descricao} onChange={(e) => setR("descricao", e.target.value)} placeholder="" />
            </Campo>

            <div>
              <div className="text-xs text-neutral-500 mb-1">Valor</div>
              <input
                className="w-full bg-transparent border-0 text-3xl font-semibold text-white outline-none tracking-tight"
                inputMode="decimal"
                value={rascunho.valor}
                onChange={(e) => setR("valor", e.target.value)}
                placeholder=""
              />
            </div>

            {rascunho.forma === "credito" && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-neutral-400">Parcelas</span>
                <div className="flex items-center gap-1 bg-white/5 border border-white/10 rounded-full px-1 py-1">
                  <button type="button" className="w-8 h-8 rounded-full text-neutral-300 hover:bg-white/10"
                    onClick={() => setR("parcelas", Math.max(1, (parseInt(rascunho.parcelas, 10) || 1) - 1))}>−</button>
                  <span className="w-8 text-center text-sm text-white font-medium">{rascunho.parcelas}</span>
                  <button type="button" className="w-8 h-8 rounded-full text-neutral-300 hover:bg-white/10"
                    onClick={() => setR("parcelas", Math.min(48, (parseInt(rascunho.parcelas, 10) || 1) + 1))}>+</button>
                </div>
              </div>
            )}

            <div>
              <div className="text-xs text-neutral-500 mb-2">Forma de pagamento</div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "credito", label: "Credito" },
                  { id: "debito", label: "Debito" },
                  { id: "pix", label: "PIX" },
                  { id: "dinheiro", label: "Dinheiro" },
                  { id: "entrada", label: "Entrada" },
                ].map((f) => (
                  <button key={f.id} type="button" className={chip(rascunho.forma === f.id)} onClick={() => setR("forma", f.id)}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {rascunho.forma === "credito" && (
              <Campo label="Cartao">
                {!cartoes.length ? (
                  <p className="text-xs text-red-400">Cadastre um cartao na aba Cartoes.</p>
                ) : (
                  <select className={input} value={rascunho.cartaoId} onChange={(e) => setR("cartaoId", e.target.value)}>
                    <option value=""></option>
                    {cartoes.map((card) => (
                      <option key={card.id} value={card.id}>{card.nome}</option>
                    ))}
                  </select>
                )}
              </Campo>
            )}

            {rascunho.forma === "entrada" ? (
              <Campo label="Categoria">
                <select className={input} value={rascunho.categoriaEntrada} onChange={(e) => setR("categoriaEntrada", e.target.value)}>
                  {CAT_ENTRADA.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </Campo>
            ) : (
              <Campo label="Categoria">
                <select className={input} value={rascunho.categoria} onChange={(e) => setR("categoria", e.target.value)}>
                  {CATEGORIAS.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              </Campo>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Campo label="Mes">
                <select className={input} value={rascunho.mes} onChange={(e) => setR("mes", Number(e.target.value))}>
                  {MESES_LONGOS.map((m, idx) => <option key={m} value={idx}>{m}</option>)}
                </select>
              </Campo>
              <Campo label="Ano">
                <input className={input} type="number" value={rascunho.ano} onChange={(e) => setR("ano", Number(e.target.value))} />
              </Campo>
            </div>

            <button type="button" className={btn + " w-full"} onClick={confirmar}>
              Confirmar lancamento
            </button>
            <button type="button" className={btnSec + " w-full"} onClick={() => setRascunho(null)}>
              Voltar
            </button>
          </div>
        )}

        {erro && <p className="text-xs text-red-400 mt-1">{erro}</p>}
      </div>
    </Modal>
  );
}



/** Botao flutuante arrastavel com icone de caneta */
function FabBotao({ onClick }) {
  const [pos, setPos] = useState(() => {
    try {
      const raw = localStorage.getItem("mc_fab_pos");
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  });
  const dragging = useRef(false);
  const moved = useRef(false);
  const start = useRef({ x: 0, y: 0, left: 0, top: 0 });
  const posRef = useRef(pos);
  const size = 58;
  posRef.current = pos;

  const style = pos
    ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto" }
    : { right: 20, bottom: 88 }; // acima da barra de abas

  const onPointerDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragging.current = true;
    moved.current = false;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    start.current = { x: e.clientX, y: e.clientY, left: rect.left, top: rect.top };
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
  };

  const onPointerMove = (e) => {
    if (!dragging.current) return;
    e.preventDefault();
    const dx = e.clientX - start.current.x;
    const dy = e.clientY - start.current.y;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved.current = true;
    const maxX = window.innerWidth - size - 8;
    const maxY = window.innerHeight - size - 8;
    const nx = Math.max(8, Math.min(maxX, start.current.left + dx));
    const ny = Math.max(8, Math.min(maxY, start.current.top + dy));
    const next = { x: nx, y: ny };
    posRef.current = next;
    setPos(next);
  };

  const onPointerUp = (e) => {
    if (!dragging.current) return;
    e.preventDefault();
    e.stopPropagation();
    dragging.current = false;
    const wasMoved = moved.current;
    if (wasMoved && posRef.current) {
      try { localStorage.setItem("mc_fab_pos", JSON.stringify(posRef.current)); } catch (err) {}
    }
    // delay evita o "ghost click" que fecha o modal na hora
    if (!wasMoved) {
      setTimeout(() => onClick?.(), 30);
    }
  };

  return (
    <button
      type="button"
      title="Lancamento rapido"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
      className="fixed z-40 rounded-full touch-none select-none active:scale-95"
      style={{ width: size, height: size, ...style }}
    >
      <span className="mc-fab-ring" aria-hidden="true" />
      <span className="mc-fab relative flex h-full w-full items-center justify-center rounded-full pointer-events-none overflow-hidden">
        {/* sparkle + plus */}
        <svg viewBox="0 0 48 48" className="h-8 w-8" aria-hidden="true">
          <defs>
            <linearGradient id="mcFabInk" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2a1f0a" />
              <stop offset="100%" stopColor="#1a1408" />
            </linearGradient>
          </defs>
          <path d="M24 10v28M10 24h28" stroke="url(#mcFabInk)" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="36" cy="12" r="1.6" fill="#2a1f0a" opacity="0.55" />
          <circle cx="12" cy="34" r="1.2" fill="#2a1f0a" opacity="0.4" />
        </svg>
      </span>
    </button>
  );
}

export default function App() {
  const [aba, setAba] = useState("inicio");
  const [entradas, setEntradas, p1] = useSalvo("mc_entradas", []);
  const [gastos, setGastos, p2] = useSalvo("mc_gastos", []);
  const [cartoes, setCartoes, p3] = useSalvo("mc_cartoes", []);
  const [compras, setCompras, p4] = useSalvo("mc_compras", []);
  const [rapido, setRapido] = useState(false);
  const [aviso, setAviso] = useState("");
  const [arquivoShare, setArquivoShare] = useState(null);
  const shareAppliedRef = useRef(false);
  const [textoShare, setTextoShare] = useState(null);
  const [comprovanteAtivoId, setComprovanteAtivoId] = useState(null);
  const [perfil, setPerfil] = useSalvo("mc_perfil", { nome: "BANKAI", foto: "", diaSalario: 10, ocultarSaldos: false });
  const [pagamentos, setPagamentos] = useSalvo("mc_pagamentos", {});
  const [orcamentos, setOrcamentos] = useSalvo("mc_orcamentos", {});
  const ocultarSaldos = !!perfil?.ocultarSaldos;
  const setOcultarSaldos = (v) => setPerfil({ ...perfil, ocultarSaldos: !!v });
  const diaSalario = Number(perfil?.diaSalario) || 10;
  const [editPerfil, setEditPerfil] = useState(false);
  const fotoInputRef = useRef(null);

  // evita fechar modal por ghost-click logo apos abrir
  const rapidoLock = useRef(0);
  const abrirRapido = () => {
    rapidoLock.current = Date.now();
    setRapido(true);
  };
  const fecharRapido = () => {
    if (Date.now() - rapidoLock.current < 400) return;
    setRapido(false);
    setArquivoShare(null);
    setTextoShare(null);
    setComprovanteAtivoId(null);
  };

  const abrirComprovanteNoRapido = (item) => {
    setArquivoShare({ kind: "file", file: item.blob, textHint: item.textoIA || undefined });
    setTextoShare(null);
    setComprovanteAtivoId(item.id);
    rapidoLock.current = Date.now();
    setRapido(true);
  };

  
  const [avisoRecorrente, setAvisoRecorrente] = useState(() => {
    try {
      return !localStorage.getItem("mc_aviso_recorrente_v1");
    } catch {
      return false;
    }
  });
  const fecharAvisoRecorrente = () => {
    try {
      localStorage.setItem("mc_aviso_recorrente_v1", "1");
    } catch {}
    setAvisoRecorrente(false);
  };

  const notificar = (msg) => {
    setAviso(msg);
    setTimeout(() => setAviso(""), 2600);
  };

  useEffect(() => {
    let cancelled = false;

    const limparQuery = () => {
      if (!window.history.replaceState) return;
      const u = new URL(window.location.href);
      if (!u.searchParams.has("share") && !u.searchParams.has("shareError")) return;
      u.searchParams.delete("share");
      u.searchParams.delete("shareError");
      window.history.replaceState({}, "", u.pathname + u.search);
    };

    const normalizarArquivo = async (maybeFile) => {
      if (!maybeFile) return null;
      if (typeof maybeFile.getFile === "function") {
        try {
          return await maybeFile.getFile();
        } catch {
          return null;
        }
      }
      return maybeFile;
    };

    const aplicarPayload = async (payload) => {
      if (!payload) return false;
      if (payload.kind === "text") {
        setTextoShare(payload.text);
        setArquivoShare(null);
      } else if (payload.kind === "file") {
        const file = await normalizarArquivo(payload.file || payload);
        if (!file) return false;
        setArquivoShare({ kind: "file", file, textHint: payload.textHint });
        setTextoShare(null);
      } else {
        return false;
      }
      rapidoLock.current = Date.now();
      setRapido(true);
      limparQuery();
      return true;
    };

    const offShare = onCompartilhamento((payload) => {
      aplicarPayload(payload);
    });

    const tentarShare = async () => {
      const payload = await consumirCompartilhamento();
      if (cancelled) return false;
      if (payload) return aplicarPayload(payload);
      return false;
    };

    (async () => {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get("share") === "1" || qs.get("shareError") === "1") {
        rapidoLock.current = Date.now();
        setRapido(true);
      }
      const ok = await tentarShare();
      if (!ok && (qs.get("share") === "1" || qs.get("shareError") === "1")) {
        // segunda tentativa após 1s (SW lento)
        await new Promise((r) => setTimeout(r, 1000));
        if (cancelled) return;
        const ok2 = await tentarShare();
        if (!ok2) {
          notificar("Não recebi a imagem do banco. Use Galeria e escolha o print.");
        }
      }
    })();

    const onMsg = () => { tentarShare(); };
    window.addEventListener("meu-caixa-share-received", onMsg);

    try {
      if ("launchQueue" in window && window.launchQueue && typeof window.launchQueue.setConsumer === "function") {
        window.launchQueue.setConsumer(async (params) => {
          const files = params.files || [];
          if (!files.length || cancelled) return;
          const file = await normalizarArquivo(files[0]);
          if (file) await aplicarPayload({ kind: "file", file });
        });
      }
    } catch (e) {}

    return () => {
      cancelled = true;
      try { offShare(); } catch {}
      window.removeEventListener("meu-caixa-share-received", onMsg);
    };
  }, []);

  useEffect(() => {
    document.title = (perfil?.nome || "BANKAI") + " · Caixa";
  }, [perfil?.nome]);

  if (!(p1 && p2 && p3 && p4)) return null;

  return (
    <div className="min-h-screen text-[#f3efe6] relative">
      <div className="mc-bg" aria-hidden="true" />
      <div className="mc-noise" aria-hidden="true" />

      <div className="max-w-2xl mx-auto px-4 pb-28 pt-2 relative z-10">
        <div className="mb-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setEditPerfil(true)}
            className="w-14 h-14 rounded-full overflow-hidden border border-white/20 bg-white/10 shrink-0 shadow-lg"
            title="Editar perfil"
          >
            {perfil.foto ? (
              <img src={perfil.foto} alt="" className="w-full h-full object-cover" />
            ) : (
              <img src={bankaiAvatar} alt="" className="w-full h-full object-cover" />
            )}
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-xs text-neutral-400">Ola,</div>
            <button type="button" onClick={() => setEditPerfil(true)} className="text-left">
              <div className="text-xl font-semibold text-white truncate tracking-wide">{perfil.nome || "BANKAI"}</div>
            </button>
          </div>
        </div>

        {/* abas no rodape */}


        <div key={aba} className="mc-tab-in">
          
        {avisoRecorrente && (
          <div className="mx-4 mt-3 mb-1 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-neutral-300">
            <p className="leading-relaxed">
              Gastos e entradas recorrentes agora contam a partir do mês em que foram criados.
              Você pode ajustar o &quot;a partir de&quot; ao editar o lançamento.
            </p>
            <button type="button" className={btnSec + " mt-2 !py-1.5"} onClick={fecharAvisoRecorrente}>
              Entendi
            </button>
          </div>
        )}
{aba === "inicio" && (
          <Inicio entradas={entradas} gastos={gastos} setGastos={setGastos} cartoes={cartoes}
            compras={compras} setCompras={setCompras} irPara={setAba} notificar={notificar}
            ocultarSaldos={ocultarSaldos} setOcultarSaldos={setOcultarSaldos}
            diaSalario={diaSalario} pagamentos={pagamentos} setPagamentos={setPagamentos} />
        )}
          {aba === "entradas" && <Entradas entradas={entradas} setEntradas={setEntradas} />}
          {aba === "gastos" && <Gastos gastos={gastos} setGastos={setGastos} />}
          {aba === "cartoes" && <Cartoes cartoes={cartoes} setCartoes={setCartoes} compras={compras} setCompras={setCompras} />}
          {aba === "monitoramento" && <Monitoramento entradas={entradas} gastos={gastos} compras={compras} cartoes={cartoes} ocultarSaldos={ocultarSaldos} orcamentos={orcamentos} setOrcamentos={setOrcamentos} />}
          {aba === "comprovantes" && <Comprovantes aoRevisar={abrirComprovanteNoRapido} notificar={notificar} />}
        </div>
      </div>

      <FabBotao onClick={abrirRapido} />

      {rapido && (
        <ModalRapido
          key={
            arquivoShare
              ? `file-${arquivoShare.file?.size || arquivoShare.size}-${arquivoShare.file?.name || arquivoShare.name || "img"}`
              : textoShare
                ? `text-${textoShare.length}`
                : "manual"
          }
          entradas={entradas} setEntradas={setEntradas}
          gastos={gastos} setGastos={setGastos}
          cartoes={cartoes} compras={compras} setCompras={setCompras}
          onFechar={fecharRapido}
          onLancado={comprovanteAtivoId ? () => atualizarComprovante(comprovanteAtivoId, { status: "lancado" }) : undefined}
          notificar={notificar}
          arquivoInicial={arquivoShare}
          textoInicial={textoShare}
        />
      )}

      {aviso && (
        <div className="mc-toast fixed bottom-24 right-5 md:right-8 z-50 bg-neutral-800 border border-neutral-700 text-neutral-100 text-sm px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2">
          {/^(n[ãa]o|erro|falha)/i.test(aviso) ? (
            <span className="text-[#e8b84a] font-semibold" aria-hidden="true">!</span>
          ) : (
            <svg viewBox="0 0 24 24" className="mc-check w-4 h-4 shrink-0" fill="none" stroke="#e8b84a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.2 4.2L19 7" pathLength="1" />
            </svg>
          )}
          <span>{aviso}</span>
        </div>
      )}

      {editPerfil && (
        <Modal titulo="Perfil" onFechar={() => setEditPerfil(false)}>
          <div className="flex flex-col items-center gap-4">
            <button
              type="button"
              onClick={() => fotoInputRef.current?.click()}
              className="w-24 h-24 rounded-full overflow-hidden border border-white/20 bg-white/10 relative"
            >
              {perfil.foto ? (
                <img src={perfil.foto} alt="" className="w-full h-full object-cover" />
              ) : (
                <img src={bankaiAvatar} alt="" className="w-full h-full object-cover" />
              )}
              <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[10px] bg-black/60 px-2 py-0.5 rounded-full text-neutral-200">trocar</span>
            </button>
            <input
              ref={fotoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const reader = new FileReader();
                reader.onload = () => {
                  setPerfil({ ...perfil, foto: String(reader.result || "") });
                };
                reader.readAsDataURL(f);
                e.target.value = "";
              }}
            />
            <Campo label="Nome">
              <input
                className={input}
                value={perfil.nome}
                onChange={(e) => setPerfil({ ...perfil, nome: e.target.value.slice(0, 24) })}
                placeholder=""
              />
            </Campo>
            <Campo label="Dia do salário (1–31)">
              <input
                className={input}
                type="number"
                min={1}
                max={31}
                value={perfil.diaSalario ?? 10}
                onChange={(e) => {
                  const n = Math.min(31, Math.max(1, parseInt(e.target.value, 10) || 10));
                  setPerfil({ ...perfil, diaSalario: n });
                }}
              />
            </Campo>
            <p className="text-[11px] text-neutral-500 -mt-1 mb-2">
              Usado para sugerir contas já pagas e o botão “Pagar até o dia do salário”.
            </p>
            <button type="button" className={btn + " w-full"} onClick={() => setEditPerfil(false)}>
              Salvar
            </button>
          </div>
        </Modal>
      )}

      {/* barra de abas inferior */}
      <nav className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 px-2 py-1.5 rounded-full bg-[#1a1712]/80 backdrop-blur-xl border border-amber-200/10 shadow-lg shadow-black/40 mc-tabs">
        {ABAS.map((a) => (
          <button
            key={a.chave}
            onClick={() => setAba(a.chave)}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
              aba === a.chave
                ? "bg-gradient-to-b from-[#f0d78c] to-[#e8b84a] text-[#1a1408] shadow-md shadow-amber-900/30"
                : "text-neutral-400 hover:text-amber-100/80"
            }`}
            title={a.nome}
          >
            <IconeAba tipo={a.icone} ativo={aba === a.chave} />
          </button>
        ))}
      </nav>
    </div>
  );
}
