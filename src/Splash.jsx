import { useEffect, useState } from "react";

/* Entrada do Meu Caixa — visual frio/creme, sem dourado.
   Uma vez por sessão; toque pula; respeita prefers-reduced-motion. */

const CHAVE = "mc_splash_visto";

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
  const [saindo, setSaindo] = useState(false);

  useEffect(() => {
    if (!ativo) return undefined;
    const raiz = document.documentElement;
    raiz.classList.add("mc-splashing");
    try {
      sessionStorage.setItem(CHAVE, "1");
    } catch (e) {}
    const liberarApp = setTimeout(() => raiz.classList.remove("mc-splashing"), 2400);
    const seguranca = setTimeout(() => setAtivo(false), 5000);
    return () => {
      clearTimeout(liberarApp);
      clearTimeout(seguranca);
      raiz.classList.remove("mc-splashing");
    };
  }, [ativo]);

  if (!ativo) return null;

  const pular = () => {
    setSaindo(true);
    document.documentElement.classList.remove("mc-splashing");
  };

  const palavra = "Meu Caixa".split("");

  return (
    <div
      className={`mc-splash ${saindo ? "is-skip" : ""}`}
      role="presentation"
      onClick={pular}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setAtivo(false);
      }}
    >
      <div className="mc-splash-bg" aria-hidden="true">
        <span className="mc-splash-orb mc-splash-orb-a" />
        <span className="mc-splash-orb mc-splash-orb-b" />
        <span className="mc-splash-sweep" />
      </div>

      <div className="mc-splash-stage" aria-hidden="true">
        <span className="mc-splash-ripple r1" />
        <span className="mc-splash-ripple r2" />
        <span className="mc-splash-ripple r3" />

        <div className="mc-splash-mark">
          <svg viewBox="0 0 64 64" width="56" height="56">
            {/* caixa minimalista em creme */}
            <rect
              className="mc-splash-stroke"
              x="10"
              y="22"
              width="44"
              height="32"
              rx="10"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              pathLength="1"
            />
            <path
              className="mc-splash-slot"
              d="M24 22v-4a8 8 0 0 1 16 0v4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              pathLength="1"
            />
            <circle className="mc-splash-dot" cx="32" cy="38" r="4" fill="currentColor" />
          </svg>
        </div>
      </div>

      <div className="mc-splash-word" aria-label="Meu Caixa">
        {palavra.map((letra, i) => (
          <span key={i} style={{ "--i": i }}>
            {letra === " " ? "\u00A0" : letra}
          </span>
        ))}
      </div>
      <p className="mc-splash-tag">controle com calma</p>
      <div className="mc-splash-progress" aria-hidden="true">
        <i />
      </div>
      <p className="mc-splash-hint">toque para pular</p>
    </div>
  );
}
