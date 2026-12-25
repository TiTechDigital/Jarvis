# The meeting point

You want to use your computer from your phone, and the two are in different networks. Neither can call the other by itself, so they need one address both can reach. That is this small server.

It does three things:

- It gives the phone its page.
- It passes on two sealed letters, one from the phone to the computer and one back. After that the two talk directly.
- It tells both where to find a relay, if you set one up.

TiJarvis comes with one that TiTech Digital runs, `https://meet.tijarvis.titechdigital.it`. This page is for those who want their own.

It has no accounts, keeps nothing on disk and cannot read the letters. Their key is in the code you scan and never reaches the server. But the page comes from here, so whoever runs the server could change the page. Run it yourself, or use one of somebody you trust. What it sees stands on its own page `/seen.html`.

## What you need

- A server with a public address and Node 20 or newer. The smallest one is enough. It has to be one process that keeps running, so services that start a new function for every request do not work.
- A name for it, for example `meet.example.com`, that points to the server.
- HTTPS. Without it no phone gives a page its microphone.

## The quick way

On a fresh Ubuntu server that does nothing else, this installs the meeting point, HTTPS and the relay:

```sh
sudo meet/setup.sh meet.example.com
```

Open these ports for it: 80 and 443 (TCP), 3478 (UDP and TCP), and 49160 to 49260 (UDP). Run it again after an update; it keeps its settings. The rest of this page is what it does, step by step.

## Set it up

Copy the folder `meet` to `/opt/meet` on the server. There is nothing to install.

`/etc/systemd/system/meet.service`:

```ini
[Unit]
Description=TiJarvis meeting point
After=network-online.target

[Service]
ExecStart=/usr/bin/node /opt/meet/server.js
Environment=PORT=8790 PROXIED=1
EnvironmentFile=-/etc/meet.env
DynamicUser=yes
ProtectSystem=strict
ProtectHome=yes
NoNewPrivileges=yes
Restart=always

[Install]
WantedBy=multi-user.target
```

In front of it, [Caddy](https://caddyserver.com) takes care of HTTPS. `/etc/caddy/Caddyfile` (the first part leaves out messages about single visitors, because their address stands in them):

```
{
	log default {
		exclude http.log http.handlers http.stdlib admin.api
	}
}
meet.example.com {
	reverse_proxy 127.0.0.1:8790 {
		flush_interval -1
	}
}
```

Then:

```sh
sudo systemctl enable --now meet && sudo systemctl reload caddy
curl https://meet.example.com/ok        # {"ok":true}
```

With nginx instead, switch off buffering for it (`proxy_buffering off;`), set `proxy_read_timeout 1h;`, and pass the visitor's address with `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`.

On the computer: Settings, Your phone. Enter `https://meet.example.com` at the bottom, choose a PIN, press "Show the code" and scan it.

## The relay

At home and in most networks phone and computer find a direct way. Some mobile networks and many offices do not allow one. Then the page says "Phone and computer found no way to each other", and you need a relay. It passes on the encrypted picture and sound without being able to read them. [coturn](https://github.com/coturn/coturn) is one, and it can run on the same server.

`/etc/turnserver.conf`:

```
listening-port=3478
min-port=49160
max-port=49260
use-auth-secret
static-auth-secret=PUT-A-LONG-RANDOM-TEXT-HERE
realm=meet.example.com
# only if the server has a private address behind its public one, as at most cloud providers:
# external-ip=PUBLIC/PRIVATE
log-file=/dev/null
simple-log
no-cli
no-tls
no-dtls
no-tcp-relay
no-multicast-peers
total-quota=40
max-bps=1000000
# nobody gets into the network of the server through the relay
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=::1
denied-peer-ip=fc00::-fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff
denied-peer-ip=fe80::-febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff
```

Open port 3478 (UDP and TCP) and 49160 to 49260 (UDP) in the firewall. Then tell the meeting point about it in `/etc/meet.env`, readable only by root, with the same random text:

```
TURN=turn:meet.example.com:3478?transport=udp,turn:meet.example.com:3478?transport=tcp
TURN_SECRET=PUT-A-LONG-RANDOM-TEXT-HERE
STUN=stun:meet.example.com:3478
```

With the last line your own server also tells the two how they look from outside, so that nobody else has to. The meeting point gives out passwords for the relay that end after six hours, and only to somebody who can name a computer that is waiting there. To keep it to your own computers, add their numbers (Settings, Your phone, at the bottom) as `COMPUTERS=` in `/etc/meet.env`. The script also limits the whole server to 24 Mbit/s with `tc`. Do not use `bps-capacity` of coturn for that: it counts what every call might need, and turns people away after a few. A picture of the screen needs up to 6 Mbit/s, about 2.7 GB an hour, and only when the relay is used.

## Settings

| Variable | What it is | Without it |
| --- | --- | --- |
| `PORT`, `HOST` | Where it listens | `8790`, `127.0.0.1` |
| `PROXIED` | `1` if a proxy such as Caddy is in front. Then it counts visitors by the last address in `X-Forwarded-For` | off |
| `STUN` | Servers that tell the two how they look from outside, separated by commas. Empty for none | `stun:stun.cloudflare.com:3478` |
| `TURN`, `TURN_SECRET` | Your relay and its secret | no relay |
| `COMPUTERS` | The numbers of the computers that may use the relay, separated by commas | every computer that is waiting there |

## Try it on your own computer

```sh
node meet/server.js
```

Enter `http://127.0.0.1:8790` in the settings and open the link in a browser on the same computer. A real phone needs the HTTPS address.
