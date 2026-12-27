# GrowMax SaaS

Frontend React 19/TypeScript d'une plateforme e-commerce multiboutique : analytics, commandes, confirmation, tracking, boutiques, équipes, support et opérations commerce.

## Démarrage

```bash
npm install
npm run dev
```

L'authentification utilise l'API Laravel configurée par `VITE_API_BASE_URL`. En local avec MAMP, l'URL par défaut est `http://seller.localhost:8888`. Les identifiants doivent correspondre à un utilisateur actif du backend.

## Scripts

- `npm run build` : vérification TypeScript et build Vite
- `npm run lint` : ESLint strict
- `npm test` : Vitest + Testing Library
- `npm run test:e2e` : parcours critiques Playwright

## Architecture

- `src/features` : modules métier chargés à la demande
- `src/components` : shell et primitives partagées
- `src/lib/permissions.ts` : policy RBAC centralisée
- `src/lib/store.ts` : préférences et contexte de session uniquement
- `src/lib/*Api.ts` : accès aux API Laravel
- `src/types` : modèle de domaine TypeScript

Les données métier passent par les API Laravel et TanStack Query. Les paramètres utilisent un layout indépendant du shell principal. Aucun enregistrement métier n’est persisté dans le store local.

Dans le dépôt Git, Laravel se trouve à la racine et React dans `frontend/`. Les helpers E2E acceptent aussi le workspace local avec deux dossiers frères `backend/` et `frontend/`. Copier `.env.example` vers `.env`, configurer les connexions locales, puis lancer le frontend depuis son dossier. Les tests Laravel nécessitent une base isolée `seller_test`.

## Internationalisation

Le français est la langue par défaut. Les libellés partagés et la navigation existent en français, anglais et arabe. Le passage à l'arabe change `dir="rtl"` sur le document et les propriétés CSS logiques mirorent le shell.

## État des intégrations

Voir `GLOBAL_DATABASE_CONNECTIVITY_AUDIT.md` à la racine pour les actions vérifiées, partielles, bloquées et non testées. Les opérations externes nécessitent leur configuration fournisseur ; les paiements d’abonnement utilisent encore une page legacy. Le rapport ne certifie pas une connexion à 100 %.
# FRONTEND-SAAS-GROWMAX
# FRONTEND-SAAS-GROWMAX
# FRONTEND-SAAS-GROWMAX
