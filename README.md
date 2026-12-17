# Menu de la semaine

Planning des repas de la semaine (midi et soir) et liste de courses générée automatiquement, regroupée par rayon.
On ajoute un plat par son **nom**, un **lien de recette** ou une **photo** : les ingrédients sont repris de la recette ou générés par Claude, pour le nombre de personnes de la semaine (modifiable repas par repas).

- Hébergement : **Vercel** (offre gratuite Hobby, usage personnel).
- Données : **un fichier JSON par semaine** dans **Vercel Blob** (stockage privé). Pas de base de données.
- Ingrédients : **API Claude**, appelée par une fonction serveur (la clé n'est jamais envoyée au navigateur).
- Accès : **un mot de passe familial**.

---

## Mise en ligne

### 0. Comptes nécessaires (tous perso)

- GitHub : https://github.com
- Vercel : https://vercel.com (s'inscrire avec GitHub, offre Hobby)
- Anthropic Console : https://console.anthropic.com → créer une **clé API** et fixer un **plafond de dépense mensuel** (Settings > Limits).

### 1. Mettre le projet sur GitHub

1. Sur https://github.com/new, crée un dépôt **privé** et **vide** (sans README), par exemple `menu-de-la-semaine`.
2. Dans le dossier du projet :

```bash
git init
git add .
git commit -m "Première version"
git branch -M main
git remote add origin https://github.com/TON-COMPTE/menu-de-la-semaine.git
git push -u origin main
```

### 2. Créer le projet sur Vercel

1. Vercel → **Add New… → Project** → importe le dépôt `menu-de-la-semaine`.
2. *Framework Preset* : **Other**. Ne change rien d'autre → **Deploy**.
   (L'appli n'est pas encore utilisable : il manque le stockage et les variables.)

### 3. Ajouter le stockage

Dans le projet Vercel : onglet **Storage → Create → Blob** → accès **Private** → connecte-le au projet (tous les environnements).
Vercel ajoute lui-même les identifiants au projet, rien à copier.

### 4. Ajouter les variables d'environnement

Projet Vercel → **Settings → Environment Variables** :

| Nom | Valeur |
|---|---|
| `ANTHROPIC_API_KEY` | ta clé API Anthropic |
| `FAMILY_PASSWORD` | un mot de passe long (ex. 4 mots au hasard) à partager avec la famille |

Facultatif : `ANTHROPIC_MODEL` (par défaut `claude-sonnet-5-5`, pour les photos et les pages de recette) et `ANTHROPIC_MODEL_FAST` (par défaut `claude-haiku-5-5`, pour les plats tapés par leur nom).

### 5. Redéployer

**Deployments** → menu « … » du dernier déploiement → **Redeploy**.

### 6. Utiliser

Ouvre l'adresse `https://….vercel.app`, entre le mot de passe familial.
Sur téléphone : **Partager → Sur l'écran d'accueil** (iPhone) ou **Ajouter à l'écran d'accueil** (Android) pour l'avoir comme une appli.

Ensuite, **chaque `git push` sur `main` redéploie automatiquement**.

### Sans GitHub

```bash
npm install
npx vercel          # crée le projet et le met en ligne
npx vercel --prod   # version de production
```
Puis étapes 3 à 5 dans le tableau de bord Vercel.

---

## Développement en local

```bash
npm install
npx vercel link                 # relie le dossier au projet Vercel
npx vercel env pull .env.local  # récupère les variables (dont l'accès Blob)
npx vercel dev                  # http://localhost:3000
npm test                        # tests unitaires
```

## Structure

```
public/index.html        l'appli (une seule page, sans framework)
public/manifest…, icon…  icône et installation sur l'écran d'accueil
api/week.js              GET/POST d'une semaine (fichier weeks/AAAA-MM-JJ.json)
api/ingredients.js       ingrédients à partir d'un nom, d'un lien ou d'une photo
lib/model.js             format des données, rayons, ingrédients « au besoin »
lib/store.js             lecture/écriture dans Vercel Blob (avec gestion des modifications simultanées)
lib/claude.js            appel à l'API Claude
lib/fetch-page.js        lecture sécurisée des pages de recette
tests/                   tests unitaires (node --test)
```

## Fonctionnement

- **Semaine** : un fichier `weeks/AAAA-MM-JJ.json` (date du lundi) contient le nombre de personnes, les repas, les cases cochées et les ingrédients « au besoin » ajoutés aux courses.
- **Enregistrement** : l'appli envoie de petites opérations (« ajoute ce repas », « coche cet article »…) que le serveur fusionne dans le fichier. Si deux personnes enregistrent au même moment, le serveur relit et réapplique : rien n'est écrasé.
- **Synchro** : l'appli recharge la semaine quand on revient dessus et toutes les 60 s quand elle est affichée.
- **Liens de recette** : le serveur lit la page ; la plupart des sites (Marmiton, 750g, Cuisine AZ…) publient leurs ingrédients en données structurées, repris tels quels. À défaut, Claude lit le texte de la page ; en dernier recours, il devine le plat à partir des mots du lien.
- **Photos** : envoyées à Claude pour lire la recette, **pas conservées**.
- **Ingrédients « au besoin »** (sel, poivre, huile, épices…) : hors liste de courses par défaut, ajoutables d'un clic.

## Sécurité

- La clé Anthropic et le mot de passe restent dans les variables Vercel : **ne jamais les mettre dans le code ni sur GitHub** (`.env*` est ignoré par git).
- Le mot de passe est mémorisé sur chaque appareil qui s'est connecté. En cas de doute, change `FAMILY_PASSWORD` sur Vercel puis redéploie : tout le monde devra le ressaisir.
- La lecture des liens refuse les adresses internes et limite taille et durée.
- Fixe un plafond de dépense sur la console Anthropic.

## Coûts et limites

- **Vercel Hobby** : gratuit pour un usage personnel non commercial ; si un quota mensuel est dépassé, le service concerné est suspendu jusqu'au mois suivant (pas de facture).
- **Vercel Blob** : le quota gratuit inclut un volume limité d'écritures par mois. Chaque enregistrement (repas, case cochée — regroupés par paquets d'une demi-seconde) compte pour une écriture. Pour une famille, ça passe largement ; surveille l'onglet *Usage* les premières semaines.
- **API Claude** : facturée à l'usage, quelques centimes au plus par recette.
- Vérifie les quotas à jour sur https://vercel.com/pricing.
