#!/usr/bin/env python3
"""Local mix: uniform-light threshold, rembg for the rest, GrabCut only as a rembg refiner."""
from __future__ import annotations

import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HOST = "127.0.0.1"
PORT = 8787
MAX_SIDE = 1024

try:
    import cv2
    import numpy as np
    from rembg import new_session, remove
except ImportError:
    print(
        "Missing Python packages. From the repo folder run:\n"
        "  python -m pip install -r requirements-clip.txt",
        file=sys.stderr,
    )
    raise SystemExit(1)

print("Loading isnet-general-use (first run downloads the model once to this PC)…", flush=True)
SESSION = new_session("isnet-general-use")
print("Model ready.", flush=True)


def bg_is_uniform(img, thresh=12):
    border = np.concatenate([img[0], img[-1], img[:, 0], img[:, -1]])
    return border.std(axis=0).max() < thresh


def border_is_light(img, min_mean=180):
    border = np.concatenate([img[0], img[-1], img[:, 0], img[:, -1]]).astype(np.float32)
    y = border[:, 2] * 0.114 + border[:, 1] * 0.587 + border[:, 0] * 0.299
    return float(y.mean()) >= min_mean


def refine_with_grabcut(img_bgr, mask):
    k = np.ones((7, 7), np.uint8)
    gc = np.full(mask.shape, cv2.GC_PR_BGD, np.uint8)
    gc[cv2.dilate(mask, k) == 0] = cv2.GC_BGD
    gc[mask > 0] = cv2.GC_PR_FGD
    gc[cv2.erode(mask, k) > 0] = cv2.GC_FGD
    bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    cv2.grabCut(img_bgr, gc, None, bgd, fgd, 3, cv2.GC_INIT_WITH_MASK)
    return np.where((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)


def cleanup(mask):
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask)
    if n > 1:
        mask = np.where(lab == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA]), 255, 0).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    return cv2.GaussianBlur(mask, (3, 3), 0)


def fit_max_side(img_bgr):
    h, w = img_bgr.shape[:2]
    scale = min(1.0, MAX_SIDE / max(h, w))
    if scale >= 1:
        return img_bgr
    return cv2.resize(img_bgr, (max(1, int(round(w * scale))), max(1, int(round(h * scale)))), interpolation=cv2.INTER_AREA)


def remove_bg(img_bgr, grabcut: bool):
    img_bgr = fit_max_side(img_bgr)
    used_grab = False
    if bg_is_uniform(img_bgr) and border_is_light(img_bgr):
        gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
        _, mask = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
        method = "threshold"
    else:
        rgba = remove(cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB), session=SESSION)
        mask = (rgba[..., 3] > 127).astype(np.uint8) * 255
        if grabcut:
            mask = refine_with_grabcut(img_bgr, mask)
            used_grab = True
        method = "rembg"
    mask = cleanup(mask)
    out = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2BGRA)
    out[..., 3] = mask
    ok, buf = cv2.imencode(".png", out)
    if not ok:
        raise RuntimeError("Could not encode PNG.")
    return buf.tobytes(), method, used_grab


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Expose-Headers", "X-Clip-Method, X-Clip-GrabCut")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path != "/health":
            self.send_error(404)
            return
        body = json.dumps({"ok": True, "model": "isnet-general-use"}).encode("utf-8")
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path != "/remove-bg":
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 8_000_000:
            self.send_error(400, "Image too large or empty.")
            return
        raw = self.rfile.read(length)
        arr = np.frombuffer(raw, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None:
            self.send_error(400, "Could not decode image.")
            return
        grabcut = parse_qs(parsed.query).get("grabcut", ["1"])[0] != "0"
        try:
            png, method, used_grab = remove_bg(img, grabcut)
        except Exception as exc:
            msg = str(exc).encode("utf-8")
            self.send_response(500)
            self._cors()
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)
            return
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "image/png")
        self.send_header("X-Clip-Method", method)
        self.send_header("X-Clip-GrabCut", "1" if used_grab else "0")
        self.send_header("Content-Length", str(len(png)))
        self.end_headers()
        self.wfile.write(png)


if __name__ == "__main__":
    httpd = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Clip API http://{HOST}:{PORT}  (keep this window open while you try Picture stamps)", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.", flush=True)
