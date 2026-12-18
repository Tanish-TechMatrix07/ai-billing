"""Use only with an isolated, initially empty test server on port 8001."""
from pathlib import Path
import json, sys, time
import requests
from dotenv import dotenv_values
from websockets.sync.client import connect
import numpy as np
import cv2

url="http://127.0.0.1:8001"
api=requests.Session()
def login(role):
    r=api.post(url+"/api/login",json=dict(role=role,password=dotenv_values(".env")[role.upper()+"_PASSWORD"]))
    r.raise_for_status()
    token=r.json()["token"]
    api.headers["Authorization"]="Bearer "+token
    return token

assert api.get(url+"/api/products").status_code==401
login("staff")
assert api.get(url+"/api/products").status_code==403
assert api.get(url+"/api/customers").status_code==403
assert api.get(url+"/api/bills/1").status_code==403
token=login("admin")
def get(name):
    return api.get(url+"/api/"+name).json()

def upload(name, raw, **params):
    t=time.perf_counter()
    r=api.post(url+"/api/"+name+"_frame",files={"file":("photo.jpg",raw,"image/jpeg")},params=params)
    print(name,r.status_code,round(time.perf_counter()-t,3),r.text[:300],flush=True)
    return r.json()

def photo(name):
    return Path("data/registered_products",name+".jpg").read_bytes()

def scan(raw,n=1):
    for i in range(n):
        state=upload("detect",raw)
    return state

def gap():
    scan(cv2.imencode(".jpg",np.full((240,320,3),180,np.uint8))[1].tobytes(),2)

def socket_action(op,**kwargs):
    if op=="checkout":
        kwargs["items"]=get("status")["items"]
    ws.send(json.dumps(dict(action=op,**kwargs)))
    return json.loads(ws.recv(timeout=10))

small=photo("VASELINE 20G")
big=photo("VASELINE  50 G")
if "restart" in sys.argv:
    customer=get("customers")[0]
    assert customer["bill_count"]==1 and customer["total"]==120
    assert get("bills/1")["customer"]["id"]==customer["id"]
    print(get("products"),get("sales"))
    assert [p["stock"] for p in get("products")]==[3,4]
    assert scan(small,3)["total"]==30
    sys.exit()
assert get("products")==[] and get("customers")==[]
customer_data={"name":"Test customer","phone":"+1 202 555 0114"}
customer=api.post(url+"/api/customers",json=customer_data).json()
assert customer["phone"]=="12025550114"
assert api.post(url+"/api/customers",json=customer_data).status_code==409
assert api.post(url+"/api/customers",json={"name":"Test","phone":"xyz"}).status_code==422
history=f"customers/{customer['id']}/bills"
assert "detail" in upload("detect",b"broken")
for raw,name,price in [(small,"Jar 20",30),(big,"Jar 50",60)]:
    assert upload("register",raw,product_id=name,price=price,stock=5,parent_id="Jar")["status"]=="success"
assert not scan(photo("controller"),3)["items"]
assert scan(small,3)["total"]==30
assert scan(small,3)["total"]==30
gap()
assert scan(small,3)["total"]==60
gap()
assert scan(big,3)["total"]==120
with connect("ws://127.0.0.1:8001/ws/cart",origin="http://localhost:3000",proxy=None) as ws:
    ws.send(token)
    print(ws.recv())
    assert socket_action("quantity",name="Jar 20",delta=1)["total"]==150
    assert socket_action("quantity",name="Jar 20",delta=-1)["total"]==120
    key=get("products")[1]["id"]
    def stock(n):
        assert api.put(url+f"/api/products/{key}",json={"price":60,"stock":n}).ok
    assert not socket_action("checkout",customer_id=999999)["bill"]
    stock(0)
    assert not socket_action("checkout",customer_id=customer["id"])["bill"] and not get(history) and not get("sales") and get("products")[0]["stock"]==5
    stock(5)
    receipt=socket_action("checkout", customer_id=customer["id"])
    assert get(history)[0]["units"]==3
    saved=get("bills/"+str(receipt["bill"]["id"]))
    assert saved["customer"]==customer and len(saved["items"])==2 and saved["total"]==120
    assert all(row["bill_id"]==saved["id"] for row in get("sales"))
    print(receipt)
    assert receipt["bill"]["total"]==120 and not socket_action("checkout")["bill"]
assert [p["stock"] for p in get("products")]==[3,4] and len(get("sales"))==2
print("Passed")
