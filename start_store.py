"""Start both Windows services in the foreground and stop them together on Ctrl+C."""
import os
from pathlib import Path
import subprocess
import sys
import time
from urllib.request import urlopen
import webbrowser

root = Path(__file__).resolve().parent
os.chdir(root)
os.environ["PYTHONUTF8"] = "1"
os.environ["NEXT_TELEMETRY_DISABLED"] = "1"
home = "http://127.0.0.1:3000/login"
ready = "http://127.0.0.1:8000/ready"
children = []
try:
    children.append(subprocess.Popen([sys.executable, "-u", "web_api.py"]))
    children.append(subprocess.Popen(["node", "next-run.cjs", "start", "--hostname", "127.0.0.1",
                                      "--port", "3000"], cwd=root / "vision-cart-web"))
    opened = False
    while all(child.poll() is None for child in children):
        time.sleep(2)
        if not opened:
            try:
                for url in [ready, home]:
                    with urlopen(url, timeout=3) as response:
                        response.read()
            except OSError:
                continue
            print(home, ready, flush=True)
            webbrowser.open(home)
            opened = True
    sys.exit("A service stopped. Check for an existing server or startup errors.")
except KeyboardInterrupt:
    pass
finally:
    for child in children:
        if child.poll() is None:
            child.terminate()
