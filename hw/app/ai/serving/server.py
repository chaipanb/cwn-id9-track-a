#!/usr/bin/env python3
"""SiteGate YOLO11s inference API with bounded asynchronous micro-batching."""
from __future__ import annotations

import asyncio
import base64
from email import policy
from email.parser import BytesParser
import io
import os
import sys
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from PIL import Image, UnidentifiedImageError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "train"))
from common import RAW_MIN_CONF, answer_from_raw, raw_boxes

MODEL_PATH = Path(os.environ.get("MODEL_PATH", "best.pt"))
API_KEY = os.environ.get("API_KEY", "")
MODE = os.environ.get("MODE", "micro").lower()
MAX_BATCH = max(1, int(os.environ.get("MAX_BATCH", "32")))
MAX_WAIT_MS = max(0, int(os.environ.get("MAX_WAIT_MS", "5")))
IMGSZ = int(os.environ.get("IMGSZ", "640"))
CONF_THRESHOLD = float(os.environ.get("CONF", "0.10"))
SERVER_ID = os.environ.get("SERVER_ID", "unknown")

app = FastAPI(title="SiteGate YOLO11s", docs_url=None, redoc_url=None)
model: Any = None
batch_queue: asyncio.Queue = asyncio.Queue()
batch_task: asyncio.Task | None = None


def decode_image(data: bytes) -> Image.Image:
    try:
        with Image.open(io.BytesIO(data)) as im:
            im.verify()
        with Image.open(io.BytesIO(data)) as im:
            return im.convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(status_code=400, detail="invalid or unreadable image") from exc


async def parse_request(request: Request) -> tuple[bytes, str]:
    content_type = request.headers.get("content-type", "").lower()
    try:
        if content_type.startswith("multipart/form-data"):
            body = await request.body()
            message = BytesParser(policy=policy.default).parsebytes(
                f"Content-Type: {request.headers['content-type']}\r\nMIME-Version: 1.0\r\n\r\n".encode()
                + body
            )
            if not message.is_multipart():
                raise HTTPException(status_code=400, detail="invalid multipart body")
            for part in message.iter_parts():
                if (part.get_content_disposition() == "form-data"
                        and part.get_param("name", header="Content-Disposition") == "file"):
                    payload = part.get_payload(decode=True)
                    if payload is not None:
                        return payload, part.get_filename() or "image.jpg"
            raise HTTPException(status_code=400, detail="multipart field 'file' is required")
        if content_type.startswith("application/json"):
            body = await request.json()
            filename, encoded = body.get("filename"), body.get("image_b64")
            if not isinstance(filename, str) or not isinstance(encoded, str):
                raise HTTPException(status_code=400, detail="JSON requires filename and image_b64")
            try:
                return base64.b64decode(encoded, validate=True), filename
            except (ValueError, base64.binascii.Error) as exc:
                raise HTTPException(status_code=400, detail="invalid image_b64") from exc
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail="invalid request body") from exc
    raise HTTPException(status_code=415, detail="use multipart/form-data or application/json")


def infer_batch(images: list[Image.Image]) -> list[dict]:
    if os.environ.get("SMOKE") == "1":
        return [{"boxes": [{"cls": "Person", "conf": 0.75, "xyxy": [10, 10, 60, 80]}],
                 "conf_threshold": CONF_THRESHOLD, "imgsz": IMGSZ} for _ in images]
    # Ultralytics accepts a list of PIL images and executes one batched forward pass.
    results = model.predict(images, imgsz=IMGSZ, conf=RAW_MIN_CONF, device=0,
                            verbose=False, stream=False)
    if len(results) != len(images):
        raise RuntimeError(f"model returned {len(results)} results for {len(images)} images")
    return [{"boxes": raw_boxes(result, RAW_MIN_CONF),
             "conf_threshold": CONF_THRESHOLD, "imgsz": IMGSZ} for result in results]


async def batch_worker() -> None:
    while True:
        first = await batch_queue.get()
        batch = [first]
        deadline = asyncio.get_running_loop().time() + MAX_WAIT_MS / 1000
        while len(batch) < MAX_BATCH:
            remaining = deadline - asyncio.get_running_loop().time()
            if remaining <= 0:
                break
            try:
                batch.append(await asyncio.wait_for(batch_queue.get(), timeout=remaining))
            except asyncio.TimeoutError:
                break
        try:
            outputs = await asyncio.to_thread(infer_batch, [entry[0] for entry in batch])
            for (_, future), output in zip(batch, outputs):
                if not future.done():
                    future.set_result(output)
        except Exception as exc:
            for _, future in batch:
                if not future.done():
                    future.set_exception(exc)
        finally:
            for _ in batch:
                batch_queue.task_done()


@app.on_event("startup")
async def startup() -> None:
    global model, batch_task
    if not MODEL_PATH.is_file():
        raise RuntimeError(f"MODEL_PATH does not exist: {MODEL_PATH}")
    if os.environ.get("SMOKE") == "1":
        model = object()
    else:
        from ultralytics import YOLO
        model = YOLO(str(MODEL_PATH))
    # Warm-up before /health becomes available.
    await asyncio.to_thread(infer_batch, [Image.new("RGB", (IMGSZ, IMGSZ))])
    batch_task = asyncio.create_task(batch_worker(), name="sitegate-microbatch")


@app.on_event("shutdown")
async def shutdown() -> None:
    if batch_task is not None:
        batch_task.cancel()
        try:
            await batch_task
        except asyncio.CancelledError:
            pass


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "server": SERVER_ID, "mode": MODE,
            "model": MODEL_PATH.name, "device": os.environ.get("CUDA_VISIBLE_DEVICES", "0")}


@app.post("/predict")
async def predict(request: Request) -> JSONResponse:
    if API_KEY and request.headers.get("authorization") != f"Bearer {API_KEY}":
        raise HTTPException(status_code=401, detail="invalid bearer token")
    data, _filename = await parse_request(request)
    image = decode_image(data)
    future = asyncio.get_running_loop().create_future()
    await batch_queue.put((image, future))
    try:
        raw = await future
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"inference failed: {type(exc).__name__}") from exc
    # The dispatcher computes its own answer from raw; including it is useful to direct API callers.
    raw["answer"] = answer_from_raw(raw["boxes"], raw["conf_threshold"])
    return JSONResponse(raw)
