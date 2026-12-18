from time import perf_counter
from statistics import median
import psutil
import cv2
from PIL import Image
from runtime_config import PROFILE, device
from utils.clip_embedding import get_clip_embedding
from utils.dino_embedding import get_dino_embedding
import torch

proc = psutil.Process()
frame = cv2.imread("data/registered_products/VASELINE 20G.jpg")
image = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
print(PROFILE,device,frame.shape)
def measure(name, call):
    call()
    times=[]
    for _ in range(5):
        start=perf_counter()
        call()
        times.append(round((perf_counter()-start)*1000,1))
    mem=proc.memory_info()
    print(name,times,median(times),'ms RSS and peak MiB',round(mem.rss/2**20),round(getattr(mem,'peak_wset',0)/2**20),flush=True)

from models.yolo.yolo_loader import model
measure("YOLO",lambda:model(frame,conf=0.10,verbose=False))
from models.clip import clip_loader as clip
measure("CLIP",lambda:get_clip_embedding(image,clip.model,clip.preprocess,device))
from models.dinov2.dino_loader import dino
from customer_checkout_backend import CheckoutCounter
c=CheckoutCounter()
measure("DINO",lambda:get_dino_embedding(c.dino_transform(image).unsqueeze(0),dino,device))
