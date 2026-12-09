import { useEffect, useState } from "react";

/* Entrada do Meu Caixa — creme / sage, sem dourado.
   Fluida, legível, uma vez por sessão. Toque pula. */

const CHAVE = "mc_splash_visto";
const LIBERA_MS = 2100;
const REMOVE_MS = 2800;

const reduzMovimento = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function Splash() {
  const [ativo, setAtivo] = useState(() => {
    try {
      if (sessionStorage.getItem(CHAVE)) return false;
    } catch (e) {}
    return !reduzMovimento();
  });
  const [fase, setFase] = useState("in"); // in | out

  useEffect(() => {
    if (!ativo) return undefined;
    const raiz = document.documentElement;
    raiz.classList.add("mc-splashing");
    try {
      sessionStorage.setItem(CHAVE, "1");
    } catch (e) {}

    const t1 = setTimeout(() => {
      setFase("out");
      raiz.classList.remove("mc-splashing");
    }, LIBERA_MS);
    const t2 = setTimeout(() => setAtivo(false), REMOVE_MS);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      raiz.classList.remove("mc-splashing");
    };
  }, [ativo]);

  if (!ativo) return null;

  const pular = () => {
    setFase("out");
    document.documentElement.classList.remove("mc-splashing");
    setTimeout(() => setAtivo(false), 320);
  };

  const letras = "Meu Caixa".split("");

  return (
    <div
      className={`mc-splash mc-splash-${fase}`}
      role="presentation"
      onClick={pular}
    >
      <div className="mc-splash-veil" aria-hidden="true" />
      <div className="mc-splash-glow" aria-hidden="true" />

      <div className="mc-splash-core">
        <div className="mc-splash-rings" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>

        <div className="mc-splash-badge">
          <svg viewBox="0 0 64 64" width="48" height="48" aria-hidden="true">
            <rect
              className="mc-s-path"
              x="12"
              y="24"
              width="40"
              height="28"
              rx="9"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              pathLength="1"
            />
            <path
              className="mc-s-path mc-s-path-late"
              d="M24 24v-3a8 8 0 0 1 16 0v3"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              pathLength="1"
            />
            <circle className="mc-s-dot" cx="32" cy="38" r="3.5" fill="currentColor" />
          </svg>
        </div>
      </div>

      <h1 className="mc-splash-title" aria-label="Meu Caixa">
        {letras.map((ch, i) => (
          <span key={i} style={{ "--i": i }}>
            {ch === " " ? "\u00A0" : ch}
          </span>
        ))}
      </h1>
      <p className="mc-splash-sub">seu dinheiro, em ordem</p>

      <div className="mc-splash-bar" aria-hidden="true">
        <i />
      </div>
      <p className="mc-splash-skip">toque para pular</p>
    </div>
  );
}
