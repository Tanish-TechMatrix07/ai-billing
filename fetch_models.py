import hashlib
import sys
import urllib.request
from pathlib import Path

sha = "40d365715913c9da98579312b702a82c18be219cc2a73407c4526f58eba950af"
checksums = {
    "ViT-B-32.pt": sha,
    "yolo11n-seg.pt":"55ed65c56c91713d23e8402371c6c49a6fd84f257f7dce452e8d70e41dcbe152",
    "yolo11x-seg.pt":"4e53a5f5fd3ee2ae3361c62169c6bb3ed4ae251dd0e57606e230955aa52d919c",
    "dinov2_vits14_pretrain.pth":"b938bf1bc15cd2ec0feacfe3a1bb553fe8ea9ca46a7e1d8d00217f29aef60cd9",
    "dinov2_vitb14_pretrain.pth":"0b8b82f85de91b424aded121c7e1dcc2b7bc6d0adeea651bf73a13307fad8c73",
}
urls = [f"https://openaipublic.azureedge.net/clip/models/{sha}/ViT-B-32.pt"]
for mode, y, d in [('lite','n','s'), ('full','x','b')]:
    if len(sys.argv)==1 or mode in sys.argv:
        urls += [f"https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11{y}-seg.pt",
                 f"https://dl.fbaipublicfiles.com/dinov2/dinov2_vit{d}14/dinov2_vit{d}14_pretrain.pth"]
Path("weights").mkdir(exist_ok=True)
failed = []
for url in urls:
    dest = Path("weights",url.split("/")[-1])
    print(dest,flush=True)
    try:
        if not dest.exists():
            tmp = dest.with_suffix(".part")
            urllib.request.urlretrieve(url,tmp)
            if tmp.stat().st_size < 5000000:
                raise ValueError("Incomplete download")
        candidate = dest if dest.exists() else tmp
        with candidate.open("rb") as f:
            digest = hashlib.file_digest(f,"sha256").hexdigest()
        print(digest,flush=True)
        if digest != checksums[dest.name]:
            raise ValueError("Model digest mismatch")
        if candidate != dest:
            candidate.replace(dest)
    except Exception as exc:
        print(exc,flush=True)
        failed.append(url)
if failed:
    sys.exit(str(failed))
