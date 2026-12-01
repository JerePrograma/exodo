#!/usr/bin/env bash
set -euo pipefail
umask 077

repository='https://github.com/JerePrograma/exodo.git'
revision='1d3d72a13015d7c0592fd9768d738db11d64dcbe'
app_dir="$HOME/exodo-vps"
port=''
seed_input=''
images_input=''
empty=0
prepare_only=0

die() {
  printf 'Éxodo: %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'HELP'
Uso: ./inicializar-vps.sh [--dir CARPETA] [--port PUERTO]
                          [--seed ARCHIVO | --empty] [--images CARPETA]
                          [--prepare-only]

  --dir CARPETA    Carpeta de instalación. Predeterminada: ~/exodo-vps.
  --port PUERTO    Puerto local del VPS. Predeterminado: 3148.
  --seed ARCHIVO   Copia el seed.json privado en la primera ejecución.
  --empty          Inicia una instalación de prueba con el padrón vacío.
  --images CARPETA Copia los originales 1.png a 6.png, si están disponibles.
  --prepare-only   Prepara archivos y datos sin construir ni iniciar Docker.
  --help           Muestra esta ayuda.

La primera ejecución necesita --seed ARCHIVO o --empty. Los pagos, los
códigos familiares y el acceso del panel quedan en data/state.
HELP
}

while (($#)); do
  case "$1" in
    --dir|--port|--seed|--images)
      (($# >= 2)) && [[ -n "$2" && "$2" != --* ]] || die "Falta el valor de $1."
      case "$1" in
        --dir) app_dir="$2" ;;
        --port) port="$2" ;;
        --seed) seed_input="$2" ;;
        --images) images_input="$2" ;;
      esac
      shift 2
      ;;
    --empty) empty=1; shift ;;
    --prepare-only) prepare_only=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "Opción desconocida: $1. Usá --help." ;;
  esac
done

[[ "$(uname -s)" == Linux ]] || die 'Ejecutá este script en Linux.'
[[ "$empty" == 0 || -z "$seed_input" ]] || die 'Elegí --seed o --empty.'
[[ -z "$seed_input" || -f "$seed_input" ]] || die 'El archivo indicado con --seed no existe.'
[[ -z "$images_input" || -d "$images_input" ]] || die 'La carpeta indicada con --images no existe.'
command -v git >/dev/null || die 'Instalá Git antes de iniciar.'
if [[ "$prepare_only" == 0 ]]; then
  command -v docker >/dev/null || die 'Instalá Docker con el complemento Compose.'
  docker compose version >/dev/null || die 'No está disponible docker compose.'
  docker info >/dev/null 2>&1 || die 'Iniciá Docker y comprobá que tu usuario tenga acceso.'
fi

mkdir -p -- "$app_dir"
app_dir="$(cd -- "$app_dir" && pwd -P)"
compose_file="$app_dir/compose.yaml"
env_file="$app_dir/compose.env"
marker="$app_dir/.exodo-vps"
build_dir="$app_dir/build"
cache_dir="$app_dir/git-cache"
data_dir="$app_dir/data"
state_dir="$data_dir/state"
images_dir="$data_dir/source-images"
seed_target="$data_dir/seed.json"

if [[ -e "$compose_file" && ! -f "$marker" ]]; then
  die "Ya existe un compose.yaml ajeno en $app_dir. Elegí otra carpeta."
fi
if [[ ! -f "$seed_target" && -z "$seed_input" && "$empty" == 0 ]]; then
  die 'Para la primera ejecución, indicá --seed /ruta/seed.json o usá --empty para probar.'
fi

if [[ -z "$port" && -f "$env_file" ]]; then
  port="$(sed -n 's/^EXODO_PORT=//p' "$env_file")"
fi
port="${port:-3148}"
[[ "$port" =~ ^[1-9][0-9]{0,4}$ ]] && ((port >= 1024 && port <= 65535)) \
  || die 'El puerto debe estar entre 1024 y 65535.'
uid="$(id -u)"
gid="$(id -g)"
if [[ "$uid" == 0 ]]; then
  uid=1000
  gid=1000
fi
read -r instance_id _ < <(printf '%s' "$app_dir" | cksum)
project="exodo-$instance_id"

mkdir -p -- "$build_dir" "$cache_dir" "$state_dir" "$images_dir"
: > "$marker"
git -C "$cache_dir" init --quiet
if ! git -C "$cache_dir" cat-file -e "$revision^{commit}" 2>/dev/null; then
  git -C "$cache_dir" fetch --quiet --no-tags --depth=1 "$repository" "$revision"
fi
git -C "$cache_dir" archive "$revision" -- \
  domain.mjs index.html package.json package-lock.json public seed.example.json server.mjs src tsconfig.json \
  | tar -x -C "$build_dir"

copy_data_once() {
  local source="$1" destination="$2" temporary
  if [[ -e "$destination" ]]; then
    cmp -s -- "$source" "$destination" || die "Ya existe $destination y tiene contenido diferente."
    return
  fi
  temporary="$(mktemp -- "$destination.incoming.XXXXXX")"
  install -m 600 -- "$source" "$temporary"
  if ((EUID == 0)); then chown "$uid:$gid" -- "$temporary"; fi
  mv -n -- "$temporary" "$destination"
  if [[ -e "$temporary" ]]; then
    cmp -s -- "$source" "$destination" || die "Otro proceso modificó $destination."
    rm -f -- "$temporary"
  fi
}

if [[ -n "$seed_input" ]]; then
  copy_data_once "$seed_input" "$seed_target"
elif [[ "$empty" == 1 ]]; then
  copy_data_once "$build_dir/seed.example.json" "$seed_target"
fi
if [[ -n "$images_input" ]]; then
  for number in 1 2 3 4 5 6; do
    source="$images_input/$number.png"
    if [[ -f "$source" ]]; then copy_data_once "$source" "$images_dir/$number.png"; fi
  done
fi
if ((EUID == 0)); then chown "$uid:$gid" -- "$seed_target" "$images_dir" "$state_dir"; fi

cat > "$build_dir/Dockerfile" <<'DOCKERFILE'
FROM node:24.18.0-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json ./
COPY public ./public
COPY src ./src
RUN npm run build && chmod -R a+rX dist

FROM node:24.18.0-bookworm-slim@sha256:6f7b03f7c2c8e2e784dcf9295400527b9b1270fd37b7e9a7285cf83b6951452d
WORKDIR /app
ENV NODE_ENV=production
COPY --chmod=0644 domain.mjs server.mjs ./
COPY --from=build /app/dist ./dist
USER node
CMD ["sh", "-c", "umask 077; exec node server.mjs"]
DOCKERFILE

cat > "$build_dir/.dockerignore" <<'DOCKERIGNORE'
*
!package.json
!package-lock.json
!index.html
!tsconfig.json
!domain.mjs
!server.mjs
!public/
!public/**
!src/
!src/**
DOCKERIGNORE

printf 'EXODO_PORT=%s\nEXODO_UID=%s\nEXODO_GID=%s\n' "$port" "$uid" "$gid" > "$env_file"
cat > "$compose_file" <<'COMPOSE'
services:
  exodo:
    build: ./build
    # El servidor actual escucha exclusivamente en 127.0.0.1.
    network_mode: host
    user: "${EXODO_UID}:${EXODO_GID}"
    restart: unless-stopped
    init: true
    read_only: true
    cap_drop: [ALL]
    security_opt:
      - no-new-privileges:true
    environment:
      EXODO_DEMO_PORT: "${EXODO_PORT}"
      EXODO_DEMO_SEED_PATH: /data/seed.json
      EXODO_DEMO_STATE_DIR: /data/state
    volumes:
      - ./data/seed.json:/data/seed.json:ro
      - ./data/state:/data/state
      - ./data/source-images:/app/source-images:ro
    healthcheck:
      test:
        - CMD
        - node
        - -e
        - "fetch('http://127.0.0.1:' + process.env.EXODO_DEMO_PORT + '/api/public').then(response => process.exit(response.ok ? 0 : 1), () => process.exit(1))"
      interval: 5s
      timeout: 3s
      retries: 12
COMPOSE

if [[ "$prepare_only" == 1 ]]; then
  printf 'Archivos listos en %s. Para iniciar, volvé a ejecutar el script sin --prepare-only.\n' "$app_dir"
  exit 0
fi

export EXODO_PORT="$port" EXODO_UID="$uid" EXODO_GID="$gid"
compose=(docker compose --project-name "$project" --env-file "$env_file" --file "$compose_file")
"${compose[@]}" config --quiet
"${compose[@]}" up --detach --build --wait --wait-timeout 120

printf 'Éxodo está disponible dentro del VPS en http://127.0.0.1:%s/\n' "$port"
printf 'Datos persistentes: %s\n' "$data_dir"
printf 'Acceso privado del panel: %s/panel-url.txt\n' "$state_dir"
printf 'Túnel desde tu equipo: ssh -N -L %s:127.0.0.1:%s usuario@TU_VPS\n' "$port" "$port"

