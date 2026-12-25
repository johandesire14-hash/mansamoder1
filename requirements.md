# Mansa Hub — Modération

## Produit et périmètre
Mansa est l’interface opérateur de consultation du site principal Afhub / Mansa Web (projet-001). Conserver l’identité Mansa, les routes d’administration et la connexion existante. Le branchement actuel est exclusivement en lecture seule sur la base Supabase `https://frbxlfqaovyrflqzpqsg.supabase.co`, avec la clé publique enregistrée dans les secrets du projet.

## Identités et autorisations
Les comptes clients Afhub dans Supabase ne sont pas des opérateurs Mansa. La connexion, les sessions signées et les rôles opérateurs demeurent dans la base Manus de Mansa. Seules les sessions Mansa dont le rôle serveur est `admin` peuvent consulter les données Afhub via l’API Mansa. Ne pas promouvoir un client, importer des clients comme opérateurs, utiliser les rôles client pour ouvrir Mansa, ni contourner l’authentification pour l’aperçu. Ne pas créer ni modifier `user_roles`.

## Données réelles visibles
Afficher les offres et communautés Afhub dans de vrais écrans, avec recherche, consultation de détail et rafraîchissement manuel. Les noms, prix, devises, statuts et dates proviennent exclusivement des champs réellement disponibles. Les entreprises sont seulement les entreprises référencées par les offres visibles : ce n’est pas une liste exhaustive des entreprises Afhub. Les profils clients, paiements et messages privés sont consultés avec la clé publique : un résultat vide signifie « aucune ligne visible avec cet accès », pas que la base ne contient aucune ligne ou qu’une politique RLS particulière a été démontrée.

## Organisation du tableau de bord
Restaurer la présentation initiale (commit `98ece1f`) : rangée de quatre indicateurs — « Argent généré », « Utilisateurs actifs », « Vérifications à traiter », « Revenus des créateurs » — puis section activité et accès rapides. Ne jamais réintroduire les anciens chiffres fictifs de démonstration ni leurs tendances. Chaque indicateur n’affiche une valeur que lorsqu’une source réelle la fournit : paiements confirmés du canal interne signé pour l’argent généré (somme par devise, sans total multidevise), profils clients réels pour les utilisateurs actifs, demandes de vérification réelles pour les vérifications. Sans source réelle disponible, l’emplacement affiche « — » et l’état correspondant, jamais un zéro inventé. Aucun aperçu d’offres ou de communautés sur le tableau de bord : chaque rubrique affiche exclusivement ses propres informations sur sa page dédiée. Conserver le nettoyage visuel récent (interface épurée, pas de textes techniques répétés ni de boutons superflus) et toutes les connexions réelles existantes.

## Présentation honnête
Retirer les exemples locaux des écrans opérationnels. Pas d’utilisateurs inventés, de paiements fictifs, de fausses tendances, de compteurs de tickets, de vérifications, de sessions ou de journal d’audit. Les sections sans source raccordée (signalements, vérifications, audit) restent accessibles mais affichent une explication d’indisponibilité. Ne pas présenter les messages privés comme des tickets de support. Les paramètres affichent le branchement réel et ses limites sans prétendre modifier les règles Afhub.

## Lecture seule stricte
L’adaptateur Supabase n’effectue que des GET sur une liste fermée de cinq tables : offers, communities, profiles, payments, private_messages. Aucun POST, PATCH, PUT, DELETE, RPC, appel d’administration auth ni écriture Supabase. Pas de service_role : ni demande, ni lecture, ni utilisation. Désactiver/retirer les commandes de bannissement, suspension, suppression, résolution, réponse, approbation et sauvegarde qui pourraient laisser croire à une mutation réelle. Les filtres, selections et exports éventuels portent seulement sur les données visibles et ne modifient pas la base.

## Vérification et livraison
Tester l’adaptateur GET et ses états d’erreur, l’autorisation opérateur côté serveur et les refus client/anonyme. Ne pas faire d’écritures de test en base réelle ni de migrations. Vérifier les types, la build, les tests et les réponses HTTP. Sauvegarder la version Manus sans publication. Indiquer au propriétaire quelles données sont effectivement visibles et les limites de l’accès public.
