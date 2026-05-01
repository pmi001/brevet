# Soutien scolaire 3e

Application web de soutien scolaire pour une classe de 3e, générée par Mistral Large et déployable sur Docker, Synology et GitHub Container Registry.

## Déploiement local

```bash
cp .env.example .env
docker compose up --build
```

Accès local:
- application: `http://localhost:8000`
- santé: `http://localhost:8000/healthz`

## Déploiement avec GitHub

Le dépôt est prêt pour un flux GitHub Actions + GHCR:

1. Tu crées un dépôt GitHub et tu y pousses le code.
2. À chaque push sur `main`, GitHub Actions build l'image Docker.
3. L'image est poussée dans GitHub Container Registry (`ghcr.io`).
4. Ton Synology tire l'image et redémarre le conteneur.

Le workflow est dans:
- [`.github/workflows/docker-publish.yml`](./.github/workflows/docker-publish.yml)

## Déploiement Synology via GHCR

Le fichier prévu pour le NAS est:
- [`docker-compose.synology.yml`](./docker-compose.synology.yml)

### 1. Préparer le NAS

1. Installe `Container Manager` sur Synology.
2. Crée un dossier de travail, par exemple:
   - `/volume1/docker/soutien-scolaire`
3. Copie le projet dans ce dossier.
4. Crée un fichier `.env` à partir de [`.env.example`](./.env.example).
5. Renseigne au minimum:
   - `MISTRAL_API_KEY=...`
   - `GHCR_IMAGE=ghcr.io/OWNER/REPO:latest`

Remplace `OWNER/REPO` par ton chemin GitHub réel.

### 2. Si l’image GHCR est privée

Crée un token GitHub avec le scope:
- `read:packages`

Puis connecte le Synology à `ghcr.io` avec ce compte/token dans `Container Manager`.

### 3. Lancer sur le NAS

```bash
docker compose -f docker-compose.synology.yml up -d
```

### 4. Mettre à jour

Après un nouveau push sur `main`:

```bash
docker compose -f docker-compose.synology.yml pull
docker compose -f docker-compose.synology.yml up -d
```

### 5. Accès conseillé

Le compose Synology expose le service sur `127.0.0.1:8000`.
Le plus propre est de créer un reverse proxy DSM vers ce port, par exemple:
- `https://soutien.tondomaine.fr` -> `http://127.0.0.1:8000`

## Notes importantes

- Ne mets jamais `MISTRAL_API_KEY` dans GitHub.
- Garde le reverse proxy Synology devant l’application si tu veux du HTTPS.
- Le port d’écoute interne du conteneur est `8000`.
