# CIRAS/eduKa — monorepo

Trois sous-projets indépendants, chacun avec son propre `package.json`, ses dépendances et ses instructions :

- `backend/` — API NestJS (Postgres/Supabase). Voir `backend/README.md` (architecture, sécurité, mode hors
  ligne du pointage, tests, migrations).
- `web/` — site Next.js (Direction/Scolarité/Enseignant/Étudiant), appelle `backend/` en HTTP, jamais de route
  API locale. Voir `web/CLAUDE.md`/`web/AGENTS.md` pour les particularités de cette version de Next.js.
- `mobile/` — application Expo/React Native (étudiant + enseignant), appelle aussi `backend/`. Voir
  `mobile/CLAUDE.md`.

`_ancien-front/` est un ancien prototype conservé pour référence, plus dans le développement actif.

Aucune donnée fictive : `web/` et `mobile/` parlent uniquement à `backend/`, jamais à un datastore local ou
mocké.
