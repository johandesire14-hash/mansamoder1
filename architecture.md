# Architecture — Mansa opérateur / Afhub clients

## Stack et design
Le projet importé conserve React 19, Vite, Tailwind 4, Express, tRPC et Drizzle/MySQL. Conserver l’identité Mansa : navigation latérale blanche, monogramme M sombre, fond gris clair, cartes arrondies, accents verts, typographie française. Réutiliser les composants UI existants. L’interface ne dépend plus des données d’exemples locales pour ses routes opérationnelles.

## Deux domaines d’identité
La base MySQL Manus existante contient les comptes et rôles des opérateurs Mansa. Supabase reste la source des données clients/contenus Afhub. Les deux domaines ne sont ni synchronisés ni fusionnés. Le cookie `webdev_app_session` est signé pour le projet Mansa et résolu par le SDK existant. La garde UI et les requêtes tRPC contrôlent le rôle local `admin`. Ne pas changer l’attribution des rôles, créer de compte, modifier un compte existant ou consulter `user_roles` pendant ce chantier.

## Adaptateur Afhub
`server/afhub.ts` réalise uniquement des GET vers l’origine fixe `https://frbxlfqaovyrflqzpqsg.supabase.co/rest/v1/`. Sa clé vient de `SUPABASE_PUBLISHABLE_KEY` à l’exécution, jamais des fichiers ou du bundle client. Tables autorisées : offers, communities, profiles, payments, private_messages. Le serveur sélectionne uniquement des champs d’affichage connus après normalisation, n’expose pas de métadonnées arbitraires, de documents privés ni de tokens. L’API `afhub.snapshot` est une query tRPC `adminProcedure` : aucune mutation Afhub n’existe.

Les réponses partagent des types dans `shared/afhub.ts`, incluent date de consultation, table/source, compte visible et pagination limitée signalée. Une table qui renvoie zéro ligne est « empty_or_restricted », pas un zéro global certain. Une erreur HTTP ou réseau est rendue explicitement, sans exposer le corps distant, les headers ou les secrets. Timeout et maximum de lignes bornés évitent des requêtes illimitées.

## Interface
Un shell Mansa partagé et un hook tRPC commun affichent les ressources et leurs limites. Dashboard : compteurs de lignes visibles, offres et communautés réelles. Routes explicites offres et communautés. Utilisateurs : profils clients Afhub, jamais table des opérateurs Mansa. Entreprises : regroupements des offres par entreprise référencée avec couverture indiquée. Paiements : seuls paiements visibles, sans somme multidevise ou revenus inventés. Support : messages privés visibles uniquement, pas conversion en tickets. Signalements, vérifications et journal d’activité : source non raccordée, aucune liste fictive. Paramètres : statut de connexion et séparation des identités ; aucune configuration Afhub modifiable.

## Vérification et sauvegarde
Tests de l’adaptateur avec HTTP simulé (GET, origine, allowlist, normalisation, erreurs, pagination) et callers tRPC (admin autorisé, client/anonyme refusés). Lecture réseau réelle uniquement avec clé publique. Aucune migration ni écriture dans la base réelle. Développement via la commande gérée `pnpm dev`, build container existante, `/api/health` inchangé. Checkpoint via le Git Manus canonique, sans publication.
