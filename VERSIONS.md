# Installed versions

Windows local installation on 18 December 2026. Python 3.12.6, Node 24.18.0, npm 12.0.2, Git base 2aa5af8c8f1d8614573b3a90aebc60f0d100f212.

OpenAI CLIP source d05afc436d78f1c48dc0dbf8e5980a9d471f35f6. Meta DINOv2 source 7764ea0f912e53c92e82eb78a2a1631e92725fc8. Model fingerprints are in fetch_models.py.

## Node direct dependencies

Transitive versions are recorded in vision-cart-web/package-lock.json.

~~~
@fontsource-variable/dm-sans@5.3.1
@fontsource-variable/manrope@5.3.2
@next/swc-wasm-nodejs@16.5.3
@tailwindcss/postcss@4.2.1
@types/node@20.19.37
@types/react-dom@19.2.3
@types/react@19.2.14
clsx@2.1.1
eslint-config-next@16.5.3
eslint@9.39.4
next@16.5.3
react-dom@19.3.1
react@19.3.1
tailwind-merge@3.5.0
tailwindcss@4.2.1
typescript@5.9.3
~~~

## Virtual environment

This inventory includes setup and testing tools. For the supported API install requirements-web.txt. The blocked scikit-learn extension is unused by the web pipeline.

~~~
annotated-doc==0.0.7
annotated-types==0.8.0
anyio==4.16.0
certifi==2026.11.20
charset-normalizer==3.5.3
click==8.5.1
clip==1.0
cloudpickle==3.1.3
colorama==0.4.6
fastapi==0.168.3
filelock==4.6.2
fsspec==2026.9.0
ftfy==6.3.1
greenlet==3.5.6
h11==0.16.0
httpcore2==2.18.1
httpcore==1.0.9
httptools==0.9.0
httpx2==2.18.1
httpx==0.29.0
idna==3.22
Jinja2==3.1.6
joblib==1.6.0
MarkupSafe==3.0.4
mpmath==1.3.0
mypy_extensions==1.2.0
narwhals==2.31.0
networkx==3.7
numpy==2.5.5
nvidia-ml-py==13.620.70
opencv-python==5.1.0.95
opentelemetry-api==1.46.2
packaging==26.4
pathspec==1.1.1
pi_heif==1.4.0
pillow==13.0.0
pip==24.2
platformdirs==4.16.0
playwright==1.66.0
psutil==7.2.2
pydantic==2.14.4
pydantic_core==2.50.5
python-dotenv==1.2.4
python-multipart==0.0.36
pytokens==0.4.1
PyYAML==6.0.5
regex==2026.12.10
requests==2.34.2
scikit-learn==1.10.0
scipy==1.18.1
setuptools==84.2.1
starlette==1.10.0
sympy==1.14.0
threadpoolctl==3.8.0
torch==2.10.0
torchvision==0.25.0
tqdm==4.70.2
truststore==0.10.5
typing-inspection==0.4.5
typing_extensions==4.16.0
ultralytics-platform==0.2.11
ultralytics-thop==2.2.6
ultralytics==8.4.246
urllib3==2.8.1
uv==0.14.0
uvicorn==0.58.0
watchfiles==1.3.0
wcwidth==0.9.6
websockets==17.4
~~~
