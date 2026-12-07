# Host the OnlineBroadcast server for free (Oracle Cloud Always Free)

The website on GitHub Pages needs a server for accounts, chat and live video.
Oracle Cloud's **Always Free** tier gives you a cloud server that stays online 24/7 at no cost,
with 10 TB of outgoing traffic per month (plenty for streaming).

You only do steps 1–3 by hand. The setup script does the rest.

## 1. Create an Oracle Cloud account

1. Go to **https://signup.cloud.oracle.com** and sign up.
2. Pick a **home region** close to you. You can't change it later, and free servers only run there.
3. Oracle asks for a card to verify identity. Always Free resources are not charged;
   just don't click "Upgrade to Pay As You Go".

## 2. Create the server

1. In the Oracle Cloud console: **☰ menu → Compute → Instances → Create instance**.
2. **Name:** `onlinebroadcast`
3. **Image and shape → Edit:**
   - Image: **Canonical Ubuntu 24.04** (or 22.04)
   - Shape: **Ampere → VM.Standard.A1.Flex**, 1–2 OCPUs, 6–12 GB memory (all "Always Free-eligible").
     If it says *out of capacity*, try again later or pick **VM.Standard.E2.1.Micro** (also free; smaller but works).
4. **Networking:** keep the defaults (new virtual cloud network, **assign a public IPv4 address**).
5. **Add SSH keys:** choose **Generate a key pair for me** and **download the private key** (keep it safe).
6. Click **Show advanced options → Management → Initialization script → Paste cloud-init script** and paste:

   ```bash
   #!/bin/bash
   curl -fsSL https://raw.githubusercontent.com/thatluigiguyy/OnlineBroadcast/main/deploy/setup-server.sh | bash
   ```

7. Click **Create**. When it says **Running**, copy the **Public IP address**.

## 3. Open the ports in Oracle's network firewall

Oracle blocks incoming traffic at the network level too:

1. On the instance page, click the **Subnet** link → **Security Lists** → **Default Security List** → **Add Ingress Rules**.
2. Add one rule per port, each with **Source CIDR** `0.0.0.0/0`, **IP Protocol** TCP:
   - Destination port **80** (HTTPS certificate check)
   - Destination port **443** (website/API)
   - Destination port **1935** (streaming from OBS / OnlineBroadcast Studio)

## 4. Check it works

Wait ~5 minutes after the server starts (the script installs everything), then open:

```
https://<your-ip-with-dashes>.sslip.io/api/health
```

For example, IP `129.146.10.20` → `https://129-146-10-20.sslip.io/api/health`.
You should see `{"ok":true,...}`.

## 5. Connect the website

Edit `config.json` on the repository's **gh-pages** branch:

```json
{ "apiUrl": "https://129-146-10-20.sslip.io" }
```

The site picks it up within a minute or two.

## Streaming to it

In the website's Creator dashboard the server shows as `rtmp://<your-ip>:1935/live`.
Paste that and your stream key into OnlineBroadcast Studio (Settings → Destinations → OnlineBroadcast) or OBS.

## Updating later

Connect with SSH (`ssh -i <private-key> ubuntu@<ip>`) and run:

```bash
curl -fsSL https://raw.githubusercontent.com/thatluigiguyy/OnlineBroadcast/main/deploy/setup-server.sh | sudo bash
```

Logs: `journalctl -u onlinebroadcast -f`. Setup log (first boot): `/var/log/cloud-init-output.log`.

## Using your own domain (optional)

Point a domain's A record at the server IP, then run the update command with
`PUBLIC_HOST=live.yourdomain.com` before `bash` (for example `... | sudo PUBLIC_HOST=live.yourdomain.com bash`).
