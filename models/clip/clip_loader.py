from runtime_config import device
import clip
from PIL import Image



print(f"Loading CLIP model on {device}...")
model, preprocess = clip.load("weights/ViT-B-32.pt", device=device)
model.eval()
print("CLIP model loaded successfully!")
