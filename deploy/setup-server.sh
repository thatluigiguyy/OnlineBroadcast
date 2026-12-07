#!/usr/bin/env bash
# OnlineBroadcast server - one-shot setup for a fresh Ubuntu 22.04/24.04 cloud server
# (made for Oracle Cloud "Always Free", works on any Ubuntu VPS).
#
#   curl -fsSL https://raw.githubusercontent.com/thatluigiguyy/OnlineBroadcast/main/deploy/setup-server.sh | sudo bash
#
# Installs Node.js 22, FFmpeg and Caddy (automatic HTTPS), runs the server as a
# systemd service, and gives it a free HTTPS address: https://<ip-with-dashes>.sslip.io
# Safe to run again: it updates the code and restarts.
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/thatluigiguyy/OnlineBroadcast.git}"
APP_DIR=/opt/onlinebroadcast
DATA_DIR=/var/lib/onlinebroadcast
SVC_USER=onlinebroadcast
export DEBIAN_FRONTEND=noninteractive

log() { echo -e "\n\033[1;37m==> $*\033[0m"; }

if [ "$(id -u)" -ne 0 ]; then echo "Run with sudo." >&2; exit 1; fi

log "Installing system packages"
apt-get update -y
apt-get install -y ca-certificates curl gnupg git ffmpeg debian-keyring debian-archive-keyring apt-transport-https iptables-persistent

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  log "Installing Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

if ! command -v caddy >/dev/null; then
  log "Installing Caddy (automatic HTTPS)"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

log "Getting the OnlineBroadcast code"
id -u "$SVC_USER" >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$SVC_USER"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" fetch --depth 1 origin main
  git -C "$APP_DIR" reset --hard origin/main
else
  rm -rf "$APP_DIR"
  git clone --depth 1 "$REPO_URL" "$APP_DIR"
fi
(cd "$APP_DIR/server" && npm ci --omit=dev --no-audit --no-fund)
mkdir -p "$DATA_DIR"
chown -R "$SVC_USER:$SVC_USER" "$APP_DIR" "$DATA_DIR"

log "Working out the public address"
PUBLIC_IP="$(curl -4 -fsS https://api.ipify.org || curl -4 -fsS https://ifconfig.me)"
HOST="${PUBLIC_HOST:-${PUBLIC_IP//./-}.sslip.io}"
echo "Public IP: $PUBLIC_IP   HTTPS host: $HOST"

log "Creating the OnlineBroadcast service"
cat > /etc/systemd/system/onlinebroadcast.service <<EOF
[Unit]
Description=OnlineBroadcast streaming server
After=network-online.target
Wants=network-online.target

[Service]
User=$SVC_USER
WorkingDirectory=$APP_DIR/server
Environment=NODE_ENV=production
Environment=PORT=8080
Environment=RTMP_PORT=1935
Environment=DATA_DIR=$DATA_DIR
Environment=PUBLIC_RTMP=rtmp://$PUBLIC_IP:1935/live
Environment=WEB_DIST=/nonexistent
ExecStart=/usr/bin/node src/index.js
Restart=always
RestartSec=3
# hardening
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$DATA_DIR
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF

log "Configuring HTTPS (Caddy)"
cat > /etc/caddy/Caddyfile <<EOF
$HOST {
	encode gzip
	reverse_proxy 127.0.0.1:8080
}
EOF

log "Opening firewall ports 80, 443 (website) and 1935 (streaming)"
# Oracle's Ubuntu images end the INPUT chain with a REJECT rule, so insert our rules before it.
for p in 80 443 1935; do
  if ! iptables -C INPUT -p tcp --dport "$p" -j ACCEPT 2>/dev/null; then
    n="$(iptables -L INPUT --line-numbers -n | awk '/REJECT/ {print $1; exit}')"
    if [ -n "$n" ]; then iptables -I INPUT "$n" -p tcp --dport "$p" -j ACCEPT; else iptables -A INPUT -p tcp --dport "$p" -j ACCEPT; fi
  fi
done
netfilter-persistent save >/dev/null 2>&1 || true
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp; ufw allow 443/tcp; ufw allow 1935/tcp
fi

systemctl daemon-reload
systemctl enable --now onlinebroadcast
systemctl restart onlinebroadcast
systemctl enable caddy
systemctl restart caddy

log "Checking the server"
for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:8080/api/health >/dev/null; then break; fi
  sleep 1
done
curl -fsS http://127.0.0.1:8080/api/health && echo

cat > /root/onlinebroadcast.txt <<EOF
OnlineBroadcast server
  Website API (put in config.json): https://$HOST
  RTMP for streamers:               rtmp://$PUBLIC_IP:1935/live
  Logs:    journalctl -u onlinebroadcast -f
  Update:  curl -fsSL https://raw.githubusercontent.com/thatluigiguyy/OnlineBroadcast/main/deploy/setup-server.sh | sudo bash
EOF
cat /root/onlinebroadcast.txt
echo
echo "Done. HTTPS can take a minute to activate the first time."
