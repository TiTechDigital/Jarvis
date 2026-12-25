#!/bin/bash
# Turns a fresh Ubuntu server into a meeting point with HTTPS and a relay. Run it again after an update: it keeps the secret.
#   sudo meet/setup.sh meet.example.com
#   sudo LIMIT=50 meet/setup.sh meet.example.com      at most 50 Mbit/s for everybody together, otherwise 24
set -euo pipefail
NAME=${1:?Which name points to this server? For example: sudo meet/setup.sh meet.example.com}; HERE=$(cd "$(dirname "$0")" && pwd)
[ "$(id -u)" = 0 ] || { echo 'Run it with sudo.'; exit 1; }
if [ -s /etc/caddy/Caddyfile ] && ! grep -q 'TiJarvis' /etc/caddy/Caddyfile && grep -Eq '^\s*reverse_proxy' /etc/caddy/Caddyfile; then echo 'This server already serves something with Caddy. Set it up by hand, see README.md.'; exit 1; fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -q; apt-get install -yq --no-install-recommends nodejs caddy coturn curl ca-certificates
[ -n "$(swapon --show --noheadings)" ] || { fallocate -l 1G /swap && chmod 600 /swap && mkswap -q /swap && swapon /swap && echo '/swap none swap sw 0 0' >> /etc/fstab; }

install -d -m 755 /opt/meet; if [ -d /opt/meet/page ]; then find /opt/meet/page -delete; fi; cp "$HERE/server.js" /opt/meet/; cp -r "$HERE/page" /opt/meet/; chmod -R u=rwX,go=rX /opt/meet
if ! grep -q '^TURN_SECRET=' /etc/meet.env 2>/dev/null; then (umask 077; printf 'TURN=turn:%s:3478?transport=udp,turn:%s:3478?transport=tcp\nTURN_SECRET=%s\n' "$NAME" "$NAME" "$(head -c 32 /dev/urandom | base64 | tr -d '=+/\n')" > /etc/meet.env); fi
# The server itself tells phone and computer how they look from outside, so nobody else has to.
grep -q '^STUN=' /etc/meet.env || echo "STUN=stun:$NAME:3478" >> /etc/meet.env
SECRET=$(sed -n 's/^TURN_SECRET=//p' /etc/meet.env); OUT=$(curl -4fsS --max-time 15 https://checkip.amazonaws.com); IN=$(ip -4 route get 1.1.1.1 | grep -oP 'src \K\S+')

cat > /etc/systemd/system/meet.service <<'S'
[Unit]
Description=TiJarvis meeting point
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/bin/node /opt/meet/server.js
Environment=PORT=8790 PROXIED=1
EnvironmentFile=-/etc/meet.env
DynamicUser=yes
ProtectSystem=strict
ProtectHome=yes
PrivateDevices=yes
NoNewPrivileges=yes
CapabilityBoundingSet=
Restart=always

[Install]
WantedBy=multi-user.target
S

cat > /etc/caddy/Caddyfile <<S
# TiJarvis meeting point. Messages about single visitors are left out, because their address stands in them.
{
	log default {
		exclude http.log http.handlers http.stdlib admin.api
	}
}
$NAME {
	reverse_proxy 127.0.0.1:8790 {
		flush_interval -1
	}
}
S

{ cat <<S
listening-port=3478
min-port=49160
max-port=49260
use-auth-secret
static-auth-secret=$SECRET
realm=$NAME
log-file=/dev/null
simple-log
no-cli
no-tls
no-dtls
no-tcp-relay
no-multicast-peers
total-quota=40
max-bps=1000000
S
  if [ "$OUT" != "$IN" ]; then echo "external-ip=$OUT/$IN"; fi
  # Nobody gets into the network of the server through the relay. Only UDP to the server itself stays possible, whatever is written here:
  # that is where a phone and a computer meet when both need the relay. So no TCP (above), and nothing private on UDP on this server.
  for x in 0.0.0.0-0.255.255.255 10.0.0.0-10.255.255.255 100.64.0.0-100.127.255.255 127.0.0.0-127.255.255.255 169.254.0.0-169.254.255.255 172.16.0.0-172.31.255.255 192.168.0.0-192.168.255.255 ::1 fc00::-fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff fe80::-febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff; do echo "denied-peer-ip=$x"; done
} > /etc/turnserver.conf; chown root:turnserver /etc/turnserver.conf; chmod 640 /etc/turnserver.conf
if [ -f /etc/default/coturn ]; then sed -i 's/^#\?TURNSERVER_ENABLED=.*/TURNSERVER_ENABLED=1/' /etc/default/coturn; fi

# Traffic costs money. Whatever happens, the whole server sends no more than this. (The relay's own limit for all together counts
# what every call might use, not what it uses, and turns people away after two.)
cat > /opt/meet/limit.sh <<S
#!/bin/sh
DEV=\$(ip -4 route show default | awk '{ for (i = 1; i < NF; i++) if (\$i == "dev") { print \$(i + 1); exit } }')
exec tc qdisc replace dev "\$DEV" root tbf rate ${LIMIT:-24}mbit burst 256kb latency 80ms
S
cat > /etc/systemd/system/meet-limit.service <<'S'
[Unit]
Description=Upper limit for the traffic of the TiJarvis meeting point
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/bin/sh /opt/meet/limit.sh

[Install]
WantedBy=multi-user.target
S

systemctl daemon-reload; systemctl enable -q meet caddy coturn meet-limit; systemctl restart meet-limit; systemctl restart meet caddy coturn; sleep 2; systemctl is-active meet caddy coturn
curl -fsS http://127.0.0.1:8790/ok; echo; echo "Ready. In TiJarvis enter https://$NAME"
