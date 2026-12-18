# Verification on 18 December 2026

## Scope

Intel i5-9400F, 17,027,796,992 bytes physical memory, GeForce GT 610 with 2 GiB, Windows, Python 3.12.6, torch 2.10.0+cpu, CUDA unavailable. Real YOLO, CLIP and DINOv2 inference ran on repository photos. No mock model or fake camera was used. Windows Plug and Play showed no Camera/Image device, OpenCV DirectShow indexes 0–2 failed, and Edge enumerated no devices. Physical capture, real lighting, two separate physical units and coin calibration remain unverified.

## Test outcomes

- The final production Next build compiled, type-checked and generated all ten static pages. Next.js 16.5.3, React 19.3.1. npm audit --omit=dev reported zero vulnerabilities after updates. uv pip check passed. /login, /health and /ready returned 200. Chrome opened VisionCart. No public deployment occurred.
- Edge browser test via Playwright against an isolated store passed. Admin registered a JPEG with price INR 38.50 and stock 5. Staff signed in, uploaded the same photo, saw the automatic line, and completed checkout over WebSocket. SQLite stock became 4. No external payment was processed.
- test_store.py used VASELINE 20G.jpg and VASELINE  50 G.jpg with a shared parent, prices INR 30 and 60, and stock 5 each. The stored profile had 896 float32 components per product. Three matching frames confirmed a variant. Repeating the image without removal left the quantity unchanged. Two synthetic uniform empty frames exercised the release logic. Resubmitting the original image represented another unit. Quantity controls worked. A forced stock shortage rolled back both lines, then a successful bill of INR 120 produced exactly two sales rows and stock 3 and 4. A second checkout of an empty cart did not create a sale.
- A backend restart preserved products, sales, stock and recognition. Offline migration to full created two 5,120-byte vectors and preserved stock in a separate file. A controller, coconut water and sanitizer were rejected as unknown. Corrupt image returned 422. Missing authentication returned 401, staff inventory access and unapproved origin returned 403, oversize login returned 413 and repeated login attempts reached 429.
- With the original two angled jar photos registered, four different images named for the same sizes were rejected as unknown. With upright references (vaseline 20 gm.jpg and vaseline 50 gm.jpg), one of four other images matched the expected 50 g SKU, two were ambiguous and one unknown. Filenames supply approximate labels only. These eight comparisons do not establish store accuracy. No wrong-price addition occurred in this small sample. Same-image matching is much easier than matching another view. Use manual verification, a fixed stand and consistent angles. Avoid autonomous billing.
- No test sales or photos were written to the active database. Test databases and logs are private under .venv. The two test API processes were stopped. Additional upstream desktop, HF, accuracy and stress scripts were not certified.

## CPU timings

benchmark.py used one 200 by 167 BGR repository photo, four Torch threads, one warmup and five sequential timed forwards per model. Values are medians in milliseconds. The encoder timings include preprocessing. Memory is cumulative Windows working set in MiB after each stage, including imports and all already-loaded models. Peak is the process high-water mark, not GPU memory.

| Profile | YOLO ms / RSS | CLIP ms / RSS | DINOv2 ms / RSS | Peak MiB |
| --- | ---: | ---: | ---: | ---: |
| Lite (11n-seg, B/32, S/14) | 68.3 / 303 | 74.6 / 1178 | 66.8 / 1211 | 1724 |
| Full (11x-seg, B/32, B/14) | 1037.5 / 929 | 74.6 / 1540 | 207.0 / 2156 | 2243 |

One earlier lite run under load had a 284 ms YOLO median and a 2,310 ms outlier. An isolated grouped scan took roughly 0.20–0.28 s per active small-photo request after warmup. The concurrent browser/API rerun included a 2.43 s request. Large frames, GrabCut, network and voting add time. The camera waits 450 ms after each request. Do not infer live frame rate from this table.

The small detector and DINO encoder reduced memory and latency. The CLIP stage still dominates lite startup memory. ONNX and INT8 were considered but not benchmarked or enabled. Conversion requires output parity, re-index validation and a labeled physical test set, especially for size variants. Neither profile has a measured accuracy advantage on this store's products.

## Reproduction

From the repository root run .venv/Scripts/python benchmark.py with MODEL_PROFILE set to lite or full and an empty benchmark database. For the API test set DATA_DIR in a separate PowerShell window to a new empty folder inside .venv, MODEL_PROFILE to lite, then run .venv/Scripts/python -m uvicorn web_api:app --host 127.0.0.1 --port 8001 --ws-max-size 65536. Run .venv/Scripts/python test_store.py in another window. Restart the test API with the same directory and run .venv/Scripts/python test_store.py restart. The test deliberately changes inventory. Do not use an operational store.

## Light theme verification

The production build and lint completed cleanly. Edge checked the dashboard, inventory, registration, sales and checkout at 390 and 1280 pixels with no page overflow, plus desktop login and dashboard at 1440 pixels. An isolated API received the browser test for photo registration, keyboard search, stock edit, staff scan, receipt and sales history. The active store was not used for these writes.

## Customer and receipt checks

Verified a grouped sale, invalid customer rejection, duplicate phone rejection, role restrictions, stock rollback, retrieval after restart, and two separate purchases for a second customer on an isolated API. Edge tested desktop sidebar collapse, close and reopen, mobile navigation, creating a customer, starting a bill from their profile, staff lookup, checkout and reopening receipts from Customers and Sales history. Verified the WhatsApp link recipient and decoded bill text, including special characters. No message was dispatched.
