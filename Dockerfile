FROM python:3.12-slim-bookworm
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PIP_NO_CACHE_DIR=1 DATA_DIR=/var/data/store DEVICE=cpu
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates libgl1 libglib2.0-0 libgomp1 libsm6 libxext6 libxrender1 && rm -rf /var/lib/apt/lists/*
COPY requirements-web.txt .
RUN python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.10.0 torchvision==0.25.0 && python -m pip install -r requirements-web.txt && python -m pip check
RUN git init .venv/dino-src && git -C .venv/dino-src fetch --depth 1 https://github.com/facebookresearch/dinov2.git 7764ea0f912e53c92e82eb78a2a1631e92725fc8 && git -C .venv/dino-src checkout --detach FETCH_HEAD
ARG PROFILE=lite
ENV MODEL_PROFILE=${PROFILE}
COPY fetch_models.py .
RUN python fetch_models.py "$PROFILE"
COPY database/ database/
COPY models/ models/
COPY utils/ utils/
COPY catalog.py web_api_cloud.py customer_checkout_backend.py runtime_config.py ./
RUN useradd -m -u 10001 vision && mkdir -p /var/data && chown vision:vision /var/data
USER vision
EXPOSE 10000
CMD ["sh","-c","exec python -m uvicorn web_api_cloud:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1 --ws-max-size 65536 --limit-concurrency 32 --no-access-log"]
