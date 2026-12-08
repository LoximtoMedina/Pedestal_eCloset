# Guía de despliegue — Pedestal eCloset

El API .NET sirve el frontend compilado. Por defecto, cuando corre en un
contenedor/servidor usa la base externa definida en `SERVER_DB_CONNECTION`. En
local usa `ConnectionStrings:DefaultConnection` (`localhost` o User Secrets).
El compose también incluye un SQL Server local **opcional** (perfil `local-db`).

## 1. Arquitectura

```
Internet / proxy HTTPS
        │
        ▼
   api:8080  (ASP.NET + React en wwwroot)
        │
        ├──► base externa (SERVER_DB_CONNECTION)
        │
        └──► db:1433 (solo perfil local-db)
                 ▲
                 │
              db-init (esquema + usuario; termina y se apaga)
```

- `api`: en servidor usa `SERVER_DB_CONNECTION`; si está vacía, cae a la base
  local. En `dotnet run` usa `ConnectionStrings:DefaultConnection`.
- `db` / `db-init`: opcionales, solo con `--profile local-db`.

## 2. Requisitos

- Docker Engine 24+ y Docker Compose v2.
- 2 GB de RAM como mínimo (recomendado 4 GB).
- Una cuenta de Cloudinary.
- Opcional: dominio y un proxy (Nginx/Caddy/Traefik) para HTTPS.

## 3. Variables de entorno

```bash
cp .env.example .env
chmod 600 .env
```

Edita `.env`:

| Variable | Ejemplo / nota |
|---|---|
| `SERVER_DB_CONNECTION` | Cadena de la base externa que usa el API en el servidor. Si se deja vacía, usa la base local. |
| `SA_PASSWORD` | Contraseña fuerte para `sa` (solo perfil `local-db`) |
| `DB_USER` | `pedestal_app` (solo perfil `local-db`) |
| `DB_PASSWORD` | Contraseña del usuario del API local (solo perfil `local-db`) |
| `DB_PORT` | `1433` (solo perfil `local-db`; no lo expongas en producción) |
| `API_PORT` | `8080` |
| `PUBLIC_ORIGIN` | `https://tudominio.com` si hay proxy; si no, `http://localhost:8080` |
| `JWT_KEY` | Mínimo 32 caracteres. Genera una con `openssl rand -base64 48` |
| `JWT_ISSUER` | `PedestalApi` |
| `JWT_AUDIENCE` | `PedestalClient` |
| `CLOUDINARY_CLOUD_NAME` | Tu cloud name |
| `CLOUDINARY_API_KEY` | Tu API key |
| `CLOUDINARY_API_SECRET` | Tu API secret (solo servidor) |
| `CLOUDINARY_FOLDER` | `pedestal` |
| `IMAGE_NAME` | `ghcr.io/loximtomedia/pedestal_ecloset:latest` o `pedestal-ecloset:latest` |

> No subas `.env` al repositorio. Ya está en `.gitignore`.

## 4. Primer despliegue

### Opción A — construir la imagen en el servidor

```bash
git clone https://github.com/LoximtoMedina/Pedestal_eCloset.git
cd Pedestal_eCloset
cp .env.example .env
nano .env
docker compose up -d --build
```

Por defecto solo se levanta `api` y usa la base externa de
`SERVER_DB_CONNECTION`.

¿Quieres una base local en Docker? Deja `SERVER_DB_CONNECTION=` vacía en `.env`
y usa el perfil:

```bash
docker compose --profile local-db up -d --build
docker compose logs -f db-init
```

### Opción B — usar la imagen publicada en GHCR

1. Espera a que termine el workflow **Build and publish image** en GitHub Actions.
2. Autentica Docker contra GHCR (si el paquete es privado):

   ```bash
   echo "$GHCR_TOKEN" | docker login ghcr.io -u TU_USUARIO --password-stdin
   ```

   El token es un PAT con permiso `read:packages`.

3. En `.env`:

   ```env
   IMAGE_NAME=ghcr.io/loximtomedia/pedestal_ecloset:latest
   ```

4. Descarga y levanta (sin compilar):

   ```bash
   docker pull ghcr.io/loximtomedia/pedestal_ecloset:latest
   docker compose up -d --no-build
   ```

### Verificar

```bash
docker compose ps
docker compose logs -f api
curl -I http://localhost:8080
```

Abre `http://localhost:8080`.

La primera vez tarda varios minutos: SQL Server arranca, se crea la base y se
cargan los datos de demostración.

Credenciales de demostración: `admin@pedestal.hn` / `Pedestal.Admin2026`.
**Cámbialas en cuanto termines el despliegue.**

## 5. HTTPS y proxy inverso

El contenedor escucha HTTP. En producción ponlo detrás de un proxy y termina el
TLS allí. El API ya respeta `X-Forwarded-Proto` y `X-Forwarded-For`.

### Nginx

```nginx
server {
    listen 80;
    server_name tudominio.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name tudominio.com;

    ssl_certificate     /etc/letsencrypt/live/tudominio.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tudominio.com/privkey.pem;

    # La subida de imágenes admite hasta 8 MB.
    client_max_body_size 10M;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Caddy

```caddyfile
tudominio.com {
    reverse_proxy 127.0.0.1:8080
}
```

Después del proxy, actualiza en `.env`:

```env
PUBLIC_ORIGIN=https://tudominio.com
```

y reinicia el API:

```bash
docker compose up -d
```

## 6. Seguridad

- No expongas SQL Server a Internet. En producción, quita el mapeo de `DB_PORT`
  o bíndalo a localhost:

  ```yaml
  ports:
    - "127.0.0.1:${DB_PORT:-1433}:1433"
  ```

- Si el proxy corre en el mismo servidor, haz lo mismo con el API:

  ```yaml
  ports:
    - "127.0.0.1:${API_PORT:-8080}:8080"
  ```

- Abre solo 80/443 en el firewall.
- Usa contraseñas distintas para `sa` y `DB_USER`.
- `JWT_KEY` debe ser larga y única; cambiarla invalida las sesiones actuales.
- No pongas secretos en `appsettings.json`.
- Cambia la contraseña del admin de demostración.
- Haz copias de seguridad de la base y del volumen de Cloudinary.

## 7. Actualizar la aplicación

### Construyendo en el servidor

```bash
git pull
docker compose up -d --build
```

### Con la imagen de GHCR

```bash
docker compose pull
docker compose up -d --no-build
```

`db-init` solo se ejecuta con el perfil `local-db`; aplica el script único
(idempotente), el usuario de la aplicación y las imágenes. Si cambias el esquema,
edita los archivos de `backend/query/Base de datos/`, regenera el script único y
reconstruye la imagen:

## 8. Copias de seguridad

Backup de SQL Server:

```bash
docker compose exec -T db /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P "$SA_PASSWORD" -C \
  -Q "BACKUP DATABASE Pedestal_eCloset TO DISK='/var/opt/mssql/backup/pedestal.bak' WITH INIT"

docker compose cp db:/var/opt/mssql/backup/pedestal.bak ./pedestal.bak
```

Restaurar:

```bash
docker compose cp ./pedestal.bak db:/var/opt/mssql/backup/pedestal.bak
docker compose exec -T db /opt/mssql-tools18/bin/sqlcmd \
  -S localhost -U sa -P "$SA_PASSWORD" -C \
  -Q "RESTORE DATABASE Pedestal_eCloset FROM DISK='/var/opt/mssql/backup/pedestal.bak' WITH REPLACE"
```

Los datos persistentes están en el volumen `mssql-data`. Un
`docker compose down -v` borra todo; úsalo solo en desarrollo.

## 9. GitHub Actions / GHCR

Workflow: `.github/workflows/docker-publish.yml`.

- Se ejecuta en push a `main`, `restructuring`, tags `v*` y manualmente.
- Publica `ghcr.io/<owner>/<repo>` (nombre en minúsculas).
- Tags: rama, `sha-...` y `latest` en la rama por defecto.
- Usa `GITHUB_TOKEN`; no hace falta configurar secretos.
- Requiere **Settings → Actions → General → Workflow permissions →
  Read and write permissions**.

Imagen actual:

```
ghcr.io/loximtomedia/pedestal_ecloset:latest
```

## 10. Problemas frecuentes

| Síntoma | Qué revisar |
|---|---|
| `db-init` falla | `docker compose logs db-init`; contraseña de `sa`, que SQL Server esté listo, rutas de `deploy/db`. |
| `Login failed for user 'pedestal_app'` | `db-init` no terminó o `DB_PASSWORD` cambió; recrea el volumen o vuelve a correr `02-mejoras.sql`. |
| El API no arranca | Falta `JWT_KEY` o `ConnectionStrings__DefaultConnection`; revisa `docker compose logs api`. |
| 502 Bad Gateway | El proxy apunta a un puerto equivocado o el API no está arriba. |
| 404 al recargar una ruta | Falta `wwwroot` en la imagen o no se copió `frontend/dist`; revisa el Dockerfile. |
| Imágenes no suben | Faltan las variables `CLOUDINARY_*` o la carpeta no existe en Cloudinary. |
| No cargan estilos | El build del frontend no se copió a `wwwroot`; revisa que `frontend/dist/assets` exista en el contenedor. |
| 403 / Forbidden | El rol del usuario no tiene el permiso; revisa `RolePermission` y el alcance del token. |
| CORS | Si el frontend está en otro dominio, ajusta `PUBLIC_ORIGIN`. |
| Puerto ocupado | Cambia `API_PORT` o `DB_PORT` en `.env`. |

## 11. Comandos útiles

```bash
docker compose ps
docker compose logs -f api
docker compose logs -f db-init
docker compose restart api
docker compose down
docker compose down -v          # borra la base (solo desarrollo)
docker compose exec db /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$SA_PASSWORD" -C
```
