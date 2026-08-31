/**
 * Anneaux concentriques évoquant le pouls d'un scan d'empreinte — la seule
 * touche décorative de l'app, posée une fois derrière le logo de la sidebar.
 * Pas une illustration littérale : un écho abstrait de la technologie
 * biométrique qui distingue réellement CFI-CIRAS d'un tableau de bord SaaS
 * générique.
 */
export function ScanMotif({ className = "" }: { className?: string }) {
  const rings = [92, 74, 56, 38, 20];
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden focusable="false" fill="none">
      {rings.map((r, i) => (
        <circle
          key={r}
          cx="100"
          cy="100"
          r={r}
          stroke="currentColor"
          strokeWidth="5"
          strokeDasharray={`${r * 3.1} ${r * 2.9}`}
          strokeLinecap="round"
          opacity={0.35 + i * 0.09}
        />
      ))}
    </svg>
  );
}
