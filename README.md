# AgriTrace

Application de traçabilité des produits agricoles, de la ferme aux points de distribution. Un visiteur consulte un parcours en scannant le QR d’un lot ou en saisissant son code sur la page d’accueil. Les acteurs enregistrent les lots et les étapes depuis leur espace.

## Démarrer sur Windows

Prérequis : Node.js 20.19+ ou 22.12+.

```powershell
cd C:\Users\DELL\Desktop\js_basics\agritrace_app
npm install
```

Ouvre trois terminaux PowerShell dans le dossier du projet et laisse-les ouverts :

```powershell
npm run chain
```

```powershell
npm run deploy:local
npm run api
```

```powershell
npm run dev
```

Ouvre l’adresse Vite affichée dans le troisième terminal (habituellement `http://127.0.0.1:5173/`). Cette procédure utilise Hardhat local et ne requiert aucune clé MetaMask. Elle ne modifie pas le fichier `.env`. Après un redémarrage du terminal `chain`, redéploie le contrat avant de redémarrer l’API, car la chaîne locale repart de zéro.

## Essayer avec un autre appareil sur le même Wi-Fi

1. Démarre les terminaux `chain`, `deploy:local` + `api` comme ci-dessus.
2. Dans le troisième terminal, lance `npm run dev:lan`. Vite affiche une adresse réseau, par exemple `http://192.168.1.10:5173/`.
3. Sur le PC, ouvre **cette adresse réseau** (pas `localhost`) et crée un lot. Le QR généré contiendra alors cette adresse.
4. Connecte un téléphone ou un second ordinateur au même Wi-Fi, ouvre l’adresse réseau, et scanne le QR. Le visiteur voit le parcours sans créer de compte.
5. Garde tous les terminaux ouverts pendant le test. Si Windows demande l’accès réseau, autorise Node/Vite uniquement sur un réseau privé de confiance. L’adresse IP peut changer après reconnexion au Wi-Fi.

Les lots et étapes utilisent l’API et SQLite partagés sur le PC ; les preuves sont ancrées sur Hardhat local. Le catalogue et les commandes restent des démonstrations enregistrées localement dans le navigateur : ce parcours LAN ne les synchronise pas entre appareils.

La géolocalisation du navigateur nécessite une origine sécurisée : HTTPS ou `localhost`. Une adresse locale en HTTP telle que `http://172.20.10.2:5173` peut donc bloquer le GPS. Pendant un test LAN, laisse la position facultative décochée ; pour obtenir le GPS sur un téléphone, il faudra servir l’application en HTTPS.

## Version publique gratuite : GitHub Pages, Firebase et Cloudflare

Le mode public utilise Firebase uniquement pour les comptes et Cloudflare pour les écritures, la base persistante et l’ancrage Sepolia. Le serveur SQLite/Hardhat local reste un mode de démonstration et ne doit pas être exposé à Internet.

### 1. Configurer Firebase Authentication

1. Crée un projet Firebase et ajoute une application Web.
2. Dans **Authentication > Sign-in method**, active **E-mail/Mot de passe**.
3. Dans **Authentication > Settings > Authorized domains**, ajoute le domaine GitHub Pages, par exemple `mon-compte.github.io` (sans chemin de dépôt).
4. Copie les valeurs web `apiKey`, `authDomain`, `projectId` et `appId` dans un fichier `.env.production` local, à partir de `.env.example`. Ces valeurs Firebase côté navigateur sont publiques ; ne mets jamais la clé du portefeuille dans une variable `VITE_`.
5. Les acteurs s’inscrivent avec leur adresse e-mail et doivent cliquer le lien de vérification avant de se connecter.

### 2. Créer la base Cloudflare D1

1. Installe-toi dans le projet et connecte Wrangler à ton compte Cloudflare :

   ```powershell
   npx wrangler login
   npx wrangler d1 create agritrace
   ```

2. Copie l’identifiant de base renvoyé dans `wrangler.jsonc`, à la place de l’identifiant zéro.
3. Dans `wrangler.jsonc`, renseigne `FIREBASE_PROJECT_ID` et `FRONTEND_ORIGIN`. Pour GitHub Pages, `FRONTEND_ORIGIN` est uniquement l’origine, par exemple `https://mon-compte.github.io`.
4. Crée les tables distantes :

   ```powershell
   npm run db:migrate:remote
   ```

### 3. Préparer le contrat Sepolia et ses secrets

Le Worker doit être le propriétaire du contrat. Utilise un **nouveau portefeuille de test**, différent de toute clé montrée auparavant. L’URL RPC Sepolia publique est déjà configurée et peut être remplacée si nécessaire.

```powershell
npm run deploy:sepolia
```

Copie l’adresse publique affichée par le déploiement dans `REGISTRY_ADDRESS` de `wrangler.jsonc`. Enregistre ensuite la clé du même portefeuille comme secret Cloudflare :

```powershell
npx wrangler secret put REGISTRY_PRIVATE_KEY
```

Saisis la clé directement à l’invite Wrangler ; ne l’envoie pas dans le chat, ne la mets pas dans Git et ne l’ajoute jamais à une variable `VITE_`. Un portefeuille Sepolia nécessite de l’ETH de test pour payer le déploiement et les preuves.

### 4. Déployer l’API et publier le site sur GitHub Pages

1. Déploie le Worker :

   ```powershell
   npm run worker:deploy
   ```

2. Dans les paramètres du dépôt GitHub, ouvre **Settings > Secrets and variables > Actions > Variables** et ajoute :
   - `VITE_API_BASE_URL` : URL publique du Worker.
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` et `VITE_FIREBASE_APP_ID` : valeurs de l’application Web Firebase.
   - `VITE_BASE_PATH` est facultative : le workflow la déduit du nom du dépôt ; définis-la à `/` si le site utilise un domaine personnalisé.
3. Dans **Settings > Pages**, choisis **GitHub Actions** comme source de publication. Le workflow `.github/workflows/deploy-pages.yml` teste puis publie automatiquement le site à chaque push sur `main` ou `master`. Tu peux aussi le lancer depuis l’onglet **Actions**.
4. Pour construire manuellement le site, copie les mêmes variables dans `.env.production`, puis lance :

   ```powershell
   npm run build
   ```

Le QR utilise une route avec `#` pour fonctionner sur GitHub Pages. Vérifie d’abord `/api/health` sur l’URL Worker. Ensuite, crée deux comptes avec des adresses distinctes, vérifie les deux adresses, crée un lot avec le premier compte, expédie-le vers l’adresse du second, puis connecte-toi avec le second pour confirmer la réception.

### Règles d’accès et limites

- Tous les visiteurs peuvent consulter les lots et les QR ; les mutations exigent un jeton Firebase dont l’e-mail est vérifié.
- Un expéditeur doit désigner l’e-mail déjà enregistré du destinataire. Seul l’identifiant Firebase correspondant peut accuser réception ; les contrôles sont faits par le Worker, pas seulement par l’interface.
- En cas d’écart, la quantité réellement reçue devient la quantité disponible et le statut `Reçu avec écart` est affiché. Pour garder un parcours linéaire, le départ suivant porte la quantité entière disponible ; les lots partiels doivent être séparés en lots distincts.
- L’e-mail vérifié prouve le contrôle de cette boîte, pas l’identité professionnelle. L’expéditeur doit vérifier que l’adresse appartient bien à son partenaire.
- La preuve Sepolia protège l’intégrité des enregistrements ancrés ; elle ne prouve pas la réalité de la quantité ou de l’état du produit.
- Le mode public démarre avec une base D1 vide. Les lots conservés dans SQLite sur le PC ne sont pas transférés automatiquement.
- Les quotas et conditions des offres gratuites peuvent évoluer. Surveille les tableaux de bord Firebase et Cloudflare ; aucune disponibilité permanente n’est garantie.

## Préparer Sepolia

Sepolia est configuré comme testnet cible. Une URL RPC publique est préconfigurée ; tu peux la remplacer par celle de ton fournisseur dans `.env` :

1. Copie `.env.example` vers `.env`.
2. Dans `.env`, renseigne `AGRITRACE_DEPLOYER_PRIVATE_KEY` avec la clé d’un portefeuille **de test uniquement**. L’URL RPC Sepolia publique est déjà préremplie.
3. Approvisionne ce portefeuille en ETH de test Sepolia via un faucet officiel.
4. Lance `npm run deploy:sepolia`, puis redémarre l’API pour charger le déploiement Sepolia.

Ne mets jamais de vraie clé de portefeuille dans le projet, un dépôt Git ou le chat. Le fichier `.env` est ignoré par Git. Une clé de test a été exposée dans une capture antérieure : ne la réutilise pas. Crée un nouveau compte de test, remplace la clé dans `.env` sans la partager, puis redéploie le contrat.

## Fonctionnement blockchain

- Le contrat `AgriTraceRegistry` enregistre l’empreinte de chaque étape et du dernier état du lot sur Hardhat (`31337`) ou Sepolia (`11155111`), selon le déploiement actif.
- Node/SQLite conserve les informations lisibles ; aucune donnée personnelle ou GPS n’est publiée dans le contrat.
- Chaque sauvegarde d’un lot attend la confirmation des transactions. Si la blockchain est indisponible, l’application affiche l’erreur et n’annonce pas l’enregistrement comme réussi.
- La fiche QR publique interroge le serveur et vérifie les empreintes sur le réseau actif, en affichant les transactions et le statut de vérification.
- La preuve rend détectable une modification des données ancrées ; elle ne prouve pas que les déclarations originales sont vraies.
- Hardhat est une blockchain de développement locale : ses preuves ne sont pas publiques et disparaissent quand son processus est arrêté. Aucun wallet MetaMask ni fonds crypto ne sont nécessaires en local.

## Limites

- GitHub Pages héberge uniquement le frontend statique ; le mode public utilise le Worker Cloudflare décrit plus haut. Le mode local utilise Node, SQLite et Hardhat et ne doit pas être exposé à Internet.
- Le profil de connexion reste une démonstration locale, sans authentification ni autorisation serveur adaptée à une mise en production.
- Les données de catalogue/commandes restent une démonstration ; seule la persistance des lots et des étapes est partagée par l’API locale et ancrée sur Hardhat.

## Vérification

```powershell
npm run build
npm run lint
npm run test:chain
npm run test:worker
npm run typecheck:worker
```
