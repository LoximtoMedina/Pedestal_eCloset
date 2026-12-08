# Despliegue con Docker

El backend sirve el frontend compilado, así que todo corre en un solo contenedor HTTP.

## Requisitos

- Docker Desktop con Docker Compose v2.
- Una cuenta de Cloudinary (el almacenamiento de imágenes es externo).

## Puesta en marcha

```bash
cp .env.example .env
# Edita .env: SA_PASSWORD, DB_PASSWORD, JWT_KEY y Cloudinary
docker compose up -d --build
```

Abre `http://localhost:8080`.

El arranque es así:

1. `db`: SQL Server 2022 con un volumen persistente (`mssql-data`).
2. `db-init`: espera a que SQL Server esté listo, ejecuta
   `backend/query/Pedestal_eCloset.sql`, luego `deploy/db/02-mejoras.sql`
   (usuario de la aplicación, tablas y vista nuevas) y por último
   `deploy/db/03-images.sql` (fotos de los productos de demostración).
3. `api`: espera a que `db-init` termine, arranca el API en el puerto 8080 y
   sirve el frontend compilado desde `wwwroot`.

Comandos útiles:

```bash
docker compose logs -f api       # ver el API
docker compose logs -f db-init   # ver la inicialización
docker compose down              # detener
docker compose down -v           # detener y borrar la base (¡se pierden datos!)
```

## Variables de entorno (`.env`)

| Variable | Para qué |
|---|---|
| `SA_PASSWORD` | Contraseña de `sa`, solo para inicializar la base |
| `DB_USER` / `DB_PASSWORD` | Usuario que usa el API (se crea en `02-mejoras.sql`) |
| `DB_PORT` | Puerto del host para SSMS (por defecto 1433) |
| `API_PORT` | Puerto público del API/frontend (por defecto 8080) |
| `PUBLIC_ORIGIN` | Origen permitido por CORS si pones un proxy/dominio |
| `JWT_KEY` | Clave de firma del JWT (mínimo 32 caracteres) |
| `JWT_ISSUER` / `JWT_AUDIENCE` | Emisor y audiencia del token |
| `CLOUDINARY_*` | Credenciales de Cloudinary |
| `IMAGE_NAME` | Etiqueta de la imagen local o de GHCR |

No subas `.env` al repositorio (ya está en `.gitignore`).

## HTTPS

El contenedor escucha HTTP en 8080. Para producción ponlo detrás de Nginx,
Caddy, Traefik o el proxy del hosting y termina allí el TLS. El backend ya
procesa `X-Forwarded-For` y `X-Forwarded-Proto`.

## GitHub Container Registry (GHCR)

El workflow `.github/workflows/docker-publish.yml` compila la imagen y la publica
en GHCR en cada push a `main`, `restructuring`, tags `v*` o ejecución manual.

- Imagen: `ghcr.io/<owner>/<repo>` (el workflow la pasa a minúsculas).
- Tags: rama, `sha-...` y `latest` en la rama por defecto.
- Usa el `GITHUB_TOKEN` del repositorio; no hay que crear secretos extra.
- En GitHub: **Settings → Actions → General → Workflow permissions** debe permitir
  lectura y escritura de paquetes (`Read and write permissions`).

Para usar la imagen publicada:

```bash
docker pull ghcr.io/<owner>/<repo>:latest
```

Y en `.env`:

```env
IMAGE_NAME=ghcr.io/<owner>/<repo>:latest
```

## Notas

- La base se inicializa con los datos de demostración del script.
- El frontend local sigue usando Vite (`npm run dev`); la copia estática solo se
  genera dentro de la imagen Docker.
- Si cambias el esquema, agrega la migración a `deploy/db/02-mejoras.sql` y
  recrea el contenedor de inicialización: `docker compose up -d --build`.
- Si agregas una migración que no es idempotente, borra el volumen
  (`docker compose down -v`) antes de volver a levantar.
