#!/usr/bin/env bash
# Intended only for a fresh, dedicated Ubuntu 24.04 ARM64 VM.
set -euo pipefail
cd /opt/visioncart
if [ "$EUID" != 0 ] || [ "$(uname -m)" != aarch64 ]; then
  echo 'Run with sudo on the Oracle A1 VM.' >&2; exit 1
fi
ip=${1:?Supply the Oracle public IPv4 address}
email=${2:?Supply your certificate contact email}
python3 - "$ip" <<'PY'
import ipaddress, sys
if not ipaddress.IPv4Address(sys.argv[1]).is_global:
    raise SystemExit("Supply a public IPv4 address, not the private VNIC address.")
PY
if [ -f .env ] && ! grep -qxF "PUBLIC_IP=$ip" .env; then
  echo 'IP has changed. Check the existing deployment before replacing its configuration.' >&2
  exit 1
fi
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y docker.io docker-compose-v2 ca-certificates curl openssl
systemctl enable --now docker
printf 'PUBLIC_IP=%s\n' "$ip" > .env
if [ ! -e private.env ]; then
  (umask 077; printf 'ADMIN_PASSWORD=%s\nSTAFF_PASSWORD=%s\n' "$(openssl rand -hex 24)" "$(openssl rand -hex 24)" > private.env)
fi
chmod 600 private.env
mkdir -p nginx
cp http.conf nginx/http.conf
docker compose config --quiet
docker compose build api
docker compose build web
docker compose up -d --wait --wait-timeout 420 api web gateway
docker compose run --rm --no-deps certbot certonly --non-interactive --agree-tos \
  --email "$email" --cert-name visioncart --preferred-profile shortlived \
  --webroot --webroot-path /var/www/acme --ip-address "$ip" --keep-until-expiring
sed "s/PUBLIC_IP/$ip/g" site.template > nginx/https.conf
docker compose exec -T gateway nginx -t
docker compose exec -T gateway nginx -s reload
install -m 0644 visioncart-renew.service visioncart-renew.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now visioncart-renew.timer
curl --fail --show-error --silent --retry 8 --retry-all-errors --retry-delay 3 --connect-to "$ip:443:127.0.0.1:443" "https://$ip/ready"
echo
curl --fail --silent --show-error --connect-to "$ip:443:127.0.0.1:443" "https://$ip/login" -o /dev/null
echo "Ready. Open https://$ip/login from an allowed network."
