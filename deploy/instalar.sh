#!/usr/bin/env bash
# Rise Terminal · instalación en un VPS con Ubuntu 22.04 o 24.04 (por ejemplo, Contabo)
# Uso (como root):  bash instalar.sh terminal.tudominio.com https://github.com/USUARIO/rise-terminal-app.git
# Sin dominio propio se puede usar la IP con sslip.io:  bash instalar.sh 1-2-3-4.sslip.io <repo>
# Volver a ejecutarlo actualiza la app sin perder los datos ni las claves.
set -euo pipefail

DOMAIN="${1:-}"
REPO="${2:-}"
APP_DIR=/opt/rise-terminal
DATA_DIR=/var/lib/rise-terminal
ENV_FILE=/etc/rise-terminal.env
PORT=3000

[ "$(id -u)" -eq 0 ] || { echo "Ejecútalo como root (sudo bash instalar.sh ...)"; exit 1; }
[ -n "$DOMAIN" ] && [ -n "$REPO" ] || { echo "Uso: bash instalar.sh DOMINIO URL_DEL_REPOSITORIO"; exit 1; }
grep -qi ubuntu /etc/os-release || echo "Aviso: probado en Ubuntu; en otro sistema puede fallar."

echo "== Comprobando que los puertos 80 y 443 están libres"
if ss -ltnp | grep -E ':(80|443)\s' | grep -vq caddy; then
  echo "Hay otro programa usando el puerto 80 o 443 (por ejemplo nginx o apache):"
  ss -ltnp | grep -E ':(80|443)\s'
  echo "Páralo o avísame para configurarlo junto a lo que ya tienes. No se ha cambiado nada."
  exit 1
fi

echo "== Instalando paquetes básicos"
apt-get update -y
apt-get install -y curl git ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 18 ]; then
  echo "== Instalando Node.js 20"
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

if ! command -v caddy >/dev/null; then
  echo "== Instalando Caddy (HTTPS automático)"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

echo "== Descargando la app"
id rise >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin rise
git config --global --add safe.directory "$APP_DIR"
if [ -d "$APP_DIR/.git" ]; then git -C "$APP_DIR" pull --ff-only; else git clone "$REPO" "$APP_DIR"; fi
cd "$APP_DIR" && npm ci --omit=dev
mkdir -p "$DATA_DIR" && chown -R rise:rise "$DATA_DIR" "$APP_DIR"

if [ ! -f "$ENV_FILE" ]; then
  echo "== Generando claves de avisos y contraseña de administración"
  KEYS=$(cd "$APP_DIR" && npx --yes web-push generate-vapid-keys --json)
  PUB=$(node -e "console.log(JSON.parse(process.argv[1]).publicKey)" "$KEYS")
  PRIV=$(node -e "console.log(JSON.parse(process.argv[1]).privateKey)" "$KEYS")
  cat > "$ENV_FILE" <<EOF
PORT=$PORT
DATA_FILE=$DATA_DIR/db.json
VAPID_PUBLIC_KEY=$PUB
VAPID_PRIVATE_KEY=$PRIV
VAPID_CONTACT=mailto:admin@$DOMAIN
ADMIN_TOKEN=$(openssl rand -hex 24)
MAX_KEYS=500
EOF
  chmod 600 "$ENV_FILE"
fi

echo "== Creando el servicio"
cat > /etc/systemd/system/rise-terminal.service <<EOF
[Unit]
Description=Rise Terminal
After=network.target

[Service]
User=rise
WorkingDirectory=$APP_DIR
EnvironmentFile=$ENV_FILE
ExecStart=$(command -v node) server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now rise-terminal
systemctl restart rise-terminal

echo "== Configurando HTTPS para $DOMAIN"
if ! grep -q "^$DOMAIN {" /etc/caddy/Caddyfile 2>/dev/null; then
  # Sustituye la página de ejemplo de Caddy, si es lo único que hay.
  grep -q "^:80 {" /etc/caddy/Caddyfile 2>/dev/null && : > /etc/caddy/Caddyfile
  printf '\n%s {\n\tencode gzip\n\treverse_proxy localhost:%s\n}\n' "$DOMAIN" "$PORT" >> /etc/caddy/Caddyfile
fi
systemctl reload caddy || systemctl restart caddy

if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow 80/tcp; ufw allow 443/tcp; fi

sleep 2
echo
if curl -fsS "http://localhost:$PORT/api/state" >/dev/null; then echo "Rise Terminal funcionando."; else echo "La app no responde: revisa con  journalctl -u rise-terminal -n 50"; fi
echo "Dirección:  https://$DOMAIN"
echo "Contraseña de administración (guárdala):  $(grep ADMIN_TOKEN "$ENV_FILE" | cut -d= -f2)"
