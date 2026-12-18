"""Build an upload archive from an allowlist, never from the whole working tree."""
import io
from pathlib import Path
import tarfile
import hashlib

root = Path(__file__).resolve().parents[1]
out = root / "oracle" / "visioncart-oci.tar.gz"
files = {}
def add(name, dest=None):
    path = root / name
    if not path.is_file() or not path.resolve().is_relative_to(root):
        raise ValueError(name)
    files[dest or name] = path

for name in ("Dockerfile .dockerignore requirements-web.txt fetch_models.py catalog.py "
             "web_api_cloud.py customer_checkout_backend.py runtime_config.py").split():
    add(name)
for folder in ("database","models","utils"):
    for p in (root/folder).rglob("*.py"):
        add(p.relative_to(root).as_posix())
for name in "install.sh backup.sh import-empty.sh compose.yaml site.template http.conf visioncart-renew.service visioncart-renew.timer".split():
    add("oracle/"+name,name)
add("oracle/web.Dockerfile","vision-cart-web/Dockerfile")
web="vision-cart-web/"
for name in "package.json package-lock.json tsconfig.json postcss.config.mjs next.config.ts next-run.cjs".split():
    add(web+name)
for folder in ("src","public"):
    for p in (root/web/folder).rglob("*"):
        if p.suffix in {".tsx",".ts",".css",".svg"}:
            add(p.relative_to(root).as_posix())

with tarfile.open(out,"w:gz") as archive:
    for name,path in sorted(files.items()):
        data=path.read_bytes().replace(b"\r\n",b"\n")
        info=tarfile.TarInfo(name)
        info.mode=0o755 if name.endswith(".sh") else 0o644
        info.size=len(data)
        archive.addfile(info,io.BytesIO(data))
with tarfile.open(out) as archive:
    assert set(archive.getnames()) == set(files)
    for item in archive:
        assert item.isfile() and not item.name.startswith("/") and ".." not in Path(item.name).parts
        assert not item.name.endswith((".db",".key",".env",".pem",".pt",".pth"))
print(out,len(files),"files",hashlib.sha256(out.read_bytes()).hexdigest())
