/**
 * Illustration animée du bandeau d'accueil, dessinée pour eduKa : la tablette de la salle affiche le QR de la séance,
 * un téléphone le scanne et la présence est validée ; un cahier ouvert rappelle la fiche de cours.
 *
 * Le mouvement raconte le pointage en boucle (animations CSS, voir `globals.css`, préfixe `illu-`) : le QR se
 * renouvelle case par case, l'anneau du compte à rebours se vide, la ligne de scan balaie le viseur du téléphone,
 * puis la coche de validation se dessine. Tablette et téléphone flottent doucement, à des rythmes différents pour
 * ne jamais paraître mécaniques. Tout s'arrête si le système demande de réduire les animations. Décorative.
 */
export function IllustrationAccueil({ className = "" }: { className?: string }) {
  // Motif de QR stylisé (pas un vrai code) : 7 × 7 cases.
  const cases = ["1111101", "1000101", "1011101", "0010010", "1101011", "1000110", "1110101"];
  const circonference = 2 * Math.PI * 13;
  return (
    <svg viewBox="0 0 320 220" className={className} aria-hidden focusable="false" fill="none">
      {/* Ombre au sol, qui respire avec le flottement */}
      <ellipse className="illu-ombre" cx="170" cy="204" rx="130" ry="10" fill="#000" opacity="0.12" />

      {/* Soleil et son halo */}
      <circle className="illu-halo" cx="250" cy="52" r="38" fill="#ffd166" opacity="0.18" />
      <circle cx="250" cy="52" r="26" fill="#ffd166" opacity="0.9" />

      {/* Tablette de la salle */}
      <g transform="rotate(-4 150 110)">
        <g className="illu-flotte">
          <rect x="70" y="42" width="150" height="150" rx="18" fill="#063d24" />
          <rect x="80" y="52" width="130" height="130" rx="12" fill="#ffffff" />
          {cases.map((ligne, y) =>
            ligne.split("").map((c, x) =>
              c === "1" ? (
                <rect
                  key={`${x}-${y}`}
                  className="illu-qr"
                  style={{ animationDelay: `${((x * 37 + y * 17) % 11) * 0.27}s` }}
                  x={98 + x * 13.5}
                  y={70 + y * 13.5}
                  width="11.5"
                  height="11.5"
                  rx="2.5"
                  fill="#0b7a47"
                />
              ) : null,
            ),
          )}
          {/* Anneau du compte à rebours : se vide puis repart, comme à l'écran de l'enseignant */}
          <circle cx="198" cy="170" r="13" fill="#ffffff" stroke="#e3f3ea" strokeWidth="4" />
          <circle
            className="illu-anneau"
            cx="198"
            cy="170"
            r="13"
            stroke="#0b7a47"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={circonference}
            transform="rotate(-90 198 170)"
            style={{ ["--illu-circ" as string]: `${circonference}` }}
          />
        </g>
      </g>

      {/* Cahier de texte ouvert */}
      <g transform="translate(14 128)">
        <g className="illu-cahier">
          <path d="M0 10 Q28 0 56 10 L56 62 Q28 52 0 62 Z" fill="#ffffff" />
          <path d="M56 10 Q84 0 112 10 L112 62 Q84 52 56 62 Z" fill="#e3f3ea" />
          <path className="illu-ecriture" d="M10 22 h36 M10 32 h30 M10 42 h34 M66 22 h36 M66 32 h28" stroke="#9fc9b0" strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>

      {/* Téléphone qui scanne */}
      <g transform="rotate(10 252 140)">
        <g className="illu-flotte illu-flotte-decale">
          <rect x="222" y="86" width="62" height="112" rx="13" fill="#0a2f1d" />
          <rect x="228" y="96" width="50" height="92" rx="8" fill="#9fe6be" />
          <rect x="236" y="112" width="34" height="34" rx="5" stroke="#0b7a47" strokeWidth="3" strokeDasharray="7 5" />
          <rect className="illu-scan" x="236" y="127" width="34" height="3" rx="1.5" fill="#0b7a47" opacity="0.75" />
          <g className="illu-validation">
            <circle cx="253" cy="166" r="11" fill="#0b7a47" />
            <path className="illu-coche" pathLength={1} d="M247.5 166 l4 4 l7.5 -8" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      </g>

      {/* Points flottants */}
      <circle className="illu-point" cx="44" cy="58" r="5" fill="#9fe6be" />
      <circle className="illu-point illu-point-2" cx="30" cy="88" r="3" fill="#ffffff" opacity="0.7" />
      <circle className="illu-point illu-point-3" cx="300" cy="112" r="4" fill="#ffffff" opacity="0.6" />
      <circle className="illu-point illu-point-2" cx="60" cy="30" r="3" fill="#ffd166" />
    </svg>
  );
}
