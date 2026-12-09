import { useEffect, useState } from "react";

/* Tela de entrada do Meu Caixa ("Amarelinho").
   Três moedas caem na caixa uma depois da outra, um contador de R$ sobe, faíscas douradas explodem,
   o nome aparece com um brilho passando e a tela se abre em círculo revelando o app.
   Aparece uma vez por sessão (ao abrir o app), pode ser pulada com um toque e some sozinha para
   quem usa "reduzir movimento". Enquanto roda, o app por trás espera e só começa a animar quando
   a tela de entrada começa a sair. */

const CHAVE = "mc_splash_visto";
const LIBERA_APP_MS = 2780; // a tela começa a abrir; o app começa a animar
const PLANO_B_MS = 5200; // se o navegador não avisar o fim da animação, remove assim mesmo
const VALOR_FINAL = 1250;
const CONTA_DE_MS = 500;
const CONTA_ATE_MS = 1650;
const POUSOS_MS = [950, 1300, 1650]; // quando cada moeda entra na caixa (vibração leve no celular)

const reduzMovimento = () =>
  typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const FAISCAS = [
  ["-44px", "-30px"], ["-28px", "-54px"], ["0px", "-64px"], ["28px", "-54px"], ["44px", "-30px"],
  ["-58px", "-6px"], ["58px", "-6px"], ["-16px", "-40px"], ["18px", "-42px"], ["0px", "-24px"],
];

// poeira dourada subindo ao fundo (posições fixas, sem sorteio, para ser igual em toda abertura)
const POEIRA = Array.from({ length: 16 }, (_, i) => ({
  left: `${(i * 37 + 11) % 96}%`,
  tam: `${2 + ((i * 7) % 3)}px`,
  atraso: `${((i * 0.19) % 2.1).toFixed(2)}s`,
  dur: `${(2.3 + ((i * 0.37) % 1.4)).toFixed(2)}s`,
}));

const dinheiro = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Splash() {
  const [ativo, setAtivo] = useState(() => {
    try {
      if (sessionStorage.getItem(CHAVE)) return false;
    } catch (e) {}
    return !reduzMovimento();
  });
  const [saindo, setSaindo] = useState(false);
  const [valor, setValor] = useState(0);

  useEffect(() => {
    if (!ativo) return undefined;
    const raiz = document.documentElement;
    raiz.classList.add("mc-splashing");
    try {
      sessionStorage.setItem(CHAVE, "1");
    } catch (e) {}
    const timers = [
      setTimeout(() => raiz.classList.remove("mc-splashing"), LIBERA_APP_MS),
      setTimeout(() => setAtivo(false), PLANO_B_MS),
    ];
    // vibração curtinha quando cada moeda cai (só funciona onde o aparelho permite)
    for (const t of POUSOS_MS) {
      timers.push(
        setTimeout(() => {
          try {
            if (navigator.vibrate) navigator.vibrate(10);
          } catch (e) {}
        }, t)
      );
    }
    // contador de R$ subindo junto com as moedas
    const inicio = performance.now();
    let raf = 0;
    const passo = (agora) => {
      const p = Math.min(1, Math.max(0, (agora - inicio - CONTA_DE_MS) / (CONTA_ATE_MS - CONTA_DE_MS)));
      setValor(Math.round(VALOR_FINAL * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      raiz.classList.remove("mc-splashing");
    };
  }, [ativo]);

  if (!ativo) return null;

  const pular = () => {
    setSaindo(true);
    document.documentElement.classList.remove("mc-splashing");
  };

  return (
    <div
      className={`mc-splash ${saindo ? "is-skip" : ""}`}
      role="presentation"
      onClick={pular}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setAtivo(false);
      }}
    >
      <div className="mc-poeira" aria-hidden="true">
        {POEIRA.map((p, i) => (
          <i key={i} style={{ left: p.left, width: p.tam, height: p.tam, animationDelay: p.atraso, animationDuration: p.dur }} />
        ))}
      </div>

      <svg viewBox="0 0 160 160" className="mc-logo" aria-hidden="true">
        <defs>
          <linearGradient id="mcSplashGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f6e3a1" />
            <stop offset="45%" stopColor="#e8b84a" />
            <stop offset="100%" stopColor="#c9892d" />
          </linearGradient>
          <radialGradient id="mcSplashGlow">
            <stop offset="0%" stopColor="rgba(232,184,74,0.6)" />
            <stop offset="100%" stopColor="rgba(232,184,74,0)" />
          </radialGradient>
          <clipPath id="mcSplashSlot">
            <rect x="0" y="-130" width="160" height="216" />
          </clipPath>
        </defs>

        <circle className="mc-glow" cx="80" cy="98" r="72" fill="url(#mcSplashGlow)" />
        <circle className="mc-aro" cx="80" cy="96" r="66" fill="none" stroke="url(#mcSplashGold)" strokeWidth="1.5" pathLength="1" />

        <g className="mc-box">
          <rect
            className="mc-box-line"
            x="32" y="86" width="96" height="58" rx="16"
            fill="none" stroke="url(#mcSplashGold)" strokeWidth="3.5" pathLength="1"
          />
          <rect x="50" y="83" width="60" height="7" rx="3.5" fill="url(#mcSplashGold)" />
        </g>

        <g clipPath="url(#mcSplashSlot)">
          {[0, 1, 2].map((n) => (
            <g key={n} className={`mc-coin mc-coin-${n}`}>
              <circle cx={80 + (n - 1) * 12} cy="30" r="20" fill="url(#mcSplashGold)" />
              <circle cx={80 + (n - 1) * 12} cy="30" r="14.8" fill="none" stroke="rgba(42,31,10,0.35)" strokeWidth="1.5" />
              <text x={80 + (n - 1) * 12} y="35.6" textAnchor="middle" fontFamily="Fraunces, Georgia, serif" fontSize="16" fontWeight="700" fill="#2a1f0a">
                R$
              </text>
            </g>
          ))}
        </g>

        <circle className="mc-ring" cx="80" cy="86" r="10" fill="none" stroke="#f0d78c" strokeWidth="2" />
        <circle className="mc-ring mc-ring-2" cx="80" cy="86" r="10" fill="none" stroke="#e8b84a" strokeWidth="1.2" />
        {FAISCAS.map(([dx, dy], i) => (
          <circle key={i} className="mc-spark" cx="80" cy="86" r={i % 3 === 0 ? 3 : 2.2} fill="#f6e3a1" style={{ "--dx": dx, "--dy": dy }} />
        ))}
      </svg>

      <div className="mc-swap">
        <div className="mc-splash-valor mc-display" aria-hidden="true">
          {dinheiro(valor)}
        </div>
        <div className="mc-splash-word mc-display" aria-label="Meu Caixa">
          {"Meu Caixa".split("").map((letra, i) => (
            <span key={i} className={i >= 4 ? "mc-ouro" : ""} style={{ "--i": i }}>
              {letra}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
