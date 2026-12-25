# Guide de reprise — Mansa Hub, modération (mansamoder1)

Ce guide permet à un nouvel agent Manus (ou à un nouveau compte Manus) de reprendre ce projet depuis GitHub, sans dépendre de l'ancien agent ni de son compte. Le code, les modifications et l'architecture sont conservés dans ce dépôt. Seuls les secrets sont à reconfigurer, une seule fois, dans le nouvel environnement.

**Règle absolue : aucune valeur de secret ne doit jamais être écrite dans ce dépôt, dans un commit, ni dans un message ordinaire. Les secrets se saisissent uniquement dans le formulaire sécurisé de l'environnement Manus.**

## 1. Les deux projets et leur lien

Il existe deux applications distinctes, dans deux dépôts GitHub séparés :

| Projet | Dépôt GitHub | Rôle |
|---|---|---|
| **Afhub** | `johandesire14-hash/projet-001` | Site principal public : boutique, offres, communautés, profils clients, messagerie privée, paiements |
| **Mansa Hub — Modération** (ce projet) | `johandesire14-hash/mansamoder1` | Interface interne de modération réservée au personnel Mansa |

Les deux applications partagent **exactement la même base de données Supabase** (projet Supabase `frbxlfqaovyrflqzpqsg`, URL `https://frbxlfqaovyrflqzpqsg.supabase.co`). Le site principal Afhub est la source de vérité pour les données clients. Cette application de modération lit ces données **en lecture seule**, depuis son serveur, avec la clé publique Supabase.

Les comptes sont strictement séparés :

- **Clients Afhub** : comptes publics du site principal (Supabase Auth + table `profiles`).
- **Opérateurs Mansa** : comptes internes à cette application, stockés dans sa propre base MySQL (schéma Drizzle dans `drizzle/schema.ts`), avec un rôle local `admin` pour accéder aux écrans de modération. Un opérateur n'est jamais créé comme client Afhub.

## 2. Étapes pour importer et relancer le projet

1. **Connecter GitHub** dans le nouvel environnement Manus (compte GitHub du propriétaire, avec accès en lecture/écriture aux deux dépôts).
2. **Importer le dépôt** `mansamoder1` dans une nouvelle tâche Manus (« Importer ce dépôt GitHub »). L'import doit conserver la structure existante : client React/Vite/Tailwind dans `client/`, serveur Express/tRPC dans `server/`, schéma Drizzle dans `drizzle/`.
3. **Installer les dépendances** : `pnpm install` (le projet utilise pnpm).
4. **Configurer les secrets** (section 3) dans l'environnement Manus, via le formulaire sécurisé. Ne jamais les écrire dans un fichier du dépôt.
5. **Base de données MySQL de la modération** : elle est fournie et gérée par l'environnement Manus (variable `DATABASE_URL` automatique). Appliquer le schéma si besoin : `pnpm run db:push`.
6. **Vérifier** : `pnpm check` (TypeScript), `pnpm test` (Vitest), `pnpm build`. Lancer le développement avec `pnpm run dev`.
7. **Se connecter** à l'interface avec l'e-mail et le mot de passe opérateur configurés dans les secrets (page `/login`). L'accès aux écrans Afhub exige le rôle local `admin`.
8. **Vérifier le branchement Afhub** en lecture seule (section 4) avant tout autre test.

## 3. Secrets et variables à reconfigurer

Toutes les valeurs sont à ressaisir dans le nouvel environnement. Elles ne sont ni dans GitHub, ni transférées automatiquement d'un compte Manus à l'autre. La clé publique Supabase est la **même** que celle du site principal Afhub.

### Secrets propres à cette application

| Variable | Utilité | Où la trouver |
|---|---|---|
| `SUPABASE_PUBLISHABLE_KEY` | Clé publique Supabase d'Afhub. Lue **côté serveur uniquement**, pour lire les tables Afhub en lecture seule. Seules les clés publiques sont acceptées par le code : une clé secrète ou `service_role` est refusée | Supabase → Settings → API (même valeur que sur le site principal) |
| `MANSAMOD_ADMIN_EMAIL` | Adresse e-mail de connexion de l'opérateur Mansa local | Décision du propriétaire |
| `MANSAMOD_ADMIN_PASSWORD` | Mot de passe de l'opérateur Mansa local. Comparé côté serveur, jamais stocké dans le navigateur ni exposé au client | Décision du propriétaire |

### Secrets du canal interne Afhub (rubrique Utilisateurs)

La rubrique Utilisateurs lit les vrais profils clients Afhub via l'API interne signée du site principal (`GET /api/internal/v1/users`), appelée **uniquement depuis le serveur Mansa**. Quatre secrets serveur sont requis :

| Variable | Utilité | Où la trouver |
|---|---|---|
| `AFHUB_INTERNAL_BASE_URL` | Adresse HTTPS du serveur Afhub joignable par le serveur Mansa (sans barre finale) | URL de déploiement du site principal Afhub |
| `AFHUB_INTERNAL_KEY_ID` | Identifiant de la clé de signature du serveur Mansa (`mansa-moderation`) | Configuration interne convenue avec Afhub |
| `AFHUB_INTERNAL_PRIVATE_KEY` | Clé privée Ed25519 du serveur Mansa. Elle signe chaque lecture. **Jamais exposée au navigateur, jamais dans GitHub** | Générée côté Mansa ; sa clé publique correspondante est enregistrée côté Afhub dans `AFHUB_INTERNAL_PUBLIC_KEYS` |
| `AFHUB_INTERNAL_OPERATOR_ID` | Identifiant de l'opérateur Mansa dans le registre du personnel Afhub (`mansa-moderation-admin`), avec la permission `users.read` uniquement | Registre du personnel Afhub (`MANSA_STAFF_REGISTRY` côté Afhub) |

Côté Afhub, la configuration symétrique requise est : `AFHUB_INTERNAL_PUBLIC_KEYS` (clé publique Mansa associée à l'identifiant ci-dessus) et une entrée `mansa-moderation-admin` active dans `MANSA_STAFF_REGISTRY` avec la seule permission `users.read`. Aucune permission d'écriture (`users.manage`) n'est accordée pour cette étape.

**État (2026-12-25)** : les quatre secrets `AFHUB_INTERNAL_*` sont configurés côté Mansa et la configuration symétrique est appliquée côté Afhub. Le test signé réel en lecture seule a réussi : 6 vrais profils clients Afhub lus (pagination page 1/page 2, recherche serveur), refus `403` pour un opérateur inconnu, `401` sans signature et `409` en rejeu de nonce. La clé privée peut être stockée sur une seule ligne par le formulaire de secrets : `server/_core/env.ts` la normalise automatiquement en PEM multiligne. Aucun compte client n'a été modifié, suspendu ni supprimé pendant ces tests.

### Variables fournies automatiquement par Manus

| Variable | Utilité |
|---|---|
| `DATABASE_URL` | Base MySQL propre à l'application de modération (comptes opérateurs, rôles locaux) |
| `MANUS_PROJECT_ID` | Identifiant du projet Manus |
| `MANUS_JWT_SECRET` | Signature des sessions de connexion |
| `MANUS_OAUTH_API_URL` | URL du service d'authentification Manus (connexion OAuth proposée sur la page de login) |
| `MANUS_API_URL` | URL de l'API Manus utilisée par le serveur |
| `MANUS_API_KEY` | Clé d'API Manus du serveur |
| `OWNER_OPEN_ID` | Identifiant du propriétaire (indice historique ; les rôles restent des données applicatives) |
| `PORT`, `NODE_ENV` | Port et environnement d'exécution |

### Ce qui n'est volontairement pas configuré

- **Aucune clé `service_role` Supabase** : elle n'a ni été demandée ni utilisée à ce stade. Le branchement actuel est en lecture seule avec la clé publique. Une clé `service_role` ne devra être ajoutée que si le propriétaire décide explicitement d'autoriser des actions d'écriture de modération (supprimer un contenu, bannir un utilisateur), et uniquement côté serveur.
- **Aucune clé Firebase dans ce projet** : Firebase est utilisé par le site principal Afhub (`projet-001`), pas par la modération. Voir le `GUIDE-REPRISE.md` de `projet-001` pour la reconnexion Firebase.

## 4. Reconnecter Supabase (lecture seule)

1. Dans Supabase → Settings → API, relever la clé publique (publishable) du projet partagé `frbxlfqaovyrflqzpqsg`. C'est la même valeur que celle du site principal.
2. La saisir dans le nouvel environnement Manus, dans le secret `SUPABASE_PUBLISHABLE_KEY`, via le formulaire sécurisé.
3. Vérifier en lecture seule que le serveur de modération voit les mêmes tables que le site principal : `offers`, `communities`, `profiles`, `payments`, `private_messages`. Au dernier contrôle : 6 offres et 2 communautés visibles. Zéro ligne visible sur les autres tables ne prouve pas qu'elles sont vides : les règles d'accès Supabase peuvent masquer leur contenu à la clé publique.
4. Le code de lecture est dans `server/afhub.ts` : URL Supabase fixe, liste de tables autorisée (`AFHUB_TABLES`), refus explicite de toute clé non publique, lecture des lignes via l'API REST Supabase, borne de taille de réponse. La procédure tRPC `afhub.snapshot` est protégée par le rôle `admin` local Mansa.
5. **Rubrique Utilisateurs (vrais profils clients)** : elle ne passe plus par la table `profiles` en accès public (qui ne retourne aucune ligne avec la clé publique). Le serveur Mansa (`server/afhubUsers.ts`) appelle l'API interne signée Afhub en lecture seule, après vérification du rôle `admin` local (`adminProcedure`). Recherche, pagination et détail sont effectués côté serveur Afhub. Le navigateur Mansa n'a aucun accès direct à Afhub ni à Supabase pour les profils.
6. **Table des rôles `user_roles`** : elle appartient à la base Supabase partagée et au site principal (script versionné dans `projet-001` : `CREER-LISTE-ROLES.sql`). Elle existe déjà dans Supabase. Cette application de modération ne la crée pas et ne l'écrit pas ; ne pas la recréer ici.

## 5. Architecture et connexion avec Afhub

- **Client** (`client/`) : React + Vite + Tailwind. Pages : Dashboard, Signalements, Utilisateurs, Vérifications, Paiements, Entreprises, Abonnements, Statistiques, Journal d'activité, Support, Paramètres, Connexion. Les écrans Dashboard, Utilisateurs, Paiements, Entreprises, Communautés et Offres affichent les vraies données Afhub lues côté serveur ; les autres écrans restent en mode démonstration locale (voir `TODO.md`).
- **Client** (`client/`) : React + Vite + Tailwind. Pages : Dashboard, Signalements, Utilisateurs, Vérifications, Paiements, Entreprises, Abonnements, Statistiques, Journal d'activité, Support, Paramètres, Connexion. Les écrans Dashboard, Paiements, Entreprises, Communautés et Offres affichent les vraies données Afhub lues côté serveur en accès public ; la rubrique Utilisateurs affiche les vrais profils clients via le canal interne signé. Les autres écrans restent en mode démonstration locale (voir `TODO.md`).
- **Serveur** (`server/`) : Express + tRPC. `server/_core/` gère la session et les procédures (`adminProcedure` pour les écrans protégés). `server/afhub.ts` lit les tables Afhub en lecture seule avec la clé publique. `server/afhubUsers.ts` appelle l'API interne Afhub avec signature Ed25519 (lecture seule, aucun secret côté navigateur). `server/routers.ts` expose `afhub.snapshot` et `afhub.users` (protégées, rôle `admin` local requis à chaque appel).
- **Base propre** (`drizzle/`) : MySQL Drizzle pour les utilisateurs opérateurs et leurs rôles locaux. Aucun lien de base de données avec Supabase : la connexion Afhub passe uniquement par l'API REST Supabase en lecture.
- **Séparation des comptes** : les opérateurs Mansa sont des comptes internes à cette application. Les clients Afhub restent dans Supabase. Les deux mondes ne se mélangent jamais.

## 6. Ce qui fonctionne actuellement

- Application de modération complète et compilée, tests Vitest verts (`pnpm check`, `pnpm test`, `pnpm build` passent).
- Connexion opérateur par e-mail/mot de passe (secrets serveur), session signée, écrans protégés par le rôle `admin` local.
- Branchement Afhub en **lecture seule** : les écrans Dashboard, Utilisateurs, Paiements, Entreprises, Communautés et Offres affichent les vraies données Supabase partagées (dernier commit : `00dfc9e`, « Connect Mansa screens to Afhub public read-only data »).
- Sécurité du branchement : URL fixe, tables autorisées en liste fermée, clé publique uniquement (toute clé secrète est refusée), procédure protégée par le rôle administrateur local, aucune écriture vers Afhub.
- Aucune clé réelle dans le dépôt GitHub.

## 7. Ce qui reste à terminer

- **Actions d'écriture de modération** : supprimer un contenu, bannir un utilisateur ne sont pas encore branchés. Ils exigeront une décision explicite du propriétaire et, le cas échéant, la clé `service_role` côté serveur uniquement (jamais côté client, jamais dans le dépôt).
- **Écrans encore en démonstration locale** : Signalements, Vérifications, Abonnements, Statistiques, Journal d'activité, Support, Paramètres fonctionnent en mémoire côté client, sans API réelle (détail dans `TODO.md`). Ne pas inventer de données : les brancher sur de vraies sources uniquement sur décision du propriétaire.
- **Test complet de bout en bout** avec le site principal : créer une fausse offre de test sur Afhub, la traiter via la modération, vérifier sa disparition sur le site principal. Pas encore fait.
- **Valeurs de production** de `MANSAMOD_ADMIN_EMAIL` et `MANSAMOD_ADMIN_PASSWORD` : à fournir via les secrets du nouvel environnement (ne pas réutiliser les valeurs de démonstration révélées dans d'anciennes conversations).
- Vérification des écrans connectés avec un compte réel (aucune session réelle disponible dans l'environnement de développement).

## 8. Règles à respecter pour toute reprise

1. Ne jamais écrire une valeur de secret dans le dépôt, un commit, un fichier `.env` versionné ou un message ordinaire.
2. Ne jamais modifier de donnée réelle pendant un test de branchement : lecture seule d'abord, fausses données de test ensuite, avec vérification.
3. Conserver la séparation des comptes clients Afhub et opérateurs Mansa.
4. Garder le branchement Afhub en lecture seule tant que le propriétaire n'a pas explicitement autorisé des actions d'écriture.
5. Pousser chaque modification terminée sur GitHub (`main`), pour que le travail survive à tout changement d'agent ou de compte Manus.
- Branchement Afhub en **lecture seule** : les écrans Dashboard, Paiements, Entreprises, Communautés et Offres affichent les vraies données Supabase partagées (commit `00dfc9e`).
- **Rubrique Utilisateurs branchée sur les vrais profils clients Afhub** : recherche serveur, pagination et consultation du détail, via l'API interne signée Afhub appelée uniquement depuis le serveur Mansa, après vérification du rôle administrateur local. Aucune donnée fictive. Aucune action de modification, suspension ou suppression n'existe sur cette rubrique. Tests verts, dont la vérification de la signature et des refus d'accès.
- **Canal interne configuré et validé en réel (2026-12-25)** : les quatre secrets `AFHUB_INTERNAL_*` sont saisis côté Mansa, la clé publique et l'opérateur `mansa-moderation-admin` (`users.read` uniquement) sont enregistrés côté Afhub. Lecture réelle vérifiée : 6 profils clients, pagination et recherche serveur fonctionnelles, refus sans signature / opérateur inconnu / rejeu. Si le canal n'est pas configuré dans un nouvel environnement, la rubrique affiche « canal non configuré » et aucune donnée fictive.
