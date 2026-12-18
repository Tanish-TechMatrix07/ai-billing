"""Browser-camera API. One worker shares model weights across isolated sessions."""
import asyncio
import re
import os
import secrets
import sqlite3
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Literal
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect, UploadFile, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
import numpy as np
from pydantic import BaseModel, Field
import cv2
from catalog import check_profile, connect, decode, register
from runtime_config import PROFILE, device

check_profile()
passwords = {r:os.environ[r.upper()+"_PASSWORD"] for r in ("admin","staff")}
if min(map(len,passwords.values())) < 16 or len(set(passwords.values()))!=2:
    raise RuntimeError("Set distinct admin and staff secrets of at least 16 characters")
from customer_checkout_backend import CheckoutCounter

origins = os.getenv("ALLOWED_ORIGINS","http://localhost:3000,http://127.0.0.1:3000").split(",")
if "*" in origins:
    raise RuntimeError("Use exact origins")
app = FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
lock = asyncio.Lock()



@dataclass
class Session:
    role: str
    expires: float
    counter: CheckoutCounter = field(default_factory=CheckoutCounter)
    angles: list = field(default_factory=list)
    product: str = ""
    status: str = "Ready"
    last_scan: dict | None = None

    def state(self):
        return dict(items=self.counter.cart,total=round(self.counter.get_cart_total(),2),status=self.status,last_scan=self.last_scan)


sessions = {}
limits = {}


def allowed(key, maximum):
    now = time.monotonic()
    if key not in limits and len(limits)>=4096:
        for k in list(limits):
            if limits[k][-1]<now-60:
                del limits[k]
        if len(limits)>=4096:
            return False
    q = limits.setdefault(key,deque())
    while q and q[0]<now-60:
        q.popleft()
    if len(q)>=maximum:
        return False
    q.append(now)
    return True


@app.middleware("http")
async def protect(req: Request, call_next):
    path = req.url.path
    if req.headers.get("origin") not in [None,*origins]:
        return JSONResponse({},403)
    if path in ("/health","/ready"):
        return await call_next(req)
    login = path=="/api/login"
    if not allowed((req.client.host,login),10 if login else 240):
        return JSONResponse({"error":"Too many requests"},429)
    if req.method in ("POST","PUT","PATCH"):
        size = req.headers.get("content-length","")
        if not size.isdecimal() or len(size)>8 or int(size)>(5_300_000 if path.endswith("_frame") else 4096) or "transfer-encoding" in req.headers:
            return JSONResponse({"error":"Request too large or missing length"},413)
    token = req.headers.get("authorization","").removeprefix("Bearer ")
    if not login:
        session = sessions.get(token)
        if not session or session.expires<=time.monotonic():
            return JSONResponse({},401)
        staff_customer = req.method=="POST" and path in ("/api/customers","/api/customers/search")
        if path not in ("/api/status","/api/detect_frame","/api/logout") and not staff_customer and session.role!="admin":
            return JSONResponse({},403)
        req.state.session = session
        if path=="/api/logout":
            sessions.pop(token,None)
            return JSONResponse({})
    response = await call_next(req)
    response.headers["Cache-Control"]="no-store"
    return response


app.add_middleware(CORSMiddleware,allow_origins=origins,allow_methods=["GET","POST","PUT","DELETE"],
                   allow_headers=["Authorization","Content-Type"])


@app.get("/health")
def health():
    return {"status":"ok"}


@app.get("/ready")
def ready():
    with connect() as db:
        db.execute("SELECT 1 FROM products LIMIT 1")
    return {"status":"ready","profile":PROFILE,"device":device}


class Login(BaseModel):
    role: Literal["staff","admin"]
    password: str


@app.post("/api/login")
async def login(data: Login):
    if not secrets.compare_digest(data.password.encode(),passwords[data.role].encode()):
        raise HTTPException(401)
    now = time.monotonic()
    for key in list(sessions):
        if sessions[key].expires <= now:
            del sessions[key]
    if len(sessions)>=32:
        raise HTTPException(503)
    token = secrets.token_urlsafe(32)
    sessions[token] = Session(data.role,now+28800)
    return {"token":token}


@app.get("/api/status")
async def status(req: Request):
    return req.state.session.state()


@app.get("/api/products")
def products():
    with connect() as db:
        return [dict(r) for r in db.execute("""
            SELECT p.id, p.product_id, p.price, p.stock, p.created_at,
                   p.parent_id, p.real_diameter_mm, p.profile,
                   COUNT(ph.angle) AS photo_count
            FROM products p
            LEFT JOIN photos ph ON ph.product = p.id
            GROUP BY p.id
            ORDER BY p.id
        """)]


@app.get("/api/products/{key}/photo")
def product_photo(key: int):
    with connect() as db:
        row = db.execute("SELECT image FROM photos WHERE product=? ORDER BY angle LIMIT 1", (key,)).fetchone()
        if not row:
            raise HTTPException(404)
        raw = bytes(row[0])
        media = "image/png" if raw.startswith(b"\x89PNG") else "image/jpeg"
        return Response(raw, media_type=media)


@app.get("/api/bills")
def bills():
    with connect() as db:
        return [dict(r) for r in db.execute("""
            SELECT b.id, b.customer_id, c.name AS customer_name, c.phone AS customer_phone,
                   b.total_paise / 100.0 AS total,
                   COALESCE(SUM(s.quantity), 0) AS units,
                   COUNT(s.id) AS line_count,
                   b.created_at
            FROM bills b
            LEFT JOIN customers c ON c.id = b.customer_id
            LEFT JOIN sales s ON s.bill_id = b.id
            GROUP BY b.id
            ORDER BY b.id DESC
            LIMIT 200
        """)]


@app.get("/api/sales")
def sales():
    with connect() as db:
        return [dict(r) for r in db.execute("SELECT s.*, c.name customer_name FROM sales s LEFT JOIN bills b ON s.bill_id=b.id LEFT JOIN customers c ON c.id=b.customer_id ORDER BY s.id DESC LIMIT 100")]


def reload_all():
    for s in sessions.values():
        s.counter.reload()


class Edit(BaseModel):
    price: float = Field(gt=0,le=10000000,multiple_of=0.01)
    stock: int = Field(ge=0,le=1000000)
    product_id: str | None = Field(default=None,min_length=1,max_length=100)
    parent_id: str | None = Field(default=None,max_length=80)


@app.put("/api/products/{key}")
async def edit(key:int, data:Edit):
    async with lock:
        try:
            with connect() as db:
                if data.product_id is not None or data.parent_id is not None:
                    row = db.execute("SELECT product_id, parent_id FROM products WHERE id=?", (key,)).fetchone()
                    if not row:
                        raise HTTPException(404)
                    next_name = data.product_id.strip() if data.product_id is not None else row["product_id"]
                    if not next_name or not next_name.isprintable():
                        raise HTTPException(422)
                    next_parent = (data.parent_id.strip() or None) if data.parent_id is not None else row["parent_id"]
                    db.execute("UPDATE products SET product_id=?,parent_id=?,price=?,stock=? WHERE id=?",
                               (next_name, next_parent, data.price, data.stock, key))
                else:
                    if not db.execute("UPDATE products SET price=?,stock=? WHERE id=?",(data.price,data.stock,key)).rowcount:
                        raise HTTPException(404)
        except sqlite3.IntegrityError:
            raise HTTPException(409, "Product name already exists")
        reload_all()
    return {"success":True}


@app.post("/api/products/{key}/photo_frame")
async def add_product_photo(req:Request, key:int, file:UploadFile):
    s = req.state.session
    async with lock:
        try:
            frame = await asyncio.to_thread(read_image, file)
            features = await asyncio.to_thread(s.counter.features, frame)
            raw_png = cv2.imencode(".png", frame)[1].tobytes()
            with connect() as db:
                row = db.execute("SELECT embedding FROM products WHERE id=?", (key,)).fetchone()
                if not row:
                    raise HTTPException(404)
                stats = db.execute("SELECT COUNT(*), COALESCE(MAX(angle), -1) FROM photos WHERE product=?", (key,)).fetchone()
                count, max_angle = int(stats[0]), int(stats[1])
                new_emb = np.asarray(features[0], dtype=np.float32)
                if count > 0 and row["embedding"]:
                    old_emb = np.frombuffer(row["embedding"], dtype=np.float32)
                    merged = ((old_emb * count) + new_emb) / (count + 1)
                else:
                    merged = new_emb
                db.execute("INSERT INTO photos VALUES(?,?,?)", (key, max_angle + 1, raw_png))
                db.execute("UPDATE products SET embedding=? WHERE id=?", (merged.astype("float32").tobytes(), key))
            reload_all()
            return {"status": "success", "photo_count": count + 1}
        except ValueError as exc:
            return JSONResponse({"error": str(exc)}, 409)


@app.delete("/api/products/{key}")
async def delete(key:int):
    async with lock:
        with connect() as db:
            if not db.execute("DELETE FROM products WHERE id=?",(key,)).rowcount:
                raise HTTPException(404)
        reload_all()
    return {"success":True}


def read_image(file):
    if file.content_type not in ("image/png","image/jpeg") or file.size>5242880:
        raise HTTPException(415)
    try:
        return decode(file.file.read())
    except ValueError as exc:
        raise HTTPException(422,str(exc))


@app.post("/api/register_frame")
async def register_with_frame(req:Request,file:UploadFile,product_id:str=Query(min_length=1,max_length=100),
                              price:float=Query(gt=0,le=10000000,multiple_of=0.01),
                              stock:int=Query(ge=0,le=1000000),parent_id:str=Query("",max_length=80),
                              require_coin:bool=False,is_cylindrical:bool=False,capture_step:int=Query(1,ge=1,le=3)):
    s=req.state.session
    product_id=product_id.strip()
    if not product_id or not product_id.isprintable():
        raise HTTPException(422)
    async with lock:
        try:
            frame=await asyncio.to_thread(read_image,file)
            features=await asyncio.to_thread(s.counter.features,frame)
            if require_coin and not features[-1]:
                raise ValueError("Place a reference coin beside the product")
            if not is_cylindrical or capture_step==1:
                s.angles=[]
                s.product=product_id
            if s.product!=product_id or len(s.angles)!=capture_step-1:
                raise ValueError("Restart the angle sequence")
            s.angles.append((cv2.imencode(".png",frame)[1].tobytes(),features))
            if is_cylindrical and capture_step<3:
                return {"status":"partial","message":"Rotate product for the next view"}
            register(s.counter,product_id,price,stock,parent_id.strip(),s.angles)
            s.angles=[]
            reload_all()
            return {"status":"success"}
        except (ValueError,sqlite3.IntegrityError) as exc:
            return JSONResponse({"error":str(exc)},409)


@app.post("/api/detect_frame")
async def detect_frame(req:Request,file:UploadFile):
    s=req.state.session
    if lock.locked():
        raise HTTPException(429)
    async with lock:
        frame=await asyncio.to_thread(read_image,file)
        added,product_name,score,s.status=await asyncio.to_thread(s.counter.detect_and_add_to_cart,frame)
        if product_name and product_name in s.counter.product_ids:
            idx = s.counter.product_ids.index(product_name)
            s.last_scan = {
                "matched": bool(added),
                "name": product_name,
                "price": float(s.counter.prices[idx]),
                "stock": int(s.counter.stocks[idx]),
                "parent_id": s.counter.parent_ids[idx] or "",
                "real_diameter_mm": float(s.counter.real_diameters[idx] or 0.0),
                "confidence": round(float(score or 0.0), 4),
            }
        elif not s.counter.occupied:
            s.last_scan = None
        return s.state()


def action(s,msg):
    c=s.counter
    op=msg.get("action")
    if op=="checkout":
        if msg.get("items") != c.cart:
            s.status="Cart changed. Review and confirm again"
            return
        ok,result=c.checkout(msg.get("customer_id"))
        if ok:
            reload_all()
            s.status="Checkout complete"
            return result
        s.status=result
    elif op=="clear":
        c.clear_cart()
        s.status="Cleared"
    elif op=="remove_last":
        c.remove_last_item()
        s.status="Removed"
    elif op=="next_scan":
        c.occupied=False
        c.empty_frames=0
        c.vote_buffer.clear()
        s.status="Ready"
    elif op=="remove_item":
        name=str(msg.get("name","")).strip()
        if not name or len(name)>100:
            return
        before=len(c.cart)
        c.cart=[i for i in c.cart if i["name"]!=name]
        if len(c.cart)<before:
            c.recent_detections=[p for p in c.recent_detections if p!=name]
            if c.last_detected_product==name:
                c.last_detected_product=None
                c.last_detection_time=0
            c.occupied=False
            c.empty_frames=0
            c.vote_buffer.clear()
            s.status="Removed"
    elif op in ("quantity","manual"):
        name=str(msg.get("name","")).strip()
        item=next((i for i in c.cart if i["name"]==name),None)
        delta=1 if op=="manual" else msg.get("delta")
        if not name or len(name)>100 or type(delta)!=int or delta not in (-1,1):
            return
        if item:
            limit=10000 if item.get("manual") else (c.stocks[c.product_ids.index(name)] if name in c.product_ids else 0)
            if 1<=item["quantity"]+delta<=limit:
                item["quantity"]+=delta
                s.status="Updated"
            else:
                s.status="Check available stock"
        elif op=="manual" and len(c.cart)<200:
            manual=name not in c.product_ids
            price=msg.get("price") if manual else c.prices[c.product_ids.index(name)]
            if type(price) not in (float,int) or not 0.01<=price<=10000000:
                return
            if not manual and c.stocks[c.product_ids.index(name)]<1:
                s.status="Out of stock"
                return
            c.cart.append(dict(name=name,price=round(price,2),quantity=1,manual=manual,
                               confidence=1,timestamp=time.strftime("%H:%M:%S")))
            s.status="Added"


@app.websocket("/ws/cart")
async def websocket_endpoint(ws:WebSocket):
    if ws.headers.get("origin") not in origins or not allowed(("socket",ws.client.host),60):
        return await ws.close()
    await ws.accept()
    try:
        token=await asyncio.wait_for(ws.receive_text(),5)
        s=sessions.get(token)
        if not s or s.expires<=time.monotonic():
            return await ws.close(1008)
        await ws.send_json(s.state())
        while True:
            message=await ws.receive_json()
            if sessions.get(token) is not s or s.expires<=time.monotonic() or not isinstance(message,dict) or not allowed(("action",token),120):
                return await ws.close(1008)
            async with lock:
                bill=action(s,message)
                await asyncio.wait_for(ws.send_json({**s.state(),"bill":bill}),3)
    except (WebSocketDisconnect,TimeoutError,ValueError):
        return


class CustomerInput(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    phone: str = Field(min_length=1, max_length=32)


class CustomerSearch(BaseModel):
    term: str = Field(min_length=2, max_length=100)


def international_phone(value):
    compact = re.sub(r"[ ()-]", "", value.strip())
    if re.fullmatch(r"[0-9]{10}", compact):
        compact = "91" + compact
    if not re.fullmatch(r"\+?[1-9][0-9]{7,14}", compact):
        raise HTTPException(422, "Use a 10-digit Indian number or an international number with country code.")
    return compact.lstrip("+")


@app.post("/api/customers", status_code=201)
def create_customer(data: CustomerInput):
    name = " ".join(data.name.split())
    if not name or not name.isprintable():
        raise HTTPException(422, "Enter a customer name.")
    phone = international_phone(data.phone)
    try:
        with connect() as db:
            return dict(db.execute(
                "INSERT INTO customers(name,phone) VALUES(?,?) RETURNING id,name,phone",
                (name, phone)
            ).fetchone())
    except sqlite3.IntegrityError:
        raise HTTPException(409, "This number is already saved. Search for it to select the customer.")


@app.post("/api/customers/search")
def find_customers(data: CustomerSearch):
    term = data.term.strip()
    if len(term) < 2:
        return []
    digits = re.sub(r"[^0-9]", "", term)
    with connect() as db:
        return [dict(row) for row in db.execute("""
            SELECT id,name,phone FROM customers
            WHERE instr(lower(name),lower(?)) OR (length(?) >= 2 AND instr(phone,?))
            ORDER BY name COLLATE NOCASE LIMIT 10
        """, (term, digits, digits))]


@app.get("/api/customers")
def customers():
    with connect() as db:
        return [dict(row) for row in db.execute("""
            SELECT c.id,c.name,c.phone,COUNT(b.id) bill_count,
                COALESCE(SUM(b.total_paise),0)/100.0 total,MAX(b.created_at) last_bill
            FROM customers c LEFT JOIN bills b ON b.customer_id=c.id
            GROUP BY c.id ORDER BY c.id DESC
        """)]


@app.get("/api/customers/{customer_id}/bills")
def customer_bills(customer_id: int):
    with connect() as db:
        return [dict(row) for row in db.execute("""
            SELECT b.id,b.created_at,b.total_paise/100.0 total,SUM(s.quantity) units
            FROM bills b JOIN sales s ON s.bill_id=b.id
            WHERE b.customer_id=? GROUP BY b.id ORDER BY b.id DESC
        """, (customer_id,))]


@app.get("/api/bills/{bill_id}")
def get_bill(bill_id: int):
    with connect() as db:
        row = db.execute("""
            SELECT b.*,c.name,c.phone FROM bills b
            LEFT JOIN customers c ON c.id=b.customer_id WHERE b.id=?
        """, (bill_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Bill not found")
        items = [dict(item) for item in db.execute("""
            SELECT product_id name, quantity, price_per_unit price
            FROM sales WHERE bill_id=? ORDER BY id
        """, (bill_id,))]
        customer = None
        if row["customer_id"]:
            customer = dict(id=row["customer_id"],name=row["name"],phone=row["phone"])
        return dict(id=row["id"],customer=customer,items=items,total=row["total_paise"]/100,
                    timestamp=row["created_at"].replace(" ","T")+"Z")


@app.get("/api/customers/{customer_id}")
def get_customer(customer_id: int):
    with connect() as db:
        customer = db.execute("SELECT id,name,phone FROM customers WHERE id=?", (customer_id,)).fetchone()
        if customer is None:
            raise HTTPException(404, "Customer not found")
        return dict(customer)
