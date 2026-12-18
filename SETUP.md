# VisionCart on Windows

The existing Next.js UI and Python checkout pipeline are running locally. Open [Login](http://127.0.0.1:3000/login). [Health](http://127.0.0.1:8000/health) and [readiness](http://127.0.0.1:8000/ready) should both respond. The API root has no home page. Use one browser tab per till. Browser camera permission works on loopback or HTTPS.

## First sale

1. Open the private file `.env` in this folder. Select Admin on the login page and enter the generated ADMIN_PASSWORD. Staff uses STAFF_PASSWORD. Do not copy this file into the frontend. The working store starts empty.
2. Open Add Product at /admin/registration. Select **Choose photo** for a JPEG or PNG up to 5 MiB or position one item under the camera. Use the front label, consistent orientation, a plain background, a fixed distance and even lighting. Enter a unique name, price in rupees and stock. Register. The existing three-angle option needs three distinct views. Give related sizes the same parent group. Coin calibration requires a visible reference coin and still needs physical validation.
3. Sign out and sign in as Staff. On /billing, show one item and check its name, unit price and quantity. The camera sends frames automatically. With a file, press **Scan photo** once per frame, three times for grouped size variants. Two consecutive low-detail frames release the duplicate lock. Show the bare counter between units. A textured counter may keep the scanner locked. Use the quantity buttons for deliberately repeated units or file input. An empty-looking frame from camera occlusion can also release the lock.
4. If the result is ambiguous or unknown, check the package manually. Manual entry with an exact inventory name uses the stored price and deducts stock. A new name creates an untracked sale line. Verify total before checkout. Checkout records the sale and shows an itemized receipt. Payment collection, tax invoicing and card processing are outside this app. Check Inventory and Sales as Admin.
5. Before any store use, test each SKU with separate physical units under store lighting. Include unknown items, neighboring sizes, held items for at least 15 seconds, removal and reinsertion, poor lighting and stock exhaustion. Use supervised confirmation. See [measured limitations](TEST_RESULTS.md).

## Customers and receipts

Admin can open Customers, search by name or phone, add a customer, view bills and start a new bill. On Billing, use Choose customer before checkout, or keep Walk-in customer. Staff can search and add customers at checkout. Only Admin can browse the full directory and past bills. Ten-digit local numbers default to India (+91). Enter other numbers with a leading + and country code.

Each checkout saves a numbered bill and its sales lines together with the stock updates. The Customers screen totals all linked bills. Sales history shows the latest 100 lines and opens a receipt by bill number. Legacy sales without a bill number remain unassigned.

Send via WhatsApp opens the saved number with an itemized text receipt. Check the number before opening WhatsApp. The link passes receipt data to WhatsApp and may appear in browser history. For a walk-in, choose the recipient yourself. For long bills, use Copy bill and paste the text into the chat. Confirm Send in WhatsApp. The app does not track delivery.

On desktop the two buttons beside VisionCart collapse the sidebar or close it completely. Use the menu next to search to reopen it. The desktop setting persists across reloads.

## Restart

In PowerShell from this directory, after the services stop or on the next boot, run

```powershell
.\.venv\Scripts\python.exe start_store.py
```

This starts both processes, waits for readiness and opens the browser. Leave the terminal open. Ctrl+C stops a foreground run. Billing and Admin share a sidebar. Staff see Billing and Sign out. The sidebar update restarted the frontend separately so the API could stay online. To stop this background run, identify the VisionCart processes listening on 3000 and 8000 and stop those two services in Task Manager. Future foreground launches stop together with Ctrl+C. Avoid running a second copy. There is no automatic boot service. Model loading can take tens of seconds. Sessions expire after eight hours or a restart. Only completed sales persist.

## Clean installation from the patched tree

Use Python 3.12, Git and Node 24. The installed versions are in [VERSIONS.md](VERSIONS.md). These commands are for a fresh checkout without a store or .env.

```powershell
py -3.12 -m venv .venv
$env:PYTHONUTF8='1'
.\.venv\Scripts\python.exe -m pip install -r requirements-web.txt
git init .venv/dino-src
git -C .venv/dino-src fetch --depth 1 https://github.com/facebookresearch/dinov2.git 7764ea0f912e53c92e82eb78a2a1631e92725fc8
git -C .venv/dino-src checkout --detach FETCH_HEAD
.\.venv\Scripts\python.exe fetch_models.py
.\.venv\Scripts\python.exe -c "import secrets; f=open('.env','x'); print('MODEL_PROFILE=lite', 'ADMIN_PASSWORD='+secrets.token_urlsafe(20), 'STAFF_PASSWORD='+secrets.token_urlsafe(20), sep=chr(10),file=f); f.close()"
Set-Location vision-cart-web
'NEXT_PUBLIC_API_URL=http://127.0.0.1:8000' | Set-Content -Encoding ascii .env.local
npm.cmd ci
npm.cmd run build
Set-Location ..
.\.venv\Scripts\python.exe start_store.py
```

On Windows, next-run.cjs selects Next's version-matched WASM compiler with webpack. The native SWC binary and a scikit-learn extension were blocked by Windows Application Control. No security setting was changed. The web pipeline uses NumPy cosine similarity. Native compiler and xFormers warnings can appear even on successful startup. Never use sample passwords from upstream docs. The original requirements files describe other entry points. Do not install them over this environment.

## Database and profile changes

The API creates DATA_DIR/visioncart.db. Products hold inventory, float32 embeddings, color, shape, size and profile. The photos table stores resized PNG views, including all angles. Sales holds one row per sold line. Stop the app and back up the database before maintenance. Protect backups like customer records. Original uploaded frames may contain background detail.

Lite uses YOLO11n-seg, CLIP ViT-B/32 and DINOv2 ViT-S/14 (896 floats). Full uses YOLO11x-seg, the same CLIP and ViT-B/14 (1,280 floats). Lite is selected in the private .env. Without a setting, full is the code default. Both registration and recognition call CheckoutCounter.features. Changing profile on an occupied database is blocked at startup. To build a full copy with the server stopped, use a new directory and destination.

```powershell
New-Item -ItemType Directory database-full
$env:MODEL_PROFILE='full'
.\.venv\Scripts\python.exe catalog.py database-full/visioncart.db
Remove-Item Env:MODEL_PROFILE
```

After a successful conversion, set MODEL_PROFILE=full and DATA_DIR=database-full in .env, restart, and check prices, quantities and scans before selling. Switch both back to roll back before new sales. Never overwrite a newer sales ledger with an old backup. Untagged legacy rows without source images require re-registration in a fresh catalog. Re-index after changing preprocessing or weights too. The current guard identifies profile and dimension only.

## Architecture and upstream findings

Base commit 2aa5af8c8f1d8614573b3a90aebc60f0d100f212. The upstream README, testing, camera, size, voting and deployment notes cover several generations. The local API opened server camera index 1 and served MJPEG. The cloud API accepted uploads, but the frontend still used loopback MJPEG and direct SQLite access in Next routes. Cloud and local checkout state was shared and sales and inventory were separate writes. The schema migration attempted to add parent_id after closing its connection. No database or model weights shipped. The desktop requirements omit FastAPI and OpenAI CLIP. The HF requirements use different NumPy and vision dependencies and Transformers, which does not supply the imported clip module.

The supported local entry web_api.py uses the secured web_api_cloud.py service. Browser input replaces /video_feed. Removed Next database routes now live on FastAPI. HTTP handles frame uploads, inventory and sales. WebSocket /ws/cart authenticates with the first message and handles cart edits and checkout. Models are shared once, with per-session counters. Detection uses YOLO or GrabCut, normalized embeddings, size grouping, optional coin measurement, color and shape. Strict similarity and ambiguity checks can reject genuine products. No barcode is used. The Streamlit, webcam scripts, config.py camera index and old launch/deploy helpers are historical, untested entry points. Do not point them at the web database or expose them publicly.
