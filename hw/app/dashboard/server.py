#!/usr/bin/env python3
"""Local SiteGate live dashboard. Reads the rented host through an existing SSH path."""
from __future__ import annotations

import argparse
import csv
import html
import json
import subprocess
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote

PAGE = r'''<!doctype html><html><head><meta charset="utf-8"><title>SiteGate Live Training</title>
<style>*{box-sizing:border-box}body{margin:0;background:#0c1220;color:#e6edf7;font:15px system-ui}header{height:48px;padding:10px 18px;background:#151f31;display:flex;justify-content:space-between}main{width:1280px;height:672px;margin:auto;padding:10px;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:10px}.panel{background:#141e2e;border:1px solid #2a3a52;border-radius:9px;padding:10px;overflow:hidden}.panel h2{font-size:15px;margin:0 0 8px;color:#91b9f3}.vast img{width:100%;height:245px;object-fit:contain;background:#080d16}.mono{white-space:pre-wrap;font:13px ui-monospace,monospace}canvas{width:100%;height:245px}.meter{height:10px;background:#28394f;border-radius:8px;overflow:hidden}.meter i{display:block;height:100%;background:#43cb8b;width:0}.muted{color:#95a4b9}</style></head><body>
<header><b>SiteGate · Live Training Dashboard</b><span id="clock"></span></header><main>
<section class="panel vast"><h2>Vast.ai · Instances</h2><img id="vast" src="/vast.jpg" alt="Latest sanitized Vast.ai Instances capture"><div class="muted" id="vast-note"></div></section>
<section class="panel"><h2>nvidia-smi · both GPUs</h2><div id="gpu" class="mono">Connecting…</div></section>
<section class="panel"><h2>Training · loss and validation</h2><canvas id="chart" width="600" height="245"></canvas><div class="muted" id="chart-note"></div></section>
<section class="panel"><h2>Evaluation progress</h2><div id="eval"></div><div class="muted" id="upstreams"></div></section></main>
<script>
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function plot(rows){let c=document.querySelector('#chart'),x=c.getContext('2d'),w=c.width,h=c.height;x.clearRect(0,0,w,h);x.strokeStyle='#30425c';for(let i=0;i<5;i++){let y=12+i*(h-30)/4;x.beginPath();x.moveTo(40,y);x.lineTo(w-8,y);x.stroke()}if(!rows.length)return;let vals=rows.map(r=>+r.train_loss).filter(Number.isFinite);if(!vals.length)return;let lo=Math.min(...vals),hi=Math.max(...vals),span=hi-lo||1;x.strokeStyle='#46d4a0';x.lineWidth=2;x.beginPath();vals.forEach((v,i)=>{let px=40+i*(w-52)/Math.max(1,vals.length-1),py=h-18-(v-lo)/span*(h-38);i?x.lineTo(px,py):x.moveTo(px,py)});x.stroke();x.fillStyle='#91a3bc';x.fillText('optimizer step',w-100,h-3)}
async function refresh(){try{let d=await(await fetch('/api/state',{cache:'no-store'})).json();document.querySelector('#clock').textContent=`${new Date().toISOString()} · ${d.phase} · ${d.nonce} · ${d.commit}`;document.querySelector('#gpu').textContent=d.gpu||'nvidia-smi unavailable';document.querySelector('#vast-note').textContent=d.instance;plot(d.train);document.querySelector('#chart-note').textContent=`train steps: ${d.train.length} · latest val loss ${d.val.at(-1)?.val_loss??'—'} · val mAP50 ${d.val.at(-1)?.val_metric??'—'}`;document.querySelector('#eval').innerHTML=d.evals.map(e=>`<p>${esc(e.name)} · ${e.done}/${e.total} · errors ${e.errors}</p><div class="meter"><i style="width:${e.total?100*e.done/e.total:0}%"></i></div>`).join('');document.querySelector('#upstreams').textContent=d.upstreams.map(x=>`${x.name}: ${x.count} responses`).join(' · ')}catch(e){document.querySelector('#gpu').textContent='SSH tunnel unavailable: '+e}}setInterval(refresh,5000);refresh();
</script></body></html>'''


class Dashboard(ThreadingHTTPServer):
    daemon_threads = True


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--bind', default='127.0.0.1')
    p.add_argument('--port', type=int, default=8765)
    p.add_argument('--ssh-host', required=True, help='SSH alias or user@host; use your existing tunnel/agent')
    p.add_argument('--ssh-port', type=int, default=22)
    p.add_argument('--remote-hw', default='~/hw')
    p.add_argument('--nonce', default='3j9y6xnf60ie')
    p.add_argument('--vast-image', type=Path, help='sanitized Instances screenshot, refreshed separately')
    a = p.parse_args()
    remote = a.remote_hw

    def ssh(command, timeout=4):
        try:
            r = subprocess.run(['ssh', '-p', str(a.ssh_port), '-o', 'BatchMode=yes', a.ssh_host, command],
                               capture_output=True, text=True, timeout=timeout, check=False)
            return r.stdout if r.returncode == 0 else ''
        except (OSError, subprocess.TimeoutExpired):
            return ''

    def read_csv(path, limit=600):
        raw = ssh(f"cat {remote}/{path}", 6)
        try: return list(csv.DictReader(raw.splitlines()))[-limit:]
        except Exception: return []

    def eval_file(path):
        raw = ssh(f"cat {remote}/results/quality/{path}", 6)
        rows=[]
        for line in raw.splitlines():
            try: rows.append(json.loads(line))
            except ValueError: pass
        return rows

    def state():
        phase = ssh(f"cat {remote}/PHASE").strip() or 'connecting'
        gpu = ssh('/usr/bin/nvidia-smi --query-gpu=index,name,utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits')
        train, val = read_csv('results/train/train-log.csv'), read_csv('results/train/val-log.csv')
        evals=[]
        for name,path in [('baseline','baseline_predictions.jsonl'),('trained','predictions.jsonl')]:
            rows=eval_file(path);evals.append({'name':name,'done':len(rows),'total':len(rows),'errors':sum(bool(r.get('error')) for r in rows)})
        ups={}
        for rows in (eval_file('baseline_predictions.jsonl'),eval_file('predictions.jsonl')):
            for r in rows:
                k=r.get('x_upstream') or 'unknown';ups[k]=ups.get(k,0)+1
        commit=ssh('cd ~/evidence && git rev-parse --short HEAD 2>/dev/null').strip() or '—'
        instance=f"tag: {html.escape(ssh('cat ~/evidence/evidence/live/TAG 2>/dev/null').strip() or 'hw-9a-3j9y6x')} · Vast.ai Instances screenshot is sanitized locally"
        return {'phase':phase,'nonce':a.nonce,'gpu':gpu.strip(),'train':train,'val':val,'evals':evals,
                'upstreams':[{'name':k,'count':v} for k,v in sorted(ups.items())], 'commit':commit,'instance':instance}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path == '/': body=PAGE.encode();ctype='text/html; charset=utf-8'
            elif self.path == '/api/state': body=json.dumps(state()).encode();ctype='application/json'
            elif self.path == '/vast.jpg' and a.vast_image and a.vast_image.is_file(): body=a.vast_image.read_bytes();ctype='image/jpeg'
            else: self.send_error(404);return
            self.send_response(200);self.send_header('Content-Type',ctype);self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
        def log_message(self,*args): pass

    print(f'Dashboard: http://{a.bind}:{a.port} · polling {a.ssh_host}:{a.ssh_port}', flush=True)
    Dashboard((a.bind,a.port),Handler).serve_forever()

if __name__ == '__main__': main()
