#!/usr/bin/env python3
"""dist/ 정적 서버 + vercel.json 의 보안 헤더를 그대로 재현 (로컬 CSP 검증용).

실제 Vercel 배포는 HTTPS 라 CSP 의 upgrade-insecure-requests 가 문제없지만,
로컬 http 테스트에서는 리소스가 https 로 강제 승격되어 깨지므로 그 지시어만 뺀다.
"""
import json
import mimetypes
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.normpath(os.path.join(HERE, '..', 'dist'))
ROOT = os.path.normpath(os.path.join(HERE, '..'))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4185

with open(os.path.join(ROOT, 'vercel.json'), encoding='utf-8') as f:
    cfg = json.load(f)

security_headers = []
cache_headers = {}
for rule in cfg.get('headers', []):
    src = rule.get('source')
    if src == '/(.*)':
        security_headers = [dict(h) for h in rule.get('headers', [])]
    elif src == '/assets/(.*)':
        cache_headers['assets'] = [dict(h) for h in rule.get('headers', [])]

for h in security_headers:
    if h['key'] == 'Content-Security-Policy':
        cleaned = h['value'].replace('upgrade-insecure-requests', '').strip()
        while '; ;' in cleaned:
            cleaned = cleaned.replace('; ;', ';')
        h['value'] = cleaned.rstrip(';').strip() + ';'

mimetypes.add_type('text/javascript', '.mjs')
mimetypes.add_type('text/javascript', '.js')
mimetypes.add_type('application/wasm', '.wasm')
mimetypes.add_type('image/svg+xml', '.svg')
mimetypes.add_type('font/woff2', '.woff2')
mimetypes.add_type('text/css', '.css')


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        path = unquote(urlparse(self.path).path)
        fs = os.path.normpath(os.path.join(DIST, path.lstrip('/')))
        if not fs.startswith(DIST):
            self.send_error(403)
            return
        if path == '/' or not os.path.exists(fs) or os.path.isdir(fs):
            # SPA 라우팅: 확장자 없는 경로는 index.html, 파일이어야 할 경로는 404
            if path != '/' and os.path.splitext(path)[1]:
                self.send_error(404)
                return
            fs = os.path.join(DIST, 'index.html')
        with open(fs, 'rb') as f:
            data = f.read()
        ctype = mimetypes.guess_type(fs)[0] or 'application/octet-stream'
        if ctype.startswith('text/') or ctype in ('application/javascript', 'application/json'):
            ctype += '; charset=utf-8'
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(data)))
        for h in security_headers:
            self.send_header(h['key'], h['value'])
        if path.startswith('/assets/'):
            for h in cache_headers.get('assets', []):
                self.send_header(h['key'], h['value'])
        self.end_headers()
        self.wfile.write(data)


if __name__ == '__main__':
    print(f'serving {DIST} on http://127.0.0.1:{PORT} with vercel.json headers', flush=True)
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
