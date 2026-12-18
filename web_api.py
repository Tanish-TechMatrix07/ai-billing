"""Local entry point for the shared browser-camera API."""
from web_api_cloud import app

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app,host="127.0.0.1",port=8000,ws_max_size=65536)
