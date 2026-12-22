# PROMPTS · SiteGate (แทร็ก A ข้อ 7)

พรอมต์ทุกขั้นที่ใช้จริง · ส่วนที่ 1 คือพรอมต์ที่ส่งให้ agent-team (`team.py`) ตามที่บันทึกใน `graph.json` ของแต่ละ run (คัดลอกตรงตัว) · ส่วนที่ 2 คือขั้นที่ผู้คุมทีม (Claude Code แบบโต้ตอบ) ทำเอง · คำตอบของแต่ละ node อยู่ใน `results/answers/<run>/<node>.md` และ log การเรียกอยู่ใน `agent-team/ledger.jsonl`

## run `hw9a-sitegate-20261221-094801`

**เป้าหมาย (goal):** สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case

### hw9a-sitegate-20261221-094801 · B01 · บัญชี `cyolo` · ประเภท `task` · รอ —

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B01 (1 ใน 13 บล็อก): โครงโปรเจกต์ Docker Compose, .env.example และ Next.js scaffold
รายละเอียดงาน: อ้างอิง /workspace/hw9a/docs/DESIGN.md (ส่วนข้อกำหนดของเว็บเพื่อการตรวจ) และ /workspace/hw9a/ref/app/docker-compose.yml: เปิดเว็บที่พอร์ต 3430, mount ./logs สำหรับ nginx_access.log, ตั้งค่าให้ cp .env.example .env && docker compose up -d --build รันโหมดจำลองได้ทันทีและ /api/health ตอบภายใน 600 วินาที (ใช้ healthcheck ของ db และ depends_on), สร้าง Next.js + TypeScript ใน web/ ห้ามใส่ secret จริง
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/docker-compose.yml (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): docker-compose.yml มี 5 service ชื่อ web (พอร์ต 3430), db, nginx, mock-ai-0, mock-ai-1 และ .env.example (AI_MODE=mock, ENABLE_TEST_API=1, TEST_KEY=hw-test-key, BUG_MODE=0, MOCK_DELAY_MS=200, STUDENT_TAG=hw-9a-3j9y6x) พร้อม web/package.json, web/Dockerfile, tsconfig.json, next.config.mjs, .gitignore ที่กัน .env
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ docker-compose.yml
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

### hw9a-sitegate-20261221-094801 · B02 · บัญชี `cyolo` · ประเภท `image` · รอ —

```text
โลโก้ SiteGate (PNG). โลโก้สี่เหลี่ยมจัตุรัสแบบ flat icon สำหรับเว็บตรวจอุปกรณ์ความปลอดภัยหน้าประตูไซต์ ไม่มีข้อความ พื้นหลังเรียบ (ภาพสำหรับโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case) เงื่อนไขที่ต้องครบ: ไฟล์ PNG โลโก้ SiteGate รูปหมวกนิรภัยกับประตูไซต์ก่อสร้าง โทนสีส้มนิรภัยและเทาเข้ม เรียบสะอาด ใช้บนแถบนำทางได้
```

### hw9a-sitegate-20261221-094801 · B03 · บัญชี `cyolo` · ประเภท `task` · รอ B01

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B03 (1 ใน 13 บล็อก): PostgreSQL Schema, Migration และ Seed บัญชีทดสอบ
รายละเอียดงาน: อ้างอิง /workspace/hw9a/docs/DESIGN.md (ER) และ /workspace/hw9a/ref/app/web: ตาราง units, users, sessions, batches, items (status, original_status, seq, attempts, urgent, submit_date ตาม Asia/Bangkok, file name, image bytes หรือ path, raw, answer P/NH/NM/NV, x_upstream, x_request_id), overrides (append-only: เดิม/ใหม่/ผู้แก้/เวลา/เหตุผล), dispatcher_state (paused, next_seq, urgent_streak), upstream_stats และดัชนี Outbox
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/web/db/schema.sql (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): web/db/schema.sql, web/db/migrate.ts, web/db/seed.ts และ web/lib/db.ts ครบทุกตารางตาม ER ใน DESIGN.md และ seed หน่วย U1/U2 กับ 4 บัญชี (staff1 U1, staff2 U2, reviewer1, admin1 รหัส Hw-test-pass) แบบ idempotent รันอัตโนมัติตอน web start
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/hw9a-sitegate/app/docker-compose.yml (ผลของ B01: โครงโปรเจกต์ Docker Compose, .env.example และ Next.js scaffold)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ web/db/schema.sql
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

### hw9a-sitegate-20261221-094801 · B04 · บัญชี `any` · ประเภท `review` · รอ B01

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B04 (1 ใน 13 บล็อก): กติกา R1-R4, G1-G12, BUG_MODE=1, RBAC และ Unit Tests
รายละเอียดงาน: อ้างอิง /workspace/hw9a/spec/07_sitegate.md หัวข้อ 5 และ /workspace/hw9a/docs/REQUIREMENTS.md, /workspace/hw9a/docs/BUGS-SECRET.md: evaluateStatus({P,NH,NM,NV}) ตาม R1 NH>=1 ALERT, R2 NM=1 WARN NM>=2 ALERT, R3 NV>=1 และ NV*100<=50*P WARN, NV*100>50*P ALERT, R4 P=0 หรือ P>=16 INVALID, ลำดับ INVALID>ALERT>WARN>OK (G7) เทียบด้วยจำนวนเต็ม; G8 นับ Unicode code point หลัง trim >=10; G9 ปัดครึ่งขึ้น 1 ตำแหน่ง NA เมื่อหาร 0; G10 ok*1000 < 900*denom (ต่ำกว่า 90.0 แดง) เทียบจำนวนเต็มหลังปัด; G6 Retry-After = max(60, ceil((P+n-200)/8)*60); บั๊กทำงานเฉพาะ BUG_MODE=1 ห้ามมีคำใบ้ในโค้ด
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/web/lib/rules.ts (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): web/lib/rules.ts เป็นแหล่งเดียวของกติกา R1-R4 (SiteGate) + G7, G1-G3, G6 Retry-After, G8, G9, G10 และ BUG_MODE=1 (3 บั๊กตาม BUGS-SECRET.md) พร้อม web/lib/auth.ts, web/lib/access.ts, web/lib/report.ts และ web/tests/rules.test.ts ที่ตรวจค่าขอบทุกจุดในตารางค่าขอบของ /workspace/hw9a/spec/07_sitegate.md ผ่านครบ
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/hw9a-sitegate/app/docker-compose.yml (ผลของ B01: โครงโปรเจกต์ Docker Compose, .env.example และ Next.js scaffold)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ web/lib/rules.ts
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

### hw9a-sitegate-20261221-094801 · B09 · บัญชี `yolo` · ประเภท `task` · รอ B01

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B09 (1 ใน 13 บล็อก): เตรียมข้อมูล เทรน YOLO11s (หยุดเอง ≤20 นาที) และวัด Validation
รายละเอียดงาน: อ้างอิง /workspace/hw9a/spec/07_sitegate.md หัวข้อ 2-3, 6-7, 10, /workspace/hw9a/spec/README.md หัวข้อรูปแบบของไฟล์ผลและข้อควรระวังบนเครื่องที่เช่า และโค้ด /workspace/hw9a/ref/lab1_yolo: อ้างคลาสด้วยชื่อ (Person, NO-Hardhat, NO-Mask, NO-Safety Vest) ไม่ใช่เลข, ทุกบรรทัดของ train-log.csv (tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb) และ val-log.csv (tag,ts_utc,epoch,step,val_loss,val_metric) มี tag=hw-9a-3j9y6x, train-config.json มี conf_threshold ค่าเดียวที่เลือกจาก validation, model-card.json มี sha256/bytes ของ best.pt และ baseline.pt, เขียน weights ลง ~/hw/results/train/weights/, ใช้ GPU 1 ใบ (CUDA_VISIBLE_DEVICES=0)
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/ai/train/train.py (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): มี ai/train/prepare_data.py (ดาวน์โหลด construction-site-safety รุ่น 28 รูปแบบ YOLO ด้วย ROBOFLOW_API_KEY จาก env, ใช้ train 2,605 และ valid 114 ห้ามแตะ test, เขียน results/train/data.yaml, split.json {train,val:[{id,sha256}]}, DATA-CARD.md นับกรอบต่อคลาสและภาพบวก NO-Hardhat), ai/train/train.py (seed 1136990768 ทุกไลบรารี, ≥10 epoch, หยุดเองเมื่อครบเวลา TRAIN_MAX_MIN=20 ที่ขอบ epoch โดยไม่ใช้ time=, คัดลอก baseline.pt หลัง epoch 3 บันทึกแล้ว, best.pt, เขียน train-log.csv ทุก step, val-log.csv ทุก epoch, curves.png, train-config.json, model-card.json ลง ~/hw/results/train ขณะรัน) และ ai/train/eval_val.py (val_predictions.jsonl ของ baseline และ trained + f1_no_hardhat/recall/precision/status_agreement)
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/hw9a-sitegate/app/docker-compose.yml (ผลของ B01: โครงโปรเจกต์ Docker Compose, .env.example และ Next.js scaffold)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ ai/train/train.py
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

### hw9a-sitegate-20261221-094801 · B10 · บัญชี `cyolo` · ประเภท `task` · รอ B01

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B10 (1 ใน 13 บล็อก): GPU Serving: FastAPI Micro-batching, NGINX c1/c2/c3 และ cluster.sh
รายละเอียดงาน: อ้างอิง /workspace/hw9a/ref/app/ai/serving/ และ /workspace/hw9a/ref/lab6: CUDA_VISIBLE_DEVICES=0 สำหรับพอร์ต 81xx และ =1 สำหรับ 82xx, ไฟล์ conf ที่ commit ต้องไม่มี key จริง, upstream ทุกตัว 127.0.0.1, ล็อกเป็นไฟล์เดียวต่อเนื่องห้ามหมุน, error_log ระดับ warn
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/ai/serving/cluster.sh (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): มี ai/serving/server.py (FastAPI micro-batch MAX_BATCH/รอ 5ms, โหลด MODEL_PATH, คืน raw.boxes ทุกกรอบ conf≥0.10 พิกเซลภาพต้นฉบับ + conf_threshold + imgsz), ai/serving/nginx.conf (c3: 8101-8104 และ 8201-8204, ตรวจ API key จากไฟล์ include ที่ไม่ commit, least_conn, proxy_next_upstream error timeout non_idempotent, log_format hw ลงท้าย hw-9a-3j9y6x, access_log/error_log ที่ /root/hw/results/serving/), nginx_c1.conf (8101 MAX_BATCH=1), nginx_c2.conf (8101 micro-batch) และ ai/serving/cluster.sh (start c1|c2|c3|baseline, stop, kill-gpu1, status)
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/hw9a-sitegate/app/docker-compose.yml (ผลของ B01: โครงโปรเจกต์ Docker Compose, .env.example และ Next.js scaffold)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ ai/serving/cluster.sh
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

### hw9a-sitegate-20261221-094801 · B05 · บัญชี `cyolo` · ประเภท `task` · รอ B01

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B05 (1 ใน 13 บล็อก): Mock AI Servers (mock-ai-0/1) และ NGINX โหมดจำลอง
รายละเอียดงาน: อ้างอิง /workspace/hw9a/docs/DESIGN.md (API contract) และ /workspace/hw9a/spec/README.md หัวข้อรูปแบบล็อก NGINX: mock คืน JSON รูปแบบเดียวกับ GPU server คือ raw {boxes:[{cls,conf,xyxy}], conf_threshold, imgsz} ที่นับแล้วได้ P/NH/NM/NV ตามชื่อไฟล์ (สร้างกรอบปลอมตามจำนวน ใช้ชื่อคลาส Person, NO-Hardhat, NO-Mask, NO-Safety Vest), นับครั้งของ fail2 ต่อ item ด้วย header X-Item-Id หรือ X-Attempt, ภาพส่งเป็น multipart field file พร้อมชื่อไฟล์เดิม
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/nginx/nginx.conf (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): nginx/nginx.conf ใช้ least_conn + proxy_next_upstream error timeout non_idempotent + max_fails/fail_timeout + client_max_body_size 32m + add_header X-Request-Id/X-Upstream + log_format hw ที่ลงท้าย hw-9a-3j9y6x เขียน /var/log/nginx/nginx_access.log (mount เป็น logs/nginx_access.log) และ mock-ai/server.js ตอบตามชื่อไฟล์ p<P>_nh<NH>_nm<NM>_nv<NV> (มีส่วนต่อท้ายได้) ค่าตั้งต้น p3_nh0_nm0_nv0, poison=500 เสมอ, fail2=500 สองครั้งแรก, MOCK_DELAY_MS, ตรวจ Bearer key
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/hw9a-sitegate/app/docker-compose.yml (ผลของ B01: โครงโปรเจกต์ Docker Compose, .env.example และ Next.js scaffold)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ nginx/nginx.conf
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

### hw9a-sitegate-20261221-094801 · B07 · บัญชี `yolo` · ประเภท `task` · รอ B03, B04

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B07 (1 ใน 13 บล็อก): Next.js API Routes ทั้งหมด
รายละเอียดงาน: อ้างอิง /workspace/hw9a/docs/DESIGN.md และ /workspace/hw9a/docs/REQUIREMENTS.md: ปฏิเสธทั้งชุดโดยไม่บันทึกรายการใด, ใช้ pg_advisory_xact_lock สำหรับ G6, RBAC ตาม G12 ทุก route (ไม่มีสิทธิ์ → 403), reset ล้างรายการทั้งหมดคงบัญชี ตั้ง next_seq=0 และเปิด dispatcher, report ใช้วันที่ส่งตาม Asia/Bangkok และสถานะหลังแก้
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/web/app/api/submit/route.ts (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): ครบ: /api/health (200 {status:ok}), /api/auth/login|logout|me, /api/submit (atomic G1-G3, G2 magic bytes JPG/PNG และ ≤ 5,242,880 ไบต์, G6 429 + Retry-After โดย urgent ไม่ถูกนับ), /api/results, /api/results/[id]/override (G8 ผู้ตรวจทานเท่านั้น), /api/report และ CSV (G11 คอลัมน์ date,unit,total,ok,warn,alert,invalid,error,ok_rate), /api/telemetry, /api/test/reset และ /api/test/dispatcher (ต้องมี X-Test-Key และ ENABLE_TEST_API=1)
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/hw9a-sitegate/app/web/db/schema.sql (ผลของ B03: PostgreSQL Schema, Migration และ Seed บัญชีทดสอบ)
- /workspace/plans/hw9a-sitegate/app/web/lib/rules.ts (ผลของ B04: กติกา R1-R4, G1-G12, BUG_MODE=1, RBAC และ Unit Tests)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ web/app/api/submit/route.ts
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

### hw9a-sitegate-20261221-094801 · B11 · บัญชี `cyolo1` · ประเภท `task` · รอ B09, B10

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B11 (1 ใน 13 บล็อก): สคริปต์วัดชุดลับ, Loadgen, Failover, Live Dashboard และ run_gpu.sh อัตโนมัติ
รายละเอียดงาน: อ้างอิง /workspace/hw9a/spec/README.md หัวข้อ การวัดคุณภาพบนชุดวัดผลลับ, การวัด Serving, Failover, ระบบหลักฐาน ขั้นที่ 2-5 และรูปแบบของไฟล์ผล: request_id และ x_upstream มาจาก header ที่ NGINX ส่งกลับเท่านั้น, ORDER = sorted(ids, key=sha256(f'{nonce}:{id}')), ผู้ใช้ u ครั้งที่ j ใช้ ORDER[(u+j)%len], ทุกบรรทัดมี tag, เวลา UTC ISO มิลลิวินาที, error ที่ตอบไม่สำเร็จ answer=null ห้ามตัดทิ้ง, run_gpu.sh มีลำดับ setup→train→eval→serve→load→failover และหยุดรอคำสั่งก่อน teardown, ห้ามรัน upstream นอก 127.0.0.1
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/ai/bench/loadgen.py (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): มี ai/bench/eval_hidden.py (ยิงผ่าน http://127.0.0.1:8080 ตาม ORDER จาก nonce พร้อมกัน 4 คำขอ → quality/baseline_predictions.jsonl, predictions.jsonl ตาม schema), ai/bench/loadgen.py (closed-loop ขั้น 1,2,4,8,16,32,48,64,96,128,192,256, warm-up 10s + วัด 60s, หยุดเมื่อไม่ผ่าน SLO p95≤500ms และ error<1% 2 ขั้นติด → loadgen_raw.jsonl + summary.json ด้วย nearest-rank), ai/bench/failover_test.py (90 วินาที หยุดกลุ่ม 82xx ที่วินาที 30 → failover_timeline.json), app/dashboard/ (เว็บ 1280x720 4 ช่อง + capture.py จับภาพทุก 20 วินาทีด้วย storage state จาก env VAST_STATE เบลออีเมล ยอดเงิน key แล้ว scp ขึ้นเครื่องเช่า) และ ai/run_gpu.sh ที่รันทุกช่วงอัตโนมัติพร้อมเขียน ~/hw/PHASE
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/hw9a-sitegate/app/ai/train/train.py (ผลของ B09: เตรียมข้อมูล เทรน YOLO11s (หยุดเอง ≤20 นาที) และวัด Validation)
- /workspace/plans/hw9a-sitegate/app/ai/serving/cluster.sh (ผลของ B10: GPU Serving: FastAPI Micro-batching, NGINX c1/c2/c3 และ cluster.sh)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ ai/bench/loadgen.py
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

### hw9a-sitegate-20261221-094801 · B06 · บัญชี `cyolo1` · ประเภท `review` · รอ B03, B04, B05

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B06 (1 ใน 13 บล็อก): Outbox Dispatcher (G4 4:1, G5 Retry 3x, Telemetry)
รายละเอียดงาน: อ้างอิง /workspace/hw9a/docs/DESIGN.md (Outbox/Dispatcher) และ /workspace/hw9a/ref/app/web: รองรับ pause/resume จาก dispatcher_state, เรียก AI_BASE_URL + Authorization: Bearer AI_API_KEY, แยก X-Upstream ที่มีหลายค่าคั่นด้วยจุลภาคเพื่ออัปเดต up/down ของแต่ละ upstream สำหรับ /telemetry (down เมื่อคำขอล่าสุดล้มหรือไม่มีคำตอบ 30 วินาทีขณะที่ตัวอื่นมี), รันเป็น background loop ใน web container โดยไม่เพิ่ม service ใหม่
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/web/dispatcher/index.ts (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): web/dispatcher/index.ts หยิบงานด้วย FOR UPDATE SKIP LOCKED ตาม G4 (ด่วนก่อน, ด่วนติดกันไม่เกิน 4 เมื่อมีปกติรอ), กำหนด data-seq เฉพาะครั้งแรก เพิ่มทีละ 1 ทั้งระบบ, ลองซ้ำตาม G5 ไม่เกิน 3 ครั้ง (HTTP≠200 หรือเกิน 60 วินาที) แล้ว ERROR, คำนวณสถานะด้วย rules.ts, บันทึก X-Request-Id/X-Upstream จาก header จริง และอัปเดต upstream_stats; ชุด 30 รายการได้สถานะสุดท้ายภายใน 60 วินาทีในโหมดจำลอง (ทำงานขนานหลาย worker)
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/hw9a-sitegate/app/web/db/schema.sql (ผลของ B03: PostgreSQL Schema, Migration และ Seed บัญชีทดสอบ)
- /workspace/plans/hw9a-sitegate/app/web/lib/rules.ts (ผลของ B04: กติกา R1-R4, G1-G12, BUG_MODE=1, RBAC และ Unit Tests)
- /workspace/plans/hw9a-sitegate/app/nginx/nginx.conf (ผลของ B05: Mock AI Servers (mock-ai-0/1) และ NGINX โหมดจำลอง)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ web/dispatcher/index.ts
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

### hw9a-sitegate-20261221-094801 · B08 · บัญชี `cyolo1` · ประเภท `task` · รอ B02, B07

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B08 (1 ใน 13 บล็อก): หน้าเว็บ UI ทุกเส้นทาง พร้อม data-testid และ build-stamp
รายละเอียดงาน: อ้างอิง /workspace/hw9a/docs/DESIGN.md ส่วนที่ 4: login-*, submit-files (multiple), submit-urgent, submit-send, submit-error, result-row (data-item ชื่อไฟล์, data-unit, data-urgent, data-status, data-original-status, data-seq, data-attempts, data-upstream, data-request-id), override-open/status/reason/submit/error, report-date/row (data-unit, data-ok-rate, data-alert red|none, data-total, data-n-*), report-export-csv, telemetry-pending, upstream-row (data-upstream, data-state up|down, data-count); ผู้ไม่มีสิทธิ์ถูกพากลับ /login หรือ 403; ใช้ /logo.png; รีเฟรชผลอัตโนมัติ
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/web/app/results/page.tsx (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): ครบ /login, /submit, /results (หน้าเดียว ≥300 แถว รายการใหม่อยู่บน + กล่องแก้ผล), /report (ค่าเริ่มต้นวันนี้ Asia/Bangkok + ปุ่ม CSV), /telemetry และ build-stamp ทุกหน้า (STUDENT_TAG, AI_MODE, commit สั้น, เวลา UTC, instance id เมื่อ AI_MODE=gpu) โดย data-testid และ data-* ตรงตารางในส่วนที่ 4 ของข้อกำหนดของเว็บทุกตัว
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/hw9a-sitegate/app/web/public/logo.png (ผลของ B02: โลโก้ SiteGate (PNG))
- /workspace/plans/hw9a-sitegate/app/web/app/api/submit/route.ts (ผลของ B07: Next.js API Routes ทั้งหมด)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ web/app/results/page.tsx
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

### hw9a-sitegate-20261221-094801 · B12 · บัญชี `cyolo` · ประเภท `task` · รอ B07

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B12 (1 ใน 13 บล็อก): ชุดทดสอบ Playwright ≥30 Test Case พร้อม GIF
รายละเอียดงาน: อ้างอิง /workspace/hw9a/spec/07_sitegate.md หัวข้อ 9 และ /workspace/hw9a/docs/TEST-DATA.md และ /workspace/hw9a/ref/example_web/e2e: ใช้ /api/test/reset และ /api/test/dispatcher กับ X-Test-Key: hw-test-key, รองรับ BASE_URL=http://127.0.0.1:3430, ใช้ ffmpeg แปลง webm เป็น gif
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/test/e2e/tc.spec.js (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): test/e2e/ มี Playwright spec ครอบคลุม ≥30 Test Case (รวม TC-R1-1..3, TC-R2-1..4, TC-R3-1..3, TC-R4-1..6, TC-PRI-1, TC-MOCK-1 และ G1-G12) ใช้ data-testid ตามข้อกำหนด, สร้างไฟล์ภาพทดสอบด้วยชื่อตามรูปแบบจำลอง, บันทึกวิดีโอแล้วแปลงเป็น evidence/gif/TC-*.gif (10 fps กว้าง 960 ≤3MB ≤20s) และสคริปต์ run-tests.sh
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/hw9a-sitegate/app/web/app/api/submit/route.ts (ผลของ B07: Next.js API Routes ทั้งหมด)
ห้ามแก้หรือลบไฟล์ของบล็อกอื่น เขียนเฉพาะ test/e2e/tc.spec.js
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

### hw9a-sitegate-20261221-094801 · B13 · บัญชี `cyolo` · ประเภท `task` · รอ B06, B08, B11, B12

```text
เป้าหมายรวมของโปรเจกต์: สร้างระบบ SiteGate (แทร็ก A ข้อ 7 · ป้ายเครื่อง hw-9a-3j9y6x · nonce 3j9y6xnf60ie · SEED 1136990768) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX/mock-ai พอร์ต 3430 ตาม /workspace/hw9a/docs/DESIGN.md, ชุด AI เทรน YOLO11s (หยุดเองไม่เกิน 20 นาที ≥10 epoch, baseline.pt จบ epoch 3), GPU Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, Benchmark (eval/loadgen/failover), Live Training Dashboard, สคริปต์รันอัตโนมัติบนเครื่องเช่า และชุดทดสอบ Playwright ≥30 Test Case
คุณรับผิดชอบบล็อก B13 (1 ใน 13 บล็อก): รวมระบบ รัน Docker Compose โหมดจำลอง และ Smoke Test
รายละเอียดงาน: ตรวจไฟล์ทั้งหมดใน app/ ให้ครบ, แก้จุดที่เชื่อมกันไม่ได้, ห้ามใส่ secret จริง, ห้ามลบไฟล์ของบล็อกอื่น
ไฟล์ผลที่ต้องเขียน: /workspace/plans/hw9a-sitegate/app/TEST.md (โฟลเดอร์ทำงานร่วมของทีม = /workspace/plans/hw9a-sitegate/app)
เกณฑ์เสร็จ (ต้องตรวจได้): docker compose up -d --build โหมดจำลองผ่านจริง, GET http://127.0.0.1:3430/api/health ตอบ 200 {"status":"ok"}, unit tests ผ่าน, smoke test ครบ R1-R4 ค่าขอบ, G1-G12, 2 upstream ใน logs/nginx_access.log และ stop mock-ai-1 แล้วยังได้ผล และบันทึกผลใน TEST.md
ไฟล์ของบล็อกก่อนหน้าที่ต้องอ่านก่อนเริ่ม (อ่านเองจากไฟล์ ไม่ต้องให้ใครส่งเนื้อหามา):
- /workspace/plans/hw9a-sitegate/app/web/dispatcher/index.ts (ผลของ B06: Outbox Dispatcher (G4 4:1, G5 Retry 3x, Telemetry))
- /workspace/plans/hw9a-sitegate/app/web/app/results/page.tsx (ผลของ B08: หน้าเว็บ UI ทุกเส้นทาง พร้อม data-testid และ build-stamp)
- /workspace/plans/hw9a-sitegate/app/ai/bench/loadgen.py (ผลของ B11: สคริปต์วัดชุดลับ, Loadgen, Failover, Live Dashboard และ run_gpu.sh อัตโนมัติ)
- /workspace/plans/hw9a-sitegate/app/test/e2e/tc.spec.js (ผลของ B12: ชุดทดสอบ Playwright ≥30 Test Case พร้อม GIF)
บล็อกนี้เป็นบล็อกรวมระบบ/ทดสอบสุดท้าย (รันคนเดียว) แก้ไฟล์ของบล็อกอื่นได้เท่าที่จำเป็นเพื่อรวมและทดสอบ
ห้ามทำงานนอกโฟลเดอร์ app/ ของแผนนี้
เมื่อเสร็จ ตอบสั้น ๆ 1–2 บรรทัดว่าเขียนไฟล์อะไร (path) และผ่านเกณฑ์เสร็จหรือไม่
```

## run `smoke-a-1`

**เป้าหมาย (goal):** CPU smoke test ของ pipeline GPU SiteGate ก่อนเช่าเครื่องจริง

### smoke-a-1 · S1 · บัญชี `cyolo` · ประเภท `None` · รอ —

```text
Goal: make ai/run_gpu.sh of this SiteGate project work FIRST TIME on a paid rented 2-GPU machine, by doing a full CPU smoke rehearsal here (no GPU in this container). Read ai/run_gpu.sh, ai/train/*.py, ai/eval/eval_hidden.py, ai/serving/server.py + cluster.sh, ai/bench/loadgen.py + failover_test.py, and README /workspace/hw9a/spec/README.md sections ระบบหลักฐาน ขั้นที่ 3 (phases + files), schema of predictions.jsonl / loadgen_raw.jsonl, การวัด Serving. Run the whole pipeline end to end with a scratch HW_DIR=/tmp/smoke_hw and tiny settings (e.g. env SMOKE=1 support you add: few train images, 2 epochs ok for smoke only, imgsz 320, CPU device, short load durations, 1 server per GPU group simulated on CPU, hidden_eval = 10 images copied from /workspace/hw9a/ref or any local images; ROBOFLOW_API_KEY is NOT available here, so for smoke let prepare_data accept a local tiny dataset dir via env SMOKE_DATA_DIR and build one from the reference lab dataset if present under /workspace/hw9a/ref, else synthesize a few YOLO-format images). Fix every bug you find in the real code paths WITHOUT weakening real-run defaults (real run: TRAIN_MAX_MIN 20, MIN_EPOCHS 10, GPU, both GPUs, README durations). Specifically ensure: phase file written before each phase; results written live under ~/hw/results; NGINX access_log/error_log written to results/serving with log_format hw ending tag hw-9a-3j9y6x; request_id/x_upstream from NGINX headers saved; every predictions file has one line per manifest id; GPU checks are skipped only when SMOKE=1. Add a --check mode to run_gpu.sh that only validates prerequisites (nvidia-smi 2 GPUs, recorder running, hidden_eval present with manifest.csv, ROBOFLOW_API_KEY set, disk >= 40GB) and exits. Do not touch web/ or test/. Report: what ran, bugs fixed, remaining risks for the real run, exact command sequence for the real run.
```

## run `gap-hw9a-1`

**เป้าหมาย (goal):** เติมส่วน GPU ที่ขาดของ SiteGate

### gap-hw9a-1 · G1 · บัญชี `cyolo` · ประเภท `None` · รอ —

```text
You are filling GAPS in an exam project before a single, budget-capped GPU rental (2 GPUs, one continuous session, ~$0.33/h, must finish fast). Read the exam spec in /workspace/hw9a/spec/README.md (sections: ระยะ M, ระยะ C, ระบบหลักฐาน steps 1-7 incl. phases table around 'ขั้นที่ 3'/'phase', รูปแบบของไฟล์ผล / schema of predictions.jsonl and loadgen_raw.jsonl, การวัด Serving, Live Training Dashboard 'ขั้นที่ 4') and the problem file /workspace/hw9a/spec/07_sitegate.md, and our design /workspace/hw9a/docs/DESIGN.md. Existing code in /workspace/plans/hw9a-sitegate/app/ai (read it first and keep its contracts: file paths, ports, env names, results dirs). Machine tag hw-9a-3j9y6x, nonce 3j9y6xnf60ie, SEED 1136990768, ORDER = sorted(ids, key=sha256(f'{nonce}:{id}')). Never put real secrets in files; tokens come from env vars. Do not modify recorder.py (it is supplied separately, sha 954d3c36115e00a9f0d90f5f1024283e3d6addc6126e3ac0ead50517545d4f3a). Keep code runnable on Ubuntu + CUDA image (pytorch/pytorch or vllm/vllm-openai). Syntax-check what you write (python -m py_compile, bash -n). Reply with a short list of files written and how to run them.

TASK: Write ai/serving/server.py: the FastAPI app that ai/serving/cluster.sh launches with `uvicorn server:app --port P` (read cluster.sh for env vars: model path, mode c1/c2/c3/baseline, GPU index by port 81xx=GPU0, 82xx=GPU1). Implement YOLO11s inference with micro-batching (collect requests up to max batch / max wait ms, run one batched predict), endpoint contract exactly as DESIGN.md (POST /predict, GET /health) and as the web dispatcher and ai/bench/loadgen.py call it, returning raw boxes + computed answer (use ai/train/common.py helpers answer_from_raw/raw_boxes). Also write ai/eval/eval_hidden.py: runs baseline.pt then best.pt over hidden_eval/ through NGINX (port 8080, Bearer key from the generated api_key.env) in ORDER, writing results/quality/baseline_predictions.jsonl and predictions.jsonl per README schema, keeping request_id/x_upstream from NGINX response headers, plus results/train/val_predictions.jsonl for the validation set (M3).
```

### gap-hw9a-1 · G2 · บัญชี `cyolo` · ประเภท `None` · รอ G1

```text
You are filling GAPS in an exam project before a single, budget-capped GPU rental (2 GPUs, one continuous session, ~$0.33/h, must finish fast). Read the exam spec in /workspace/hw9a/spec/README.md (sections: ระยะ M, ระยะ C, ระบบหลักฐาน steps 1-7 incl. phases table around 'ขั้นที่ 3'/'phase', รูปแบบของไฟล์ผล / schema of predictions.jsonl and loadgen_raw.jsonl, การวัด Serving, Live Training Dashboard 'ขั้นที่ 4') and the problem file /workspace/hw9a/spec/07_sitegate.md, and our design /workspace/hw9a/docs/DESIGN.md. Existing code in /workspace/plans/hw9a-sitegate/app/ai (read it first and keep its contracts: file paths, ports, env names, results dirs). Machine tag hw-9a-3j9y6x, nonce 3j9y6xnf60ie, SEED 1136990768, ORDER = sorted(ids, key=sha256(f'{nonce}:{id}')). Never put real secrets in files; tokens come from env vars. Do not modify recorder.py (it is supplied separately, sha 954d3c36115e00a9f0d90f5f1024283e3d6addc6126e3ac0ead50517545d4f3a). Keep code runnable on Ubuntu + CUDA image (pytorch/pytorch or vllm/vllm-openai). Syntax-check what you write (python -m py_compile, bash -n). Reply with a short list of files written and how to run them.

TASK: Write ai/run_gpu.sh: the single orchestrator run on the rented machine, phase by phase exactly per README phases table (setup -> train -> eval -> serving/bench c1,c2,c3 + failover -> teardown), writing the phase markers the recorder/heartbeat expects (read README ระบบหลักฐาน for how phases are signalled to recorder.py), installing deps, preparing data (ai/train/prepare_data.py, Roboflow key from env ROBOFLOW_API_KEY), training (ai/train/train.py), eval (G1's eval_hidden.py), serving via ai/serving/cluster.sh, loadgen via ai/bench/loadgen.py, failover test, then making timelapse MP4s with ffmpeg from ~/evidence/evidence/live/timelapse/frames. Idempotent per phase (skip if outputs exist), stops on error, prints a cost-saving summary. Also write app/dashboard/ (in the app root: /workspace/plans/hw9a-sitegate/app/dashboard): a tiny local web page + python server (stdlib or FastAPI) for the 1280x720 4-panel Live Training Dashboard (Vast instances page screenshot/iframe panel, nvidia-smi panel, train loss chart from train-log.csv, eval progress panel) fed over an SSH tunnel from the rented machine, and dashboard/capture.py (Playwright python) that screenshots it every 20 s to JPEG <=150KB named train_0001.jpg/eval_0001.jpg and scp's each frame to the rented machine ~/evidence/evidence/live/timelapse/frames/ immediately. Host side runs on Windows Git Bash/python; take ssh host/port as args.
```

## run `qa-docs-1`

**เป้าหมาย (goal):** เขียนเอกสาร QA ระยะ D (Test Charter + Test Plan) ทั้ง 2 แทร็ก

### qa-docs-1 · QA · บัญชี `cyolo` · ประเภท `None` · รอ —

```text
Write Thai QA docs for SiteGate (Track A, problem 7). Sources: /workspace/hw9a/spec/README.md (phase D rows D1-D5 ~lines 440-460, rubric ~985-1000, web requirements section), /workspace/hw9a/spec/07_sitegate.md (minimum required test cases - include ALL), /workspace/hw9a/docs/USER-STORIES.md, REQUIREMENTS.md, DESIGN.md, TEST-DATA.md, and existing Playwright suite test/e2e/tc.spec.js (41 tests). DO NOT read /workspace/hw9a/docs/BUGS-SECRET.md. Write: test/CHARTERS.md (>=4 exploratory charters Explore/With/To discover, timebox, risks; for each: 'ผลที่คาด' filled, 'ผลที่พบ' = 'รอสำรวจ') and test/TEST-PLAN.md (header 'ผู้เขียน: Codex (OpenAI) — บัญชี cyolo1'; >=30 TC with ids matching the TC-xx ids already used in tc.spec.js where possible; every problem-file minimum TC marked; traceability matrix every FR and BR -> TC; boundary values; each TC: id, title, FR/BR/US, preconditions, data, steps, expected (data-testid/status), automation (spec test name); numeric Exit Criteria: 100% Must TC pass, 0 open Critical/High, >=95% overall; scope, env (mock mode port 3430), risks). Copy thresholds exactly from spec. Report TC count and any FR/BR without TC.
```

## run `review-plan-1`

**เป้าหมาย (goal):** D3 ตรวจไขว้ Test Plan (ผู้ตรวจ Claude ต่างค่ายจากผู้เขียน Codex) ทั้ง 2 แทร็ก

### review-plan-1 · RA · บัญชี `yolo` · ประเภท `None` · รอ —

```text
You are the D3 cross-vendor reviewer (Claude, Anthropic, account yolo1) of a Test Plan written by Codex (OpenAI, account cyolo1). Target: test/TEST-PLAN.md and test/CHARTERS.md for SiteGate (Track A, problem 7). Ground truth: /workspace/hw9a/spec/README.md (phase D rows ~440-460 and rubric ~985-1000), /workspace/hw9a/spec/07_sitegate.md (thresholds, business rules, minimum required TCs), /workspace/hw9a/docs/REQUIREMENTS.md, USER-STORIES.md, TEST-DATA.md, and test/e2e/tc.spec.js. DO NOT read /workspace/hw9a/docs/BUGS-SECRET.md. Check: every minimum TC from the problem file present and marked; every FR and BR traced; threshold/boundary values copied exactly from the problem file (off-by-one at each boundary); expected results concrete (data-testid/status/HTTP code); numeric exit criteria; >=30 TC; automation mapping matches real test names in tc.spec.js; charters >=4 with Explore/With/To discover. Then write test/PLAN-REVIEW.md in Thai with header lines: 'ผู้ตรวจ: Claude (Anthropic) — CLI claude — บัญชี yolo1 — run_id review-plan-1 node RA' and 'ผู้เขียนแผน: Codex (OpenAI) — CLI codex — บัญชี cyolo1 — run_id qa-docs-1 node QA'; a findings table: id (PR-xx), severity (สูง/กลาง/ต่ำ), location (section/TC id), finding, evidence (spec line quote), fix. FIX every high-severity finding directly in test/TEST-PLAN.md (and medium ones if cheap), and in PLAN-REVIEW.md add column 'ผลการแก้' saying exactly what changed (e.g. 'แก้แล้ว: TC-G3-2 เปลี่ยนค่าขอบ 70→69'). Do not modify app code or tests. Add a short summary: counts per severity, all high fixed yes/no. Report the counts.
```

## run `d4-a-1`

**เป้าหมาย (goal):** D1 exploration + D4 full automation SiteGate (Track A, problem 7)

### d4-a-1 · EXPA · บัญชี `cyolo` · ประเภท `task` · รอ —

```text
Project SiteGate (Track A, problem 7). App root /workspace/plans/hw9a-sitegate/app; the web runs in MOCK mode at http://127.0.0.1:3430 (docker compose stack already up; test reset endpoint POST /api/test/reset with header X-Test-Key: hw-test-key; users staff1/staff2/reviewer1/admin1 password Hw-test-pass — check docs/TEST-DATA.md). Spec: /workspace/hw9a/spec/README.md and /workspace/hw9a/spec/07_sitegate.md. Docs: /workspace/hw9a/docs/ (USER-STORIES, REQUIREMENTS, DESIGN, TEST-DATA). ABSOLUTELY DO NOT open or read /workspace/hw9a/docs/BUGS-SECRET.md or any file named BUGS-SECRET. DO NOT modify any web/app source code (web/, nginx/, mock-ai/, docker-compose.yml) and do not restart containers; if the web looks wrong, record it as a finding. Never print or write secrets. Write in Thai for docs. TASK D1 exploration: read test/CHARTERS.md (>=4 charters). Explore the live web for EVERY charter using the `playwright-cli` command (installed globally; run `playwright-cli --help`; use a named session e.g. -s=exp, `open http://127.0.0.1:3430/login`, fill/click/snapshot/screenshot, close at end). Save each charter's playwright-cli command transcript and 1-3 screenshots under test/evidence/exploration/CH-<n>/ (commands.txt + png). Then write test/EXPLORATION.md: header 'ผู้สำรวจ: Codex (OpenAI) — CLI codex + playwright-cli — บัญชี cyolo1'; for each charter in order: charter id/title, timebox used, 'ผลที่คาด' (copied from CHARTERS.md, written BEFORE) then 'ผลที่พบ' (what you actually observed, with evidence file paths), deviations/questions, follow-up TC ids. Also update CHARTERS.md 'ผลที่พบ' field from 'รอสำรวจ' to a one-line pointer to EXPLORATION.md section. Every charter MUST have findings. Report a summary.
```

### d4-a-1 · AUTOA · บัญชี `cyolo` · ประเภท `task` · รอ EXPA

```text
Project SiteGate (Track A, problem 7). App root /workspace/plans/hw9a-sitegate/app; the web runs in MOCK mode at http://127.0.0.1:3430 (docker compose stack already up; test reset endpoint POST /api/test/reset with header X-Test-Key: hw-test-key; users staff1/staff2/reviewer1/admin1 password Hw-test-pass — check docs/TEST-DATA.md). Spec: /workspace/hw9a/spec/README.md and /workspace/hw9a/spec/07_sitegate.md. Docs: /workspace/hw9a/docs/ (USER-STORIES, REQUIREMENTS, DESIGN, TEST-DATA). ABSOLUTELY DO NOT open or read /workspace/hw9a/docs/BUGS-SECRET.md or any file named BUGS-SECRET. DO NOT modify any web/app source code (web/, nginx/, mock-ai/, docker-compose.yml) and do not restart containers; if the web looks wrong, record it as a finding. Never print or write secrets. Write in Thai for docs. TASK D4 automation: test/TEST-PLAN.md (already cross-reviewed; see test/PLAN-REVIEW.md 'ช่องว่าง automation' and open items) lists every TC. Goal: EVERY TC id in TEST-PLAN.md gets exactly ONE Playwright test in test/e2e/tc.spec.js whose title STARTS with that TC id followed by a space (split multi-id tests like 'TC-X-1 to TC-X-3' into one test per id; keep existing passing tests' logic). Each test must record video and afterEach must convert it to test/e2e/evidence/gif/<TC-id>.gif (960px wide, 10fps, <=20s, <=3MB; ffmpeg available) — keep/adapt the existing afterEach. Assertions must follow the TC 'Expected' exactly (data-testid, data-* attributes, HTTP codes). Fix weak assertions listed in PLAN-REVIEW (e.g. role checks must assert the forbidden page is NOT shown). Respect business rules in tests themselves (e.g. batch size limits; staff has no report permission -> use the right role). For TCs that are not UI (artifact/model/SLO/unit-level/failover), still write a Playwright test that genuinely performs the check (e.g. request API, run a script via child_process, read result files under ~/hw or repo if present) and render the evidence it checked into the page with page.setContent so the GIF shows it; if the needed artifact does not exist in mock mode, the test should fail honestly (do not fake). Do not use test.skip. Then run the full suite serially: `cd /workspace/plans/hw9a-sitegate/app && BASE_URL=http://127.0.0.1:3430 NODE_PATH=<the node_modules that has @playwright/test> <playwright bin> test test/e2e/tc.spec.js --workers=1 --reporter=list,json` saving JSON to test/evidence/run-normal.json and the list output to test/evidence/run-normal.txt. Iterate to fix SCRIPT errors only. For each remaining failure decide category เว็บผิด / แผนผิด / สคริปต์ผิด with evidence; if แผนผิด, fix TEST-PLAN.md and note it. Write test/evidence/TRIAGE-DRAFT.md listing every failing TC with category, error message and reasoning. Report: total TCs in plan, tests in spec, passed/failed, GIF count, any TC id without GIF.
```

## ส่วนที่ 2 · ขั้นที่ผู้คุมทีมทำเอง (Claude Code แบบโต้ตอบ · บัญชี Claude ของผู้สอบ)

ผู้สอบสั่งงานผู้คุมทีมเป็นภาษาไทยในหน้าต่าง Claude Code (VS Code) · พรอมต์ของผู้สอบที่ใช้จริงในแต่ละช่วง (คัดลอกตรงตัว) และงานที่ผู้คุมทีมทำต่อจากพรอมต์นั้น:

| ช่วง | พรอมต์ของผู้สอบ (ตรงตัว) | สิ่งที่ผู้คุมทีมทำ |
|---|---|---|
| อ่านโจทย์ | "Mr.Act ช่วยอ่าน Readme ของ 05_Final_Homework ว่ารอบนี้เขาให้สอบอะไร ... ก่อนเริ่มทำข้อสอบ ผมจะบอกให้เริ่ม ค่อยเริ่ม" | สรุปโจทย์ แทร็ก ป้ายเครื่อง nonce SEED และขั้นตอนส่ง |
| เตรียม (ไม่เสียเงิน) | "เอาส่วนที่ Mr.Act ช่วยทำได้ทันทีก่อน เสร็จแล้วสรุปอีกทีว่าขาดอะไร" | สร้าง repo · `submission.json` · ระยะ A (`docs/`) · แผน `blocks.json` / `PLAN.md` · สั่ง `team.py` รันบล็อก B01–B13 (ส่วนที่ 1) |
| งบ | "อาจารย์เตรียมเงินให้ใช้ไม่เกิน 3$ ต่อคน เพราะฉะนั้นต้องใช้อย่างประหยัดและคุ้มค่า ห้ามเกินวงเงินที่เขาให้เด็ดขาดนะ" | ตั้งตัวคุมงบ `vast_guard.py` (เพดานเงิน · เพดานนาที · ลบเครื่องเอง) ทุกครั้งที่เช่าเครื่อง · ขออนุมัติก่อนเช่าทุกครั้ง |
| รันจริง | "ทำต่อ" · "ไม่ถามนะ ทำต่อได้เลย ทำให้ถูกต้องครบถ้วนและสมบูรณ์แบบ แต่ยังคงต้องไม่ใช้เงินเกินงบนะ ..." | เช่า 2 GPU · รัน `ai/run_gpu.sh` (train → eval → serve/C1 → load → failover → teardown) · ทำ C1 ผ่านเว็บ · ดึงผลเทียบ sha256 · หยุด recorder (`final_push=ok`) · ลบเครื่อง · อัดวิดีโอ backcheck · ส่งออก billing |
| QA | (ต่อจาก "ทำต่อ") | สั่ง `team.py` รัน `qa-docs-1` (Codex เขียน CHARTERS/TEST-PLAN) · `review-plan-1` (Claude ตรวจแผน — คนละค่าย) · `d4-*-1` (Codex เขียน/รัน Playwright) · เมื่อโควตา Codex หมด (ถึง 20 ม.ค. 2027) ผู้คุมทีม (Claude) คัดแยกข้อที่ไม่ผ่าน แก้สคริปต์ รันชุดเต็มรอบสุดท้าย รัน Bug Hunt (`BUG_MODE=1`) และเขียน `TEST-REPORT.md` · `BUG-HUNT.md` |
| ส่งงาน | "Mr.Act ทำไปก่อนนะ เดี๋ยวผมมา ..." · "ทำต่อ" | เขียน `SERVING.md` · `COMPARE.md` · `DELIVERY.md` · `REPORT.md` · รวมไฟล์ · สแกนความลับ · push · tag/Release `hw-final` |

ทุกขั้นของผู้คุมทีมทำบนเครื่องของผู้สอบ (Windows + container `multi-account`) · ไม่มีการแก้ตัวเลขในไฟล์ผลดิบ · ปัญหาที่พบระหว่างทางเปิดเผยไว้ใน `DELIVERY.md`

