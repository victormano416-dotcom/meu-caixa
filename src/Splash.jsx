import { useEffect, useState } from "react";

/* Tela de entrada do Meu Caixa: uma moeda cai na caixa, faíscas douradas e o nome aparece.
   Aparece uma vez por sessão (ao abrir o app), pode ser pulada com um toque e some sozinha
   para quem usa "reduzir movimento". Enquanto roda, o app por trás fica "congelado" e começa
   a animar exatamente quando a tela de entrada sai. */

const CHAVE = "mc_splash_visto";

const reduzMovimento = () =>
  typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const FAISCAS = [
  ["-40px", "-30px"],
  ["-24px", "-50px"],
  ["0px", "-58px"],
  ["24px", "-50px"],
  ["40px", "-30px"],
  ["-52px", "-8px"],
  ["52px", "-8px"],
];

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
    const liberarApp = setTimeout(() => raiz.classList.remove("mc-splashing"), 2150);
    const seguranca = setTimeout(() => setAtivo(false), 4500); // caso o navegador não dispare o fim da animação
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
      <svg viewBox="0 0 160 160" className="mc-logo" aria-hidden="true">
        <defs>
          <linearGradient id="mcSplashGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f0d78c" />
            <stop offset="45%" stopColor="#e8b84a" />
            <stop offset="100%" stopColor="#c9892d" />
          </linearGradient>
          <radialGradient id="mcSplashGlow">
            <stop offset="0%" stopColor="rgba(232,184,74,0.55)" />
            <stop offset="100%" stopColor="rgba(232,184,74,0)" />
          </radialGradient>
          <clipPath id="mcSplashSlot">
            <rect x="0" y="-120" width="160" height="206" />
          </clipPath>
        </defs>

        <circle className="mc-glow" cx="80" cy="96" r="70" fill="url(#mcSplashGlow)" />

        <g className="mc-box">
          <rect
            className="mc-box-line"
            x="32" y="86" width="96" height="58" rx="16"
            fill="none" stroke="url(#mcSplashGold)" strokeWidth="3.5" pathLength="1"
          />
          <rect x="50" y="83" width="60" height="7" rx="3.5" fill="url(#mcSplashGold)" />
        </g>

        <g clipPath="url(#mcSplashSlot)">
          <g className="mc-coin">
            <circle cx="80" cy="30" r="21" fill="url(#mcSplashGold)" />
            <circle cx="80" cy="30" r="15.5" fill="none" stroke="rgba(42,31,10,0.35)" strokeWidth="1.5" />
            <text x="80" y="36" textAnchor="middle" fontFamily="Fraunces, Georgia, serif" fontSize="17" fontWeight="700" fill="#2a1f0a">
              R$
            </text>
          </g>
        </g>

        <circle className="mc-ring" cx="80" cy="86" r="10" fill="none" stroke="#e8b84a" strokeWidth="2" />
        {FAISCAS.map(([dx, dy], i) => (
          <circle key={i} className="mc-spark" cx="80" cy="86" r="2.6" fill="#f0d78c" style={{ "--dx": dx, "--dy": dy }} />
        ))}
      </svg>

      <div className="mc-splash-word mc-display" aria-label="Meu Caixa">
        {palavra.map((letra, i) => (
          <span key={i} className={i >= 4 ? "mc-ouro" : ""} style={{ "--i": i }}>
            {letra}
          </span>
        ))}
      </div>
      <div className="mc-splash-line" />
    </div>
  );
}
