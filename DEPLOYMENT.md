# Deployment preparation

No deployment or purchase has been made. Review the license and accuracy gates below before approving any public service. The most economical next step is a supervised local pilot on the existing PC.

## Render API

The root Dockerfile installs CPU PyTorch on Python 3.12 and pins OpenAI CLIP and Meta DINOv2 source revisions. It fetches only the selected weights during build and verifies SHA-256. The CLIP digest comes from OpenAI's release URL. YOLO and DINO hashes pin the first official downloads used here. No store data, .env or local model cache is needed in the build context. Docker was unavailable on this Windows installation. YAML parsing and a Linux PyPI resolution passed. Image build, CPU wheel download on Linux, platform validation, persistent disk permissions and TLS remain untested.

1. After approval, use the patched repository root and render.yaml per [Render Blueprint specification](https://render.com/docs/blueprint-spec). The selected paid service uses Singapore, one instance, one Uvicorn worker, a 5 GB persistent disk, 2 CPUs, 4 GB RAM and manual deploys. Check that the selected plan is offered for the account. Health uses /ready. The command listens on 0.0.0.0 and PORT. Startup imports weights before opening the socket. /health reports liveness and /ready probes SQLite after initialization. Neither is a substitute for a scan test.
2. Enter unique high-entropy ADMIN_PASSWORD and STAFF_PASSWORD as Render secrets. Set ALLOWED_ORIGINS to the exact production Vercel HTTPS origin, no trailing slash or wildcard. Multiple explicit origins are comma separated without spaces. Keep Vercel previews disconnected from production. Use a separate staging database and secrets.
3. The container runs as UID 10001. Verify that it can create /var/data/store on the mounted [persistent disk](https://render.com/docs/disks). All persistent photos, vectors, catalog and sales are in /var/data/store/visioncart.db. Back this up with SQLite's backup API to encrypted storage outside the disk and test restoration. A disk does not provide database replication. Plan downtime for single-instance changes. Sessions and uncompleted carts live in memory and are lost on restart. Never scale this design to multiple workers.
4. Lite is the Docker build default. For full, build with PROFILE=full and re-index a database copy offline per SETUP.md. Changing the environment alone will leave weights missing. Load test before using a full profile. Avoid concurrent inference on these instance sizes.
5. Before authorizing public traffic, verify anonymous and staff denials, WebSocket origin checks, upload limits, login expiry, reconnects, failed checkout rollback and inventory persistence across a redeploy. Configure an edge limiter, TLS-only ingress, trusted proxy handling, access logging without credentials, backups, spending alerts and incident response. Test real camera placement, image retention and privacy. For several employees, replace shared role passwords with individual identity, revocation and audit logs. A staff member can record untracked manual lines. Confirm that this is appropriate for the business.

## Vercel

Set root directory to **vision-cart-web**, framework Next.js, Node 24, install command npm ci and build command npm run build. Disable inclusion of files outside the root. Set NEXT_PUBLIC_API_URL to the Render HTTPS origin, without /api or a trailing slash, and rebuild. This variable is public. Never put passwords or model paths in it. The client derives wss from https and uses /ws/cart. API and WebSocket connections go directly to Render. The frontend has no SQLite or Python dependencies. Its .vercelignore excludes local environment files, models and databases. Use the exact same origin on Render. Check browser camera permissions on the final HTTPS hostname.

## Sizing and estimated monthly cost

The local Windows CPU benchmark peaked at 1,724 MiB lite and 2,243 MiB full. A separate lightweight API process reached about 1,700 MiB. Native libraries, Linux memory accounting, image buffers, catalogs and session counts change memory use. These are local measurements only. The free 512 MB plan cannot hold either profile and has no persistent disk. The 2 GB tier leaves little headroom for lite and is below the full benchmark peak.

| Item | Estimated USD/month |
| --- | ---: |
| Render 2 CPU, 4 GB for a low-volume lite pilot | 85 |
| Render 5 GB disk at 0.25 per GB | 1.25 |
| Vercel Pro, one seat | 20 |
| Combined before extra usage | 106.25 |
| Alternative with Render 2 CPU, 8 GB at 135 for full | 156.25 |

See [Render pricing](https://render.com/pricing), [Vercel pricing](https://vercel.com/pricing) and [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines). Hobby is for personal noncommercial use. Estimates exclude taxes, bandwidth or compute overages, paid workspace plans, backups, licensing and domains. Validate the live quote. For this workload, local inference avoids transmitting continuous camera frames and avoids recurring cloud compute cost.

## Licensing

- The [repository README](https://github.com/namannnt/vision-cart/blob/2aa5af8c8f1d8614573b3a90aebc60f0d100f212/README.md) and README_HF.md say MIT. No separate LICENSE file was present in the clone. Confirm the author's copyright notice and rights to sample photos before redistribution.
- [OpenAI CLIP](https://github.com/openai/CLIP/blob/main/LICENSE) ships an MIT project license. No separate weight-specific grant was found in the local source. [Meta DINOv2](https://github.com/facebookresearch/dinov2#license) states Apache 2.0 for the standard DINOv2 code and weights used here. CellDINO and other variants are outside this setup.
- Installed Ultralytics metadata states AGPL-3.0. [Ultralytics licensing](https://www.ultralytics.com/license) covers code and pretrained models and offers an Enterprise option. Resolve applicable source-disclosure obligations or obtain suitable commercial terms before a proprietary store rollout. The repository MIT label alone does not clear all components. No license was purchased.
