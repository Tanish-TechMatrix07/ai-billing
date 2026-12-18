import os
from pathlib import Path
from dotenv import load_dotenv
import torch

load_dotenv()
os.environ["YOLO_AUTOINSTALL"]="false"
os.environ["YOLO_OFFLINE"]="true"
PROFILE = os.getenv("MODEL_PROFILE", "full")
if PROFILE not in {"lite", "full"}:
    raise ValueError("MODEL_PROFILE must be full or lite")
YOLO_PATH = "weights/yolo11n-seg.pt" if PROFILE == "lite" else "weights/yolo11x-seg.pt"
DINO = "dinov2_vits14" if PROFILE == "lite" else "dinov2_vitb14"
DATA = Path(os.getenv("DATA_DIR", "database"))
DB = DATA / "visioncart.db"
device = "cuda" if torch.cuda.is_available() and os.getenv("DEVICE") != "cpu" else "cpu"
torch.set_num_threads(int(os.getenv("TORCH_THREADS", "4")))
