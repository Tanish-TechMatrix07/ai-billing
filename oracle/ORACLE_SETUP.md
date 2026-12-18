# VisionCart on Oracle Cloud from Windows

This guide uses one fresh Ubuntu ARM server in your Oracle home region. The server runs the API, AI models, SQLite, Next.js, Nginx and automated HTTPS renewal. Your computer can be off after setup. No Vercel, Render, paid domain, Cloudflare tunnel, or public GitHub repository is required.

**Status** — Prepared locally, not deployed. The archive includes the customized project and cloud setup files. No store data, .env, passwords, SSH keys, Windows packages or model binaries are included. The installer downloads official model weights and verifies the pinned SHA-256 digests. ARM64 package resolution, YAML parsing and Bash syntax checks passed locally. The SQLite backup and import code was exercised against a test store. No ARM runtime, Docker build, live certificate or Oracle network has been tested. Use a pilot before relying on it at a till.

## 1. Check your free allocation

Sign up at [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/). Enable multifactor authentication. Oracle requires identity verification with a qualifying card and may place a temporary authorization. Select an available home region near your store, such as Mumbai or Hyderabad if offered. Choose carefully. Always Free compute must be in your home region. See the [account FAQ](https://www.oracle.com/cloud/free/faq/) and [Always Free limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm).

For one VM with no other A1 use, 31 days at 2 OCPUs and 12 GB uses 1,488 OCPU-hours and 8,928 GB-hours. The published monthly allowances are 1,500 and 9,000 respectively. A 50 GB boot volume counts toward the 200 GB combined free boot and block storage allowance. Use only resources marked Always Free eligible, avoid paid extras, and stay on the free account. Stop if the console shows a charge you cannot reconcile with the free allocation. Promotional credits expire. Idle machines can be reclaimed, capacity can run out, and free hosting has no uptime guarantee. Keep an off-server backup and an offline billing fallback.

## 2. Set up your Windows SSH key

Use a new PowerShell window. Run these lines one by one and keep it open. The key stays on your PC. If a key already exists, use a new filename or reuse it instead of overwriting it.

```powershell
Set-Location -LiteralPath 'C:\Users\a2z\ai billing'
New-Item -ItemType Directory -Force "$HOME\.ssh" | Out-Null
$Key = "$HOME\.ssh\visioncart-oci"
ssh-keygen -t rsa -b 4096 -f $Key
Get-Content "$Key.pub" | Set-Clipboard
```

Choose a passphrase and save it in a password manager. Only paste the single line from the .pub file into Oracle. Do not upload the private key, share it in chat, or put it in Git.

## 3. Create the network and VM in the Oracle console

1. In the selected home region, open Networking → Virtual cloud networks → Start VCN Wizard → Create VCN with Internet Connectivity. Name it visioncart-vcn. Use a dedicated network, keep IPv4 and the default non-overlapping CIDRs, review for paid resources, then create. See [Oracle networking wizard](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/quickstartnetworking.htm).
2. Open that VCN, then Subnets → public subnet → its attached security list → Ingress rules. Determine your store router's current public IPv4 address, for example by searching “what is my IP” on the store Wi-Fi. This is not the PC’s 192.168.x.x address or the Oracle server address.
3. Configure the following **stateful** TCP rules. Set the source port to All and use the listed destination ports. Replace STORE_IP with the numeric public IPv4 of your network. If setting up from home, add your home IP separately. A /32 allows one specific public IPv4 address.

| Source CIDR | TCP destination | Purpose |
| --- | --- | --- |
| STORE_IP/32 | 22 | SSH administration from a trusted network |
| 0.0.0.0/0 | 80 | Public Let's Encrypt HTTP challenge only |
| STORE_IP/32 | 443 | HTTPS app and WebSockets from the store |

Replace any existing broad TCP 22 rule on this dedicated VCN. Rules are additive, so adding a narrower rule alone does not restrict a broad one. Avoid opening 3000, 8000, 10000 or the Docker API. Keep default internet egress to download software. Check [Oracle security rules](https://docs.oracle.com/en-us/iaas/Content/Network/Concepts/securityrules.htm). The gateway publishes 80 and 443 only. Use OCI ingress restrictions as the outer firewall because Docker publishing can bypass host firewall tools. See [Docker networking](https://docs.docker.com/engine/network/packet-filtering-firewalls/).

4. Open Compute → Instances → Create instance. Set the name to visioncart. Select Canonical Ubuntu 24.04 LTS for ARM64, standard image. Choose Ampere shape VM.Standard.A1.Flex. Set **2 OCPUs and 12 GB RAM**. Select the dedicated VCN, public subnet, and assign a public IPv4 address. Paste your public SSH key. Use a 50 GB balanced boot disk, no extra disks, paid image, load balancer or paid backup policy. Confirm Always Free eligibility and check estimated cost before clicking Create. See [Oracle launch instructions](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/launchinginstance.htm).
5. If Oracle reports “out of host capacity”, try another availability domain within the home region or retry later. Do not choose a paid shape as a workaround. When Running, copy the public IPv4 address. Keep the instance instead of terminating it. An ephemeral IP can change when the instance is replaced.

## 4. Connect and upload from PowerShell

Replace the placeholder with the **server** address in quotes. Check the SSH host key fingerprint through Oracle's instance console or console history where available before accepting it. Ubuntu uses the username ubuntu. See [Oracle SSH instructions](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/accessinginstance.htm).

```powershell
$IP = 'YOUR_ORACLE_PUBLIC_IPV4'
$Server = "ubuntu@$IP"
Test-NetConnection $IP -Port 22
ssh -i $Key $Server "uname -m; free -h; df -h /"
Get-FileHash .\oracle\visioncart-oci.tar.gz -Algorithm SHA256
scp -i $Key .\oracle\visioncart-oci.tar.gz "${Server}:~/visioncart-oci.tar.gz"
ssh -i $Key $Server
```

Expect aarch64, around 12 GB memory and a disk near 50 GB. If you see x86_64, check the instance shape. SSH timeout usually means the public subnet, internet gateway, route table or your source IP rule needs attention. A key error usually means the username or private key is wrong. If Windows reports an unprotected key, restrict its permissions to your account.

## 5. Install on Ubuntu

You are now inside SSH. Run the next commands there. Check that the SHA-256 output matches PowerShell before extracting. The installer is intended for a fresh VM only.

```bash
sha256sum ~/visioncart-oci.tar.gz
sudo install -d -m 755 /opt/visioncart
sudo tar --no-same-owner -xzf ~/visioncart-oci.tar.gz -C /opt/visioncart
cd /opt/visioncart
sudo apt-get update
sudo apt-get upgrade -y
```

If Ubuntu requests a reboot, run sudo reboot, wait, reconnect with ssh -i $Key $Server from PowerShell, then cd /opt/visioncart again.

Use your real Oracle public IP and contact email. The command below starts the hosted app, accepts the ACME terms on your behalf and requests a public certificate. Run only after reviewing [Let's Encrypt terms](https://letsencrypt.org/repository/). IP certificate issuance is public. This does not expose your password.

```bash
sudo bash install.sh YOUR_ORACLE_PUBLIC_IPV4 YOUR_EMAIL_ADDRESS
```

Keep the SSH window open until it completes. The installer uses Ubuntu docker.io and docker-compose-v2, builds both images, generates new passwords, creates a Docker volume, starts one CPU API worker and sets up TLS. It sets NEXT_PUBLIC_API_URL and ALLOWED_ORIGINS to the same HTTPS address. The installer skips existing passwords if rerun on the same IP. Look for a ready response followed by the HTTPS login URL.

If the build or certificate request fails, review the failure before retrying. Port 80 must be reachable from the internet at issuance and renewal. The only content served there is the ACME challenge. Do not send credentials over HTTP. The [Let's Encrypt IP certificate guide](https://letsencrypt.org/2026/03/11/shorter-certs-certbot/) explains short-lived certificates.

## 6. Check the app before real sales

```bash
cd /opt/visioncart
sudo docker compose ps
sudo systemctl list-timers visioncart-renew.timer
sudo docker compose run --rm --no-deps certbot certificates
sudo cat /opt/visioncart/private.env
```

Read the last command privately. Save the two generated credentials in a password manager. Do not share screenshots. They differ from the old Windows credentials. The browser cannot use the Windows localhost address to contact an Oracle server.

1. From a phone on the allowed store Wi-Fi, open https://YOUR_ORACLE_PUBLIC_IPV4/ready and then /login. Check for a valid certificate. If using mobile data, that network will have a different public IP and may be blocked.
2. Log in as Admin. Confirm the dashboard loads. Try entering Billing and check the Connected indicator. Grant camera permission. If moving existing data, do the import below before entering any new records.
3. Verify an existing product, inventory and customer, or register a test product if starting empty. Compare camera recognition with the label before billing. Avoid recording a fictitious sale in a live ledger. Check the first legitimate receipt, stock deduction and customer history. The WhatsApp button opens a draft. Confirm the recipient before sending.
4. With no checkout underway, run sudo docker compose restart api and wait for /ready. Sign in again and confirm the data persists. Log out of SSH with exit. Shut down the Windows PC and check the site from the phone. Docker restart policies start the services after a VM reboot.
5. The current model has rejected genuine alternate views during testing. Keep a person in the loop. Review [Ultralytics license terms](https://www.ultralytics.com/license) for the planned use before commercial deployment. Free compute does not settle software licensing.

## 7. Optional one-time transfer from the Windows store

The upload package starts a clean store. If you want to bring existing records, perform this step **before writing anything to the cloud store**. Finish local checkouts, stop further writes and make one consistent SQLite backup in a private folder. Do not run two independent tills against separate copies.

In a fresh local PowerShell window, replace the IP again. Use the original project folder and key.

```powershell
Set-Location -LiteralPath 'C:\Users\a2z\ai billing'
$Key = "$HOME\.ssh\visioncart-oci"
$Server = 'ubuntu@YOUR_ORACLE_PUBLIC_IPV4'
.\.venv\Scripts\python.exe -c "import sqlite3,pathlib; p=pathlib.Path('.venv/oracle-import.db'); p.touch(exist_ok=False); src=sqlite3.connect('file:database/visioncart.db?mode=ro',uri=True); dst=sqlite3.connect(p); src.backup(dst); print(dst.execute('pragma integrity_check').fetchone()); dst.close(); src.close()"
ssh -i $Key $Server "install -d -m 700 ~/private"
scp -i $Key .\.venv\oracle-import.db "${Server}:~/private/import.db"
ssh -i $Key $Server
```

Expect ('ok',). If the file already exists, use a fresh filename consistently instead of overwriting a backup. The database includes pictures, vectors, phone numbers and transactions. Use only your own trusted VisionCart backup, with the lite profile.

On Ubuntu, pause access by other cashiers, then run

```bash
cd /opt/visioncart
sudo bash import-empty.sh "$HOME/private/import.db"
sudo docker compose ps
```

The helper takes the API offline, verifies the SQLite file, refuses a populated destination and starts the API again. Check row counts and recognition. The import does not merge databases. Once confirmed, use Oracle as the single live store. Protect or remove redundant upload copies after validation.

## 8. Backup and troubleshoot

Run this regularly on Ubuntu, including before any update. Download a copy to an encrypted device after each backup. Keeping only a copy on the VM leaves you vulnerable to VM loss.

```bash
umask 077
install -d -m 700 ~/private
cd /opt/visioncart
sudo bash backup.sh > "$HOME/private/store-$(date +%F-%H%M%S).db"
ls -lh ~/private
```

Download it from Windows PowerShell, substituting the printed filename.

```powershell
scp -i $Key "${Server}:~/private/store-REPLACE_WITH_TIMESTAMP.db" "$HOME\Downloads\"
```

Keep dated copies in safe storage. Rehearse restoration to a fresh, empty VM with import-empty.sh. Do not use docker compose down -v or delete the Docker volume. Terminating a VM can destroy the store. Daily backups and a manual paper fallback are especially important because Oracle can reclaim idle free instances.

| Symptom | Check |
| --- | --- |
| SSH fails | Public IP, ubuntu username, key pair, TCP 22 source /32 and internet gateway |
| Login times out | Current client IPv4 must match the 443 rule. Change it if your ISP changes your address. |
| Certificate fails | Check HTTP port 80, the exact IP and gateway logs. Keep 80 reachable for renewals. |
| 502 or slow startup | Run sudo docker compose ps and sudo docker compose logs --tail=80 api web gateway from /opt/visioncart. |
| Camera unavailable | Use HTTPS, grant permission, check the OS camera settings and close any competing camera app. |
| Billing disconnected | Check /ready and verify the browser uses wss://YOUR_ORACLE_PUBLIC_IPV4/ws/cart. Do not add /api to the origin. |
| Certificate nearing expiry | Check sudo journalctl -u visioncart-renew.service -n 60 and sudo systemctl start visioncart-renew.service. The timer checks twice daily. |
| Need to pause service | Run sudo docker compose stop from /opt/visioncart. Use sudo docker compose up -d to resume. Check certificate validity if paused for several days. |

The archive is a snapshot. If the source changes, rebuild it locally from the workspace root with .\.venv\Scripts\python.exe oracle\package.py. Preserve the server's private.env, .env, named volumes and backup before upgrading. Never upload the entire workspace.
