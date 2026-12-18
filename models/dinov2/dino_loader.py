import torch
from runtime_config import DINO, device

dino = torch.hub.load(".venv/dino-src", DINO, source="local", pretrained=False)
dino.load_state_dict(torch.load(f"weights/{DINO}_pretrain.pth", map_location="cpu", weights_only=True))
dino.to(device).eval()
