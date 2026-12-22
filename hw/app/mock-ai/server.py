from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import re
import time
from urllib.parse import urlparse

PORT = int(os.getenv('MOCK_PORT', '8101'))
DELAY = int(os.getenv('MOCK_DELAY_MS', '200'))

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if urlparse(self.path).path != '/predict':
            return self.send_error(404)
        length = int(self.headers.get('Content-Length', '0'))
        body = self.rfile.read(length)
        match = re.search(br'filename="([^"]+)"', body)
        filename = match.group(1).decode('utf-8', 'replace') if match else 'image.jpg'
        time.sleep(max(0, DELAY) / 1000)
        if 'poison' in filename:
            self.send_response(500)
            self.end_headers()
            return
        failures = 2 if 'fail2' in filename else 0
        try:
            attempt = int(self.headers.get('X-Attempt', '1'))
        except ValueError:
            attempt = 1
        if attempt <= failures:
            self.send_response(503)
            self.end_headers()
            return
        m = re.match(r'p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)', filename)
        p, nh, nm, nv = map(int, m.groups()) if m else (3, 0, 0, 0)
        names = [('Person', p), ('NO-Hardhat', nh), ('NO-Mask', nm), ('NO-Safety Vest', nv)]
        boxes = [{'cls': name, 'conf': 0.9} for name, count in names for _ in range(min(count, 100))]
        data = json.dumps({'boxes': boxes, 'conf_threshold': 0.25}).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *_):
        pass

ThreadingHTTPServer(('0.0.0.0', PORT), Handler).serve_forever()
