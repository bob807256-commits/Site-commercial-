# Contrôles avant mise en ligne publique

- [ ] Remplacer `SESSION_SECRET` par un secret aléatoire fort.
- [ ] Configurer `DATABASE_URL` Neon avec SSL.
- [ ] Configurer les cinq paramètres Storage et confirmer que les objets peuvent être servis publiquement ou ajouter des URLs signées.
- [ ] Générer `ADMIN_PASSWORD_HASH` avec `npm run admin:hash` et définir `ADMIN_EMAIL`.
- [ ] Vérifier que l'administrateur peut se connecter sur `/admin`.
- [ ] Tester création/modification/suppression d'une publication et d'un produit.
- [ ] Tester un commentaire avec un reçu visiteur et vérifier que l'API publique ne liste aucun commentaire.
- [ ] Vérifier les mentions légales, la politique de confidentialité et le consentement applicable.
- [ ] Configurer Meta Developer, vérifier les permissions de Page et tester les webhooks avant d'activer `META_SYNC_ENABLED`.
- [ ] Tester l'intégration Google Sites sur Android et ordinateur; utiliser le lien direct `/admin` pour l'administration si le navigateur bloque les cookies dans une iframe.
- [ ] Ne jamais envoyer `.env`, les clés Storage ou les jetons Meta dans GitHub ou dans une conversation.


## Variables Render attendues

- `APP_BASE_URL` : URL HTTPS du service Render une fois créé.
- `DATABASE_URL` : chaîne de connexion PostgreSQL Neon.
- `SESSION_SECRET` : secret aléatoire fort (Render peut le générer).
- `ADMIN_EMAIL` et `ADMIN_PASSWORD_HASH` : compte administrateur initial.
- `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_REGION`, `STORAGE_BUCKET` : cinq paramètres Neon Object Storage.
- `STORAGE_PUBLIC_BASE_URL` : URL de lecture publique du bucket si le bucket est configuré en lecture publique; sinon, il faut mettre en place des URL signées avant d'afficher les médias aux visiteurs.
- `META_APP_ID`, `META_APP_SECRET`, `META_PAGE_ID`, `META_PAGE_ACCESS_TOKEN` : identifiants Meta. Le jeton doit être un jeton d'accès de Page.
- `META_VERIFY_TOKEN` : valeur secrète choisie par l'administrateur et saisie également dans la configuration du webhook Meta.
- `META_GRAPH_VERSION=v27.0` : version Graph API configurée dans ce projet; vérifier la disponibilité de cette version dans le tableau de bord Meta au moment du déploiement.
- `META_SYNC_ENABLED=false` : garder désactivé jusqu'à la validation des permissions, du webhook et des tests de publication/import.
- `WHATSAPP_NUMBER`, `BUSINESS_NAME`, `BUSINESS_ADDRESS`, `BUSINESS_HOURS` : coordonnées publiques de l'entreprise.

`PORT` est fourni automatiquement par Render. `NODE_ENV`, `PGSSL`, `GOOGLE_SITES_FRAME_ORIGINS` et `STORAGE_FORCE_PATH_STYLE` sont configurés dans `render.yaml`.

Le service Neon Auth sélectionné dans Neon n'est pas encore intégré à cette version : l'administration utilise actuellement une authentification locale au projet, avec mot de passe haché et sessions PostgreSQL. Ne pas créer de variable Auth fictive.
