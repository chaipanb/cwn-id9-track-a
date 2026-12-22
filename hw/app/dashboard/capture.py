#!/usr/bin/env python3
"""Capture dashboard frames every 20 seconds and immediately scp them to ~/evidence."""
import argparse
import io
import subprocess
import time
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright


def jpeg_under_limit(png: bytes, limit=150_000) -> bytes:
    image=Image.open(io.BytesIO(png)).convert('RGB')
    if image.size != (1280,720): image=image.resize((1280,720))
    for quality in (70,65,60,55,50,45,40,35,30):
        out=io.BytesIO();image.save(out,format='JPEG',quality=quality,optimize=True)
        if out.tell() <= limit:return out.getvalue()
    raise RuntimeError('dashboard screenshot cannot fit the 150 KB frame limit')


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--url',default='http://127.0.0.1:8765')
    p.add_argument('--ssh-host',required=True,help='SSH alias or user@host accepted by ssh/scp')
    p.add_argument('--ssh-port',type=int,default=22)
    p.add_argument('--phase',choices=('train','eval'),required=True)
    p.add_argument('--start',type=int,default=1)
    p.add_argument('--interval',type=float,default=20)
    p.add_argument('--local-dir',type=Path,default=Path('dashboard-frames'))
    p.add_argument('--count',type=int,default=0,help='0 captures until Ctrl-C')
    a=p.parse_args();a.local_dir.mkdir(parents=True,exist_ok=True)
    remote='~/evidence/evidence/live/timelapse/frames/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        page=browser.new_page(viewport={'width':1280,'height':720},device_scale_factor=1)
        page.goto(a.url,wait_until='networkidle',timeout=30000)
        i=a.start
        try:
            while not a.count or i<a.start+a.count:
                due=time.monotonic()+a.interval
                data=jpeg_under_limit(page.screenshot(type='png',animations='disabled'))
                name=f'{a.phase}_{i:04d}.jpg'; local=a.local_dir/name
                local.write_bytes(data)
                subprocess.run(['scp','-P',str(a.ssh_port),str(local),f'{a.ssh_host}:{remote}{name}'],check=True)
                print(f'uploaded {name} ({len(data)} bytes)',flush=True)
                i+=1
                time.sleep(max(0,due-time.monotonic()))
        except KeyboardInterrupt: pass
        finally: browser.close()

if __name__=='__main__':main()
