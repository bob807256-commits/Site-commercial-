# GUÉRISON SAGESSE DE DIEU — site commercial dynamique

Application web autonome (site public dans `public/` + espace administrateur) conçue pour être déployée sur Render, avec PostgreSQL Neon, stockage objet compatible S3 et points d'intégration Meta/Facebook. Elle peut être intégrée dans Google Sites par iframe.

> Ce dépôt est indépendant de l'ancien assistant IA WhatsApp. Ne réutilisez pas le dépôt, les variables d'environnement ou le service Render de l'assistant.

## Fonctionnalités incluses

- Vitrine responsive avec accueil, publications, catégories, catalogue, partage et liens.
- Boutons WhatsApp qui préremplissent le contexte de la publication ou du produit.
- Espace `/admin` avec authentification administrateur, gestion des publications et produits, médias, messages privés et journaux Meta.
- Commentaires privés : aucune liste publique; seul l'administrateur et le visiteur qui détient son reçu privé peuvent consulter le message. Le reçu est montré une seule fois à l'envoi; le visiteur doit le conserver.
- PostgreSQL : tables administrateurs, publications, produits, associations, commentaires et journaux de synchronisation.
- Import de médias vers un stockage objet S3-compatible.
- Routes de webhook Meta avec vérification GET et vérification de signature POST si `META_APP_SECRET` est défini.
- Endpoint de santé `/health`.

## Ce qui doit encore être configuré

Le code fournit l'ossature fonctionnelle et les points d'intégration, mais les accès externes ne sont pas fournis dans le ZIP :

1. chaîne de connexion PostgreSQL Neon;
2. les 5 valeurs Storage (Endpoint, Access key ID, Secret access key, Region, Bucket);
3. compte administrateur et mot de passe initial;
4. application Meta, Page Facebook, jeton de Page, permissions approuvées et abonnement webhook.

La synchronisation Meta est désactivée par défaut (`META_SYNC_ENABLED=false`). La publication sortante utilise le endpoint Page `/feed`. L'import entrant dépend des événements de webhook feed et des permissions réellement accordées par Meta. Selon les formats/permissions de Meta, certains médias ou types de publication peuvent nécessiter une adaptation. Ne considérez pas la synchronisation bidirectionnelle comme activée avant d'avoir réalisé les tests réels dans Meta Developer.

## 1. Préparer les variables locales

Copiez `.env.example` vers `.env`, puis remplacez les valeurs. Ne partagez jamais le fichier `.env` et ne le commitez jamais sur GitHub.

Variables principales :

- `DATABASE_URL` : chaîne Postgres fournie par Neon (utilisez la chaîne avec SSL).
- `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_REGION`, `STORAGE_BUCKET` : les cinq champs de Storage fournis par Neon.
- `STORAGE_PUBLIC_BASE_URL` : facultatif, URL publique/routable du bucket si le fournisseur en donne une. Si le bucket est privé, il faudra mettre en place des URLs signées avant d'afficher les médias publiquement.
- `SESSION_SECRET` : secret aléatoire long, unique à ce site.
- `ADMIN_EMAIL` : e-mail de l'administrateur.
- `ADMIN_PASSWORD_HASH` : hash bcrypt, jamais le mot de passe en clair.
- `GOOGLE_SITES_FRAME_ORIGINS` : domaines autorisés à intégrer le site.
- Variables `META_*` : informations de l'application Meta et de la Page.

Créer un hash de mot de passe :

```bash
npm install
npm run admin:hash
```

Saisissez un mot de passe long (au moins 12 caractères), puis copiez uniquement la valeur `ADMIN_PASSWORD_HASH=...` dans `.env`. Gardez le mot de passe en lieu sûr.

## 2. Lancer localement

Prérequis : Node.js 20 ou plus récent et une base PostgreSQL accessible.

```bash
cp .env.example .env
npm install
npm start
```

L'application crée ses tables au démarrage. Ouvrir `http://localhost:3000` et `http://localhost:3000/admin`.

## 3. Envoyer sur GitHub

1. Créez un nouveau dépôt privé ou public nommé `guerison-sagesse-site` dans le compte GitHub réservé au site.
2. Envoyez le contenu de ce dossier dans le dépôt.
3. Vérifiez que `.env` n'est pas dans les fichiers envoyés. Seul `.env.example` doit être présent.
4. N'accordez à Render l'accès qu'à ce nouveau dépôt.

## 4. Déployer sur Render

1. Dans Render, créez un **New Web Service** et connectez le nouveau dépôt GitHub.
2. Build Command : `npm install` ; Start Command : `npm start` ; Health Check Path : `/health`.
3. Ajoutez dans Environment les variables de `.env` avec leurs valeurs réelles. Ne collez pas les secrets dans GitHub.
4. `NODE_ENV=production`.
5. Déployez. Vérifiez `/health` et `/admin`.

Le fichier `render.yaml` donne une base de configuration Blueprint. Les valeurs sensibles marquées `sync: false` doivent être saisies dans Render.

## 5. Configuration Neon

- Utilisez la chaîne Postgres de votre projet Neon dans `DATABASE_URL`.
- Le schéma SQL est dans `schema.sql` à la racine et est appliqué automatiquement au démarrage.
- Copiez séparément les cinq paramètres Storage dans les variables Render correspondantes.
- Ne créez pas une deuxième base Render : le projet utilise Neon.

## 6. Intégration Google Sites

Après déploiement, copiez l'URL HTTPS de Render. Dans Google Sites :

1. Ouvrir le site existant en mode modification.
2. Choisir **Insérer → Intégrer → Par URL**.
3. Coller l'URL HTTPS du nouveau site.
4. Ajuster la hauteur du bloc, puis publier Google Sites.

Si Google Sites refuse l'intégration, vérifiez `GOOGLE_SITES_FRAME_ORIGINS` et le support iframe du navigateur. Les pages `/admin` et les cookies de session dans une iframe peuvent être soumis aux règles de cookies tiers du navigateur; l'administration est donc aussi accessible directement par l'URL Render.

## 7. Configuration Facebook / Meta

- Créez/configurez une application Meta et ajoutez le produit Webhooks.
- URL de rappel : `https://VOTRE-DOMAINE/webhooks/meta`.
- Jeton de vérification : valeur choisie dans `META_VERIFY_TOKEN`.
- Abonnez la Page aux événements nécessaires (notamment `feed`) et accordez les permissions requises à l'application.
- Ajoutez `META_APP_ID`, `META_APP_SECRET`, `META_PAGE_ID`, `META_PAGE_ACCESS_TOKEN`.
- Après vérification des accès et tests, mettez `META_SYNC_ENABLED=true`.

Meta peut exiger une revue d'application, une validation d'entreprise ou des permissions spécifiques. Le jeton de Page doit être valide et renouvelé/contrôlé selon les règles Meta. Ne partagez jamais ces jetons.

## Sécurité et limites à traiter avant ouverture publique

- Remplacer tous les secrets d'exemple et utiliser HTTPS.
- Configurer une politique de confidentialité et les mentions légales adaptées à l'activité et au droit applicable.
- Définir une politique de conservation/suppression des commentaires privés.
- Le bucket doit être accessible publiquement pour les URLs simples utilisées ici; si vous le gardez privé, ajouter la génération d'URLs signées ou un endpoint média sécurisé.
- Actuellement, l'espace admin gère la création/modification/suppression des posts, la création/suppression des produits, les commentaires, les imports de médias et les journaux Meta. La modification avancée des produits, les réponses privées intégrées, les aperçus de médias et un système de rôles multiples pourront être ajoutés dans une prochaine version.
- Vérifier les quotas et les conditions du plan gratuit Neon/Render/Storage : gratuit ne signifie pas illimité ni disponibilité permanente.

## Identité du site

GUÉRISON SAGESSE DE DIEU  
Maison Elisabeth KAKPO, HEVIE, HOUINME, ABOMEY-CALAVI, ATLANTIQUE, Bénin  
WhatsApp : +229 01 97 18 96 66  
Horaires : lundi au samedi, 08h–19h
