# Design · SiteGate (แทร็ก A ข้อ 7)

**ระบบ:** SiteGate — ตรวจอุปกรณ์ความปลอดภัย 3 อย่างหน้าประตูไซต์ (`Person` · `NO-Hardhat` · `NO-Mask` · `NO-Safety Vest`)
**แทร็ก:** A · YOLO11s Fine-tune · FastAPI Micro-batching · NGINX `least_conn` + Passive Failover
**เลขผู้สอบ:** 9 · **ป้ายเครื่อง (`STUDENT_TAG`):** `hw-9a-3j9y6x`
**อ้างอิง:** [REQUIREMENTS.md](REQUIREMENTS.md) · [USER-STORIES.md](USER-STORIES.md) · [TEST-DATA.md](TEST-DATA.md)

**Stack:** Next.js (เว็บ + API + Dispatcher ใน process เดียวกัน) · PostgreSQL · NGINX · `docker compose` (service: `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1`) · เว็บพอร์ต **3430**

---

## 1. Architecture (Mermaid 1/4)

ระบบมี 2 ฝั่งที่คุยกันด้วย HTTP โดยตรง **ไม่มีโบรกเกอร์ข้อความ** · เครื่องที่เช่าเรียกกลับมาหาเครื่องเราไม่ได้ Dispatcher จึงเป็นฝ่ายเรียก NGINX เสมอ · **กติกา R1–R4 และ G7 คิดที่เว็บ** ฝั่ง GPU คืนเฉพาะผลของโมเดล (`raw`)

```mermaid
flowchart LR
    U["Browser / Playwright"] -->|"HTTP 3430"| WEB["web: Next.js port 3430 - UI, API, rules.ts"]

    subgraph LOCAL["เครื่องเรา - docker compose"]
        WEB <-->|"SQL"| DB[("db: PostgreSQL - items, overrides, Outbox")]
        DISP["Dispatcher ใน web - G4 4:1, G5 retry"] <-->|"FOR UPDATE SKIP LOCKED"| DB
        WEB --- DISP
        DISP -->|"read image"| VOL["volume: uploads"]
        WEB -->|"save image"| VOL
        MNGX["nginx: port 8080 least_conn + failover"]
        M0["mock-ai-0 port 8101"]
        M1["mock-ai-1 port 8201"]
        MNGX --> M0
        MNGX --> M1
        MNGX -->|"log_format hw"| MLOG["hw/app/logs/nginx_access.log"]
    end

    subgraph GPU["เครื่องที่เช่า 1 โหนด x 2 GPU - hw-9a-3j9y6x"]
        NGX["NGINX port 8080 least_conn + failover + API key"]
        G0["GPU 0: FastAPI micro-batch 8101-8104"]
        G1["GPU 1: FastAPI micro-batch 8201-8204"]
        NGX -->|"CUDA_VISIBLE_DEVICES=0"| G0
        NGX -->|"CUDA_VISIBLE_DEVICES=1"| G1
        NGX -->|"log_format hw"| GLOG["results/serving/nginx_access.log"]
    end

    DISP -->|"AI_MODE=mock - POST /predict + Bearer"| MNGX
    DISP -->|"AI_MODE=gpu - POST /predict + Bearer"| NGX
```

- สลับโหมดด้วย `.env`: `AI_MODE=mock` → `AI_BASE_URL=http://nginx:8080` · `AI_MODE=gpu` → `AI_BASE_URL=http://<ที่อยู่เครื่องเช่า>:<พอร์ตที่ map กับ 8080>` (เปลี่ยนทุกครั้งที่เช่า)
- โค้ดกติกาเป็นชุดเดียวกันทั้ง 2 โหมด (`web/lib/rules.ts`)

---

## 2. ER Diagram (Mermaid 2/4)

```mermaid
erDiagram
    UNITS ||--o{ USERS : has
    UNITS ||--o{ BATCHES : owns
    UNITS ||--o{ ITEMS : owns
    USERS ||--o{ SESSIONS : holds
    USERS ||--o{ BATCHES : submits
    USERS ||--o{ OVERRIDES : performs
    BATCHES ||--|{ ITEMS : contains
    ITEMS ||--o{ DETECTIONS : has
    ITEMS ||--o{ OVERRIDES : audited_by
    ITEMS ||--o{ ATTEMPTS : logs

    UNITS {
        text code PK
        text name
    }
    USERS {
        int id PK
        text username UK
        text password_hash
        text role
        text unit_code FK
    }
    SESSIONS {
        text token_hash PK
        int user_id FK
        timestamptz expires_at
    }
    BATCHES {
        uuid id PK
        text unit_code FK
        int submitted_by FK
        boolean urgent
        int item_count
        timestamptz created_at
    }
    ITEMS {
        uuid id PK
        uuid batch_id FK
        text unit_code FK
        bigint enqueue_order UK
        text filename
        text mime_type
        bigint size_bytes
        text storage_path
        boolean urgent
        text status
        text original_status
        int seq
        int attempts
        int cnt_p
        int cnt_nh
        int cnt_nm
        int cnt_nv
        numeric conf_threshold
        int imgsz
        text x_upstream
        text x_request_id
        text last_error
        date submit_date
        timestamptz created_at
        timestamptz picked_at
        timestamptz finished_at
    }
    DETECTIONS {
        bigint id PK
        uuid item_id FK
        text cls
        numeric conf
        int x1
        int y1
        int x2
        int y2
    }
    ATTEMPTS {
        bigint id PK
        uuid item_id FK
        int attempt_no
        int http_status
        text x_upstream
        text x_request_id
        int latency_ms
        text error
        timestamptz sent_at
    }
    OVERRIDES {
        bigint id PK
        uuid item_id FK
        int edited_by FK
        text status_before
        text status_after
        text reason
        timestamptz edited_at
    }
    DISPATCHER_STATE {
        int id PK
        boolean paused
        int consecutive_urgent
        int next_seq
    }
    UPSTREAM_STATS {
        text upstream PK
        int response_count
        timestamptz last_response_at
        timestamptz last_ok_at
        timestamptz last_fail_at
    }
```

**ข้อบังคับและดัชนี**
- `items.status` ∈ {`QUEUED`, `PROCESSING`, `OK`, `WARN`, `ALERT`, `INVALID`, `ERROR`} · `attempts` 0–3 (CHECK) · `seq` UNIQUE เมื่อไม่ว่าง
- `items.original_status` เขียนครั้งเดียวเมื่อได้สถานะสุดท้ายครั้งแรก ไม่ถูกแก้เมื่อมีการแก้ผล (G8) · `overrides` เพิ่มอย่างเดียว
- `items.submit_date` = `(now() AT TIME ZONE 'Asia/Bangkok')::date` (G9)
- ดัชนี: `(status, urgent, created_at, enqueue_order) WHERE status='QUEUED'` (Dispatcher) · `(unit_code, submit_date, status)` (รายงาน) · `(created_at DESC)` (หน้า `/results`)
- `DISPATCHER_STATE` มี 1 แถว (`id = 1`) · `next_seq` = ค่าล่าสุดที่ใช้ (reset → 0)

---

## 3. Sequence Diagram (Mermaid 3/4)

```mermaid
sequenceDiagram
    actor S as หัวหน้ากะ staff1 or staff2
    participant W as web Next.js 3430
    participant DB as PostgreSQL Outbox
    participant D as Dispatcher
    participant N as NGINX 8080 least_conn
    participant G as Upstream GPU0 or GPU1 or mock
    actor R as reviewer1

    S->>W: 1 POST /api/submit files and urgent flag
    W->>W: 2 check G1 size 1-30, G2 JPG or PNG max 5242880 bytes, G3 urgent max 5
    W->>DB: 3 advisory lock then count P for G6 if batch is normal
    alt G1 or G2 or G3 fails
        W-->>S: 400 and submit-error, no rows saved
    else G6 fails, P plus n above 200
        W-->>S: 429 with Retry-After, no rows saved
    else batch accepted
        W->>DB: 4 INSERT batch and items with status QUEUED
        W-->>S: 201 accepted
    end

    loop while Dispatcher not paused
        D->>DB: 5 claim next item by G4 with FOR UPDATE SKIP LOCKED
        Note over D,DB: first claim sets seq, status PROCESSING, attempts 1
        loop until success or attempts equals 3
            D->>N: 6 POST /predict with Bearer AI_API_KEY and X-Attempt
            N->>G: 7 least_conn, next upstream on error or timeout
            alt HTTP 200 within 60 s
                G-->>N: raw boxes, conf_threshold, imgsz
                N-->>D: 200 plus X-Upstream and X-Request-Id
                D->>D: 8 count P NH NM NV where conf at least conf_threshold
                D->>D: 9 evaluate R1 to R4 and G7 in rules.ts
                D->>DB: 10 save status, original_status, counts, boxes
            else non 200 or timeout
                N-->>D: 5xx or timeout
                D->>DB: 11 log attempt, increment attempts or set ERROR at 3
            end
        end
    end

    S->>W: 12 GET /results own unit only
    R->>W: 13 POST override with reason of 10 chars or more
    W->>DB: 14 INSERT overrides and UPDATE status, keep original_status
    R->>W: 15 GET /report and CSV export
```

---

## 4. State Diagram ของรายการ (Mermaid 4/4)

```mermaid
stateDiagram-v2
    [*] --> QUEUED : batch passes G1 G2 G3 G6
    QUEUED --> PROCESSING : claimed by Dispatcher under G4, seq set, attempts 1
    PROCESSING --> PROCESSING : send failed and attempts below 3, retry with attempts plus 1
    PROCESSING --> ERROR : third send failed, G5
    PROCESSING --> INVALID : HTTP 200 and P is 0 or P at least 16
    PROCESSING --> ALERT : HTTP 200, valid P and NH at least 1 or NM at least 2 or NV over half of P
    PROCESSING --> WARN : HTTP 200, no ALERT and NM is 1 or NV at most half of P
    PROCESSING --> OK : HTTP 200 and no rule matched
    OK --> WARN : reviewer override G8
    OK --> ALERT : reviewer override G8
    OK --> INVALID : reviewer override G8
    WARN --> OK : reviewer override G8
    WARN --> ALERT : reviewer override G8
    WARN --> INVALID : reviewer override G8
    ALERT --> OK : reviewer override G8
    ALERT --> WARN : reviewer override G8
    ALERT --> INVALID : reviewer override G8
    INVALID --> OK : reviewer override G8
    INVALID --> WARN : reviewer override G8
    INVALID --> ALERT : reviewer override G8
    ERROR --> [*] : final, staff may resubmit as new item
```

- การแก้ผลเปลี่ยนเฉพาะ `status` · `original_status` คงเดิม
- `ERROR` ไม่ลองครั้งที่ 4 · ผู้ส่งงานส่งภาพเดิมใหม่ได้เป็นรายการใหม่ (`attempts` เริ่ม 0)

---

## 5. API Contract · Dispatcher ↔ NGINX ↔ Upstream

ใช้สัญญาเดียวกันทั้ง **โหมด GPU** และ **โหมดจำลอง** (`mock-ai-0` · `mock-ai-1`)

### 5.1 Endpoints

| Method · Path | ผู้ตอบ | Auth | ใช้ทำอะไร |
|---|---|---|---|
| `POST /predict` | NGINX → upstream (`least_conn`) | `Authorization: Bearer <AI_API_KEY>` | ตรวจภาพ 1 ไฟล์ คืนผลดิบของโมเดล |
| `GET /health` | upstream แต่ละตัว | ไม่ต้อง | ตรวจความพร้อมของ process |
| `GET /lb/health` | NGINX เอง | ไม่ต้อง | ตรวจว่า NGINX เปิดที่ 8080 |

### 5.2 Request · `POST /predict`

- **Headers**
  - `Authorization: Bearer <AI_API_KEY>` — NGINX ตรวจก่อนส่งต่อ (ไม่ตรง/ไม่มี → `401`) · upstream ตรวจซ้ำได้
  - `X-Attempt: 1 | 2 | 3` — ครั้งที่ส่งของรายการนั้น (ให้ mock ทั้ง 2 container ตอบ `fail2` ได้ตรงกันไม่ว่า NGINX เลือกตัวไหน)
  - `X-Item-Id: <uuid>` — ใช้ trace ภายใน
- **Body (เลือก 1 แบบ)**
  - `multipart/form-data`: field `file` = ไบต์ภาพ JPG/PNG พร้อม `filename` เดิม (เช่น `p5_nh1_nm0_nv0.jpg`) — **แบบที่ Dispatcher ใช้**
  - `application/json`: `{"filename": "p5_nh1_nm0_nv0.jpg", "image_b64": "<base64>"}` — ใช้โดยสคริปต์วัดผล/`loadgen` ได้ (`client_max_body_size 32m` รองรับภาพ 5 MB หลัง base64)
- **Timeout:** Dispatcher 60,000 ms ต่อครั้ง · NGINX `proxy_connect_timeout 2s` · `proxy_read_timeout 60s`

### 5.3 Response · `200 OK`

- **Headers (NGINX แนบด้วย `always`):** `X-Request-Id: <32 ตัวอักษรฐาน 16>` (`$request_id`) · `X-Upstream: <$upstream_addr>` เช่น `127.0.0.1:8201` (ถ้า NGINX ลองซ้ำช่วง Failover อาจมีหลายที่อยู่คั่นด้วยจุลภาค — บันทึกตามที่ได้รับ)
- **Body = `raw` ของแทร็ก A**

```json
{
  "boxes": [
    {"cls": "Person", "conf": 0.9134, "xyxy": [12, 40, 118, 296]},
    {"cls": "NO-Hardhat", "conf": 0.8120, "xyxy": [30, 40, 90, 95]},
    {"cls": "NO-Safety Vest", "conf": 0.1830, "xyxy": [20, 120, 110, 240]}
  ],
  "conf_threshold": 0.25,
  "imgsz": 640
}
```

- `boxes` = ทุกกรอบที่ `conf` ≥ 0.10 · `cls` เป็นชื่อคลาส 10 คลาสของ Dataset · `conf` 0–1 ทศนิยม 4 ตำแหน่ง · `xyxy` พิกเซลของภาพต้นฉบับ
- `conf_threshold` ค่าเดียวที่เลือกและใช้ตลอด (0.10–0.90) · `imgsz` ค่าที่ใช้ทั้ง baseline และ trained
- **Dispatcher คิด `answer`** = `{P, NH, NM, NV}` นับกรอบที่ `conf` ≥ `conf_threshold` ของคลาส `Person` · `NO-Hardhat` · `NO-Mask` · `NO-Safety Vest` (ยึดชื่อคลาส) · ตัวอย่างข้างบน → `{"P": 1, "NH": 1, "NM": 0, "NV": 0}`
- **Error:** `400` ภาพอ่านไม่ได้ · `401` key ผิด · `413` ใหญ่เกิน · `500` inference ล้ม หรือ mock `poison` / `fail2` · `502` / `504` upstream ล้มหรือ timeout

### 5.4 NGINX

| เรื่อง | ค่า |
|---|---|
| พอร์ต | `8080` (พอร์ตเดียวที่เปิดออกอินเทอร์เน็ตในโหมด GPU) |
| upstream โหมด GPU | GPU 0: `127.0.0.1:8101`–`8104` (`CUDA_VISIBLE_DEVICES=0`) · GPU 1: `127.0.0.1:8201`–`8204` (`CUDA_VISIBLE_DEVICES=1`) · จำนวนพอร์ตเท่ากันทั้ง 2 ใบ |
| upstream โหมดจำลอง | `mock-ai-0:8101` · `mock-ai-1:8201` |
| balancing | `least_conn` · `max_fails=1 fail_timeout=10s` |
| failover | `proxy_next_upstream error timeout non_idempotent` (ไม่รวม `http_500` → `poison`/`fail2` กลับถึง Dispatcher ตรง ๆ ให้ G5 นับ) |
| API key | ค่าอยู่ในไฟล์ `include` ที่ไม่ commit · ไฟล์ที่ commit ใช้ `<AI_API_KEY>` |

```nginx
log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-9a-3j9y6x';
access_log /root/hw/results/serving/nginx_access.log hw;   # โหมดจำลอง: hw/app/logs/nginx_access.log (mount ออกนอก container)
error_log  /root/hw/results/serving/nginx_error.log warn;

upstream detect {
    least_conn;
    server 127.0.0.1:8101 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8102 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8103 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8104 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8201 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8202 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8203 max_fails=1 fail_timeout=10s;
    server 127.0.0.1:8204 max_fails=1 fail_timeout=10s;
}

server {
    listen 8080;
    client_max_body_size 32m;
    add_header X-Request-Id $request_id always;
    add_header X-Upstream   $upstream_addr always;
    include /etc/nginx/secret/api_key.conf;   # set $api_key "<AI_API_KEY>"; (ไม่ commit)
    location = /predict {
        if ($http_authorization != "Bearer $api_key") { return 401; }
        proxy_pass http://detect;
        proxy_next_upstream error timeout non_idempotent;
        proxy_connect_timeout 2s;
        proxy_read_timeout 60s;
    }
}
```

- `nginx_c1.conf`: upstream `127.0.0.1:8101` ตัวเดียว `MAX_BATCH=1` · `nginx_c2.conf`: `127.0.0.1:8101` ตัวเดียว เปิด micro-batching · `nginx.conf` (แบบที่ 3): 8 upstream ข้างบน
- ค่าเริ่มต้นของบทเรียน: 4 process ต่อ GPU · `MAX_BATCH=32` · รอ 5 ms · ค่าที่ใช้จริงรายงานใน `SERVING.md`

---

## 6. Outbox และ Dispatcher (G3 · G4 · G5 · G6)

ส่วนรับชุด (`POST /api/submit`) ทำงานใน **transaction เดียว**: ตรวจทุกข้อก่อน `INSERT` · ผิดข้อใด `ROLLBACK` ไม่บันทึกแถวใด ลบไฟล์ชั่วคราว · ค่าตัวเลขทุกตัวอ่านจาก `web/lib/rules.ts`

### 6.1 G3 · ชุดด่วน

1. ตรวจสิทธิ์: ส่งได้เฉพาะ `staff` (G12) · `unit` มาจาก session ไม่รับจาก client
2. G1: `n = จำนวนไฟล์` · `n < 1` หรือ `n > 30` → 400
3. G2: ทุกไฟล์ตรวจ magic bytes (JPEG `FF D8 FF` · PNG `89 50 4E 47 0D 0A 1A 0A`) และ `size ≤ 5,242,880` ไบต์ · ผิด 1 ไฟล์ → 400 ทั้งชุด
4. **G3: ถ้า `urgent = true` และ `n > MAX_URGENT_BATCH (5)` → 400 ทั้งชุด** · `data-urgent="true"` ทุกแถวของชุดที่รับ
5. ชุดด่วนข้าม G6 ทั้งหมด (ไม่ถูกนับใน P และไม่ถูกปฏิเสธด้วย 429)

### 6.2 G6 · เพดานคิวปกติ 200 + HTTP 429

```text
BEGIN
SELECT pg_advisory_xact_lock(7006)            -- กัน staff1 กับ staff2 ส่งพร้อมกันแล้วเกินเพดาน
if urgent = false:
    P = SELECT count(*) FROM items WHERE urgent = false AND status IN ('QUEUED','PROCESSING')
    if P + n > 200:
        retry_after = max(60, ceil((P + n - 200) / 8) * 60)
        ROLLBACK → HTTP 429, header Retry-After: retry_after, body {"error": "...", "retry_after": retry_after}
INSERT batches, items (status='QUEUED', attempts=0, seq=NULL, enqueue_order=nextval)
COMMIT → 201
```

- ตัวอย่าง: P + n = 200 → รับ · 201 → `Retry-After: 60` · 209 → 120 · 217 → 180
- ใช้จำนวนเต็มทั้งหมด: `ceil(x / 8)` = `(x + 7) div 8`
- `telemetry-pending` แสดงค่า P เดียวกัน

### 6.3 G4 · ลำดับ 4 : 1 และ `data-seq`

ตาราง `dispatcher_state` (แถวเดียว) เก็บ `paused` · `consecutive_urgent` · `next_seq` · ทุกการหยิบเป็น claim transaction สั้น:

```text
BEGIN
SELECT * FROM dispatcher_state WHERE id = 1 FOR UPDATE         -- serialize การหยิบของทุก worker
if paused: COMMIT, sleep 100 ms, continue
normal_waiting = EXISTS (SELECT 1 FROM items WHERE status='QUEUED' AND urgent=false)
if normal_waiting AND consecutive_urgent >= 4:
    pick = oldest QUEUED normal  (ORDER BY created_at, enqueue_order FOR UPDATE SKIP LOCKED LIMIT 1)
    consecutive_urgent = 0
else:
    pick = oldest QUEUED urgent   (same ORDER BY ... FOR UPDATE SKIP LOCKED LIMIT 1)
    if pick found: consecutive_urgent += 1
    else: pick = oldest QUEUED normal, consecutive_urgent = 0
next_seq += 1 ; UPDATE items SET seq=next_seq, status='PROCESSING', attempts=1, picked_at=now() WHERE id=pick
COMMIT          -- ส่ง HTTP นอก transaction
```

- `seq` ตั้งเฉพาะการหยิบครั้งแรก (เริ่มที่ 1 เพิ่มทีละ 1 ทั้งระบบ) · การลองซ้ำของ G5 ไม่หยิบใหม่ จึงไม่เปลี่ยน `seq` และไม่กระทบตัวนับ 4 : 1
- ด่วนติดกัน 3 → ถัดไปยังเป็นด่วนได้ · ด่วนติดกัน 4 และมีปกติรอ → ถัดไปเป็นปกติ · ไม่มีปกติรอ → ด่วนติดกันไม่จำกัด
- ตัวอย่าง V9 (หยุด → ปกติ 10 + ด่วน 5 + ด่วน 5 → เปิด): `seq` 1–4 ด่วน · 5 ปกติ · 6–9 ด่วน · 10 ปกติ · 11–12 ด่วน · 13–20 ปกติ → ด่วนครบ 10 ก่อนปกติรายการที่ 3
- worker ทำงานพร้อมกันได้ 4 ตัว (ลำดับ `seq` ถูก serialize ใน claim transaction) · `POST /api/test/dispatcher {"paused": true|false}` เปลี่ยน `paused`

### 6.4 G5 · ลองซ้ำไม่เกิน 3 ครั้ง

```text
attempts = 1 (ตั้งตอน claim)
loop:
    response = POST /predict (Bearer AI_API_KEY, X-Attempt = attempts), timeout 60 s
    บันทึก ATTEMPTS row (http_status, X-Upstream, X-Request-Id, latency_ms, error)
    if response.status == 200 and body parse ได้:
        answer = count boxes conf >= conf_threshold → {P, NH, NM, NV}
        status = evaluate(answer)            -- R1–R4 + G7
        UPDATE items SET status, original_status=status, cnt_*, finished_at ; INSERT detections ; break
    else:
        if attempts < 3: attempts += 1 (UPDATE ก่อนส่ง), สถานะคง PROCESSING, continue
        else: UPDATE items SET status='ERROR', original_status='ERROR', finished_at ; break
```

- ไม่สำเร็จ = HTTP ≠ 200 · เกิน 60 วินาที · เชื่อมต่อไม่ได้ · body แปลงไม่ได้
- `data-attempts` ไม่เกิน 3 (CHECK constraint) · ไม่มีครั้งที่ 4
- ถ้า web restart ระหว่าง `PROCESSING`: รายการที่ `picked_at` เก่ากว่า 120 วินาทีถูกส่งต่อด้วย `attempts` เดิม + 1 (ไม่เกิน 3)
- `upstream_stats`: ทุกคำตอบ HTTP จาก upstream เพิ่ม `response_count` และ `last_response_at` · 200 ตั้ง `last_ok_at` · ล้มเหลวตั้ง `last_fail_at`
- `upstream-row data-state` = `down` เมื่อคำขอล่าสุดที่ส่งไป upstream นี้ล้มเหลว (`last_fail_at > last_ok_at`) หรือไม่มีคำตอบจาก upstream นี้ใน 30 วินาทีล่าสุดขณะที่ upstream อื่นมี · นอกนั้น `up`

### 6.5 การคิดสถานะ (`web/lib/rules.ts`)

```text
evaluate(P, NH, NM, NV):
    if P == 0 or P >= 16:                       return INVALID   -- R4
    if NH >= 1:                                 return ALERT     -- R1
    if NM >= 2:                                 return ALERT     -- R2
    if NV >= 1 and NV*100 > 50*P:               return ALERT     -- R3
    if NM == 1:                                 return WARN      -- R2
    if NV >= 1 and NV*100 <= 50*P:              return WARN      -- R3
    return OK
```

ลำดับ `return` คือ G7 (`INVALID` > `ALERT` > `WARN` > `OK`)

---

## 7. ข้อกำหนดของเว็บเพื่อการตรวจ (ครบ 5 ส่วน)

### ส่วนที่ 1 · การเปิดระบบ

```bash
cd hw/app
cp .env.example .env
docker compose up -d --build
```

- หลังคำสั่งที่ 3 จบ `GET http://127.0.0.1:3430/api/health` ต้องตอบ 200 พร้อม `{"status":"ok"}` ภายใน **600 วินาที** โดยไม่ต้องแก้ไฟล์ใด (migrate + seed อัตโนมัติตอน `web` เริ่ม)
- ค่าใน `.env.example` (โหมดจำลอง): `AI_MODE=mock` · `ENABLE_TEST_API=1` · `TEST_KEY=hw-test-key` · `BUG_MODE=0` · `MOCK_DELAY_MS=200` · `STUDENT_TAG=hw-9a-3j9y6x` · และค่าที่ระบบใช้เพิ่ม: `AI_BASE_URL=http://nginx:8080` · `AI_API_KEY=<ค่าสำหรับโหมดจำลองเท่านั้น>` · `VAST_INSTANCE_ID=` (ว่างในโหมดจำลอง) · `TZ=Asia/Bangkok`
- service ใน `docker-compose.yml`: `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1` (Dispatcher รันใน `web` จึงไม่เพิ่ม service)
- NGINX โหมดจำลองใช้ `least_conn` + Failover และ `log_format hw` (`hw-9a-3j9y6x`) เขียนล็อกที่ `hw/app/logs/nginx_access.log` (mount ออกนอก container)
- ชุดขนาด 30 รายการต้องได้สถานะสุดท้ายครบภายใน **60 วินาที**

### ส่วนที่ 2 · บัญชีทดสอบ

รหัสผ่านของทุกบัญชีคือ `Hw-test-pass` (ใช้ได้เฉพาะโหมดจำลอง)

| ชื่อผู้ใช้ | บทบาท | หน่วยงาน | ในเรื่องนี้ |
|---|---|---|---|
| `staff1` | ผู้ส่งงาน | `U1` | หัวหน้ากะไซต์ 1 |
| `staff2` | ผู้ส่งงาน | `U2` | หัวหน้ากะไซต์ 2 |
| `reviewer1` | ผู้ตรวจทาน | ทุกหน่วยงาน | ผู้จัดการความปลอดภัย |
| `admin1` | ผู้ดูแลระบบ | — | เจ้าหน้าที่ไอที |

### ส่วนที่ 3 · ตัวประมวลผลจำลองและ API สำหรับทดสอบ

- `mock-ai-0` และ `mock-ai-1` ใช้ API contract เดียวกับฝั่ง GPU (หัวข้อ 5) · ผลของโมเดลมาจาก **ชื่อไฟล์** · ใช้เวลา `MOCK_DELAY_MS` มิลลิวินาทีต่อรายการ
- รูปแบบชื่อไฟล์ `p<P>_nh<NH>_nm<NM>_nv<NV>` เช่น `p6_nh0_nm1_nv3.jpg` · มีข้อความต่อท้ายได้ เช่น `p6_nh0_nm1_nv3_a.jpg` (regex `^p(\d+)_nh(\d+)_nm(\d+)_nv(\d+)` บนชื่อไฟล์หลังตัด path) · **ชื่อไฟล์แบบอื่น = `p3_nh0_nm0_nv0`** (เช่น `gate.jpg` → `OK`)
- mock สร้าง `boxes`: `Person` P กรอบ · `NO-Hardhat` NH กรอบ · `NO-Mask` NM กรอบ · `NO-Safety Vest` NV กรอบ · ทุกกรอบ `conf: 0.9000` · `conf_threshold: 0.25` · `imgsz: 640`
- ชื่อไฟล์มีคำว่า `poison` → HTTP 500 ทุกครั้ง · มีคำว่า `fail2` → HTTP 500 ใน 2 ครั้งแรกของรายการนั้น (`X-Attempt` 1 และ 2) แล้วตอบปกติในครั้งที่ 3 (ใช้ทดสอบ G5)
- API ทดสอบ (เปิดเมื่อ `ENABLE_TEST_API=1` · ต้องมี header `X-Test-Key: hw-test-key` · ไม่ตรง → 403)

| API | ผล |
|---|---|
| `POST /api/test/reset` | ล้างรายการ ผล และรายงานทั้งหมด (`items` · `batches` · `detections` · `attempts` · `overrides` · `upstream_stats` · ไฟล์อัปโหลด) คงบัญชีผู้ใช้ · ตั้ง Dispatcher เป็นทำงาน (`paused=false`, `consecutive_urgent=0`) · ตั้งเลข `data-seq` กลับเป็น 0 (`next_seq=0`) |
| `POST /api/test/dispatcher` body `{"paused": true}` หรือ `{"paused": false}` | หยุดหรือเปิด Dispatcher (ใช้ทดสอบ G4 และ G6: หยุด → ส่งชุด → เปิด) |

### ส่วนที่ 4 · หน้าเว็บและ data-testid

| หน้า | เส้นทาง | `data-testid` ที่ต้องมี |
|---|---|---|
| เข้าสู่ระบบ | `/login` | `login-username` · `login-password` · `login-submit` · `login-error` |
| ส่งงาน | `/submit` | `submit-files` (input type=file เลือกหลายไฟล์) · `submit-urgent` (checkbox) · `submit-send` · `submit-error` (โจทย์นี้เป็นภาพ จึงใช้ `submit-files` ไม่ใช้ `submit-text`) |
| ผล | `/results` | `result-row` (1 แถวต่อ 1 รายการ) · ในแถวมีปุ่ม `override-open` (เห็นเฉพาะผู้มีสิทธิ์ = `reviewer1`) |
| แก้ผล | กล่องโต้ตอบ | `override-status` (select) · `override-reason` · `override-submit` · `override-error` |
| รายงานรายวัน | `/report` | `report-date` (input type=date) · `report-row` (1 แถวต่อ 1 หน่วยงาน) · `report-export-csv` |
| สถานะระบบ | `/telemetry` | `telemetry-pending` (จำนวนรายการปกติที่ `QUEUED` + `PROCESSING`) · `upstream-row` (1 แถวต่อ 1 upstream) |
| ทุกหน้า | — | `build-stamp` ท้ายหน้า แสดง `STUDENT_TAG` · `AI_MODE` · รหัส commit แบบสั้น · เวลา UTC ของเซิร์ฟเวอร์ (โหมด GPU แสดง instance id ของ Vast.ai ด้วย) |

| องค์ประกอบ | แอตทริบิวต์ที่ต้องมี |
|---|---|
| `result-row` | `data-item` (ชื่อไฟล์) · `data-unit` · `data-urgent` (`true`/`false`) · `data-status` · `data-original-status` · `data-seq` (เลขลำดับที่ Dispatcher หยิบครั้งแรก เริ่มที่ 1 เพิ่มทีละ 1 ทั้งระบบ · ว่างเมื่อยังไม่ถูกหยิบ) · `data-attempts` (0–3) · `data-upstream` · `data-request-id` |
| `report-row` | `data-unit` · `data-ok-rate` (เช่น `90.0` หรือ `NA`) · `data-alert` (`red`/`none`) · `data-total` · `data-n-ok` · `data-n-warn` · `data-n-alert` · `data-n-invalid` · `data-n-error` |
| `upstream-row` | `data-upstream` (ค่าเดียวกับ `X-Upstream`) · `data-state` (`up` หรือ `down`: `down` เมื่อคำขอล่าสุดที่ส่งไป upstream นี้ล้มเหลว หรือไม่มีคำตอบจาก upstream นี้ใน 30 วินาทีล่าสุดขณะที่ upstream อื่นมี) · `data-count` (จำนวนคำตอบที่ได้จาก upstream นี้ตั้งแต่ reset) |

- หน้า `/results` แสดงทุกรายการที่ผู้ใช้มีสิทธิ์เห็นในหน้าเดียว **ไม่แบ่งหน้า** (อย่างน้อย 300 แถว) รายการใหม่อยู่บน
- หน้า `/report` เปิดมาเป็นวันนี้ตามเวลา Asia/Bangkok · `total` คือจำนวนรายการที่ได้สถานะสุดท้ายแล้ว (`OK` + `WARN` + `ALERT` + `INVALID` + `ERROR`)
- คำขอที่ถูกปฏิเสธต้องแสดงข้อความใน `submit-error` หรือ `override-error` และ **ไม่บันทึกรายการใดในชุดนั้น** · การปฏิเสธตาม G6 ต้องตอบ HTTP 429 พร้อม `Retry-After` ที่ API ส่งชุด
- ผู้ใช้ที่ไม่มีสิทธิ์เข้าหน้าใด ต้องถูกพากลับ `/login` หรือได้รหัส 403

### ส่วนที่ 5 · สิ่งที่ชุดทดสอบของผู้สอนตรวจ (หมวด V · 22 คะแนน · K14) และกลไกที่รองรับ

| รหัส | ทดสอบอะไร | กติกา | คะแนน | กลไกในระบบนี้ |
|---|---|---|---|---|
| V1 | เปิดระบบได้ · `/api/health` · ล็อกอินครบ 4 บัญชี · รหัสผิดเข้าไม่ได้ · รายการปกติได้ `OK` | — | 1 | compose 5 service · seed บัญชี · `gate.jpg` → `p3_nh0_nm0_nv0` → `OK` |
| V2 | ค่าขอบ 3 จุดของ R1 (NH = 1) | R1 | 2 | `rules.ts` NH ≥ 1 → `ALERT` |
| V3 | ค่าขอบ 3 จุดของ R2 (NM = 1 · NM = 2) | R2 | 2 | NM = 1 → `WARN` · NM ≥ 2 → `ALERT` |
| V4 | ค่าขอบ 3 จุดของ R3 (NV ÷ P = 50%) | R3 | 2 | เทียบจำนวนเต็ม `NV*100` กับ `50*P` |
| V5 | ค่าขอบ 3 จุดของ R4 (P = 1 · P = 16) | R4 | 2 | P = 0 หรือ P ≥ 16 → `INVALID` |
| V6 | รายการที่เข้าหลายเงื่อนไขได้สถานะตามลำดับ | G7 | 1 | ลำดับ `return` ใน `evaluate()` |
| V7 | ขนาดชุด 30 และ 31 · ขนาดรายการพอดีขีดจำกัดและเกิน | G1 · G2 | 1 | ตรวจทั้งชุดก่อน `INSERT` · 5,242,880 ไบต์ |
| V8 | ชุดด่วน 5 รายการรับ · 6 รายการปฏิเสธ · `data-urgent` ถูก | G3 | 1 | `MAX_URGENT_BATCH = 5` |
| V9 | หยุด Dispatcher → ส่งปกติ 10 และด่วน 5 + 5 → เปิด → ตรวจ `data-seq` ว่าไม่มีด่วนติดกันเกิน 4 ขณะมีปกติรอ และด่วนทุกรายการถูกหยิบก่อนปกติรายการที่ 3 | G4 | 1 | `dispatcher_state` + claim transaction (6.3) |
| V10 | `fail2` ได้ผลปกติ `data-attempts` = 3 · `poison` ได้ `ERROR` `data-attempts` = 3 · รายการอื่นในชุดได้ผลครบ | G5 | 1 | `X-Attempt` + loop 3 ครั้ง (6.4) |
| V11 | หยุด Dispatcher → ค้าง 200 รับ · รายการที่ 201 ได้ 429 + `Retry-After: 60` · ชุดด่วนยังรับ | G6 | 1 | advisory lock + สูตร (6.2) |
| V12 | การแก้ผล: สิทธิ์ · เหตุผล 9 · 10 · 11 ตัวอักษร · สถานะเดิมยังอยู่ | G8 | 1 | `[...reason.trim()].length >= 10` · `original_status` ไม่ถูกแก้ |
| V13 | อัตราปกติและสีแดงที่ค่าขอบ 3 จุด · ไม่นับ `INVALID` · เปลี่ยนตามการแก้ผล (1) · ไฟล์ CSV คอลัมน์ถูกและตัวเลขตรงกับ `report-row` (1) | G9 · G10 · G11 | 2 | `rate10` จำนวนเต็ม · แดงเมื่อ `rate10 < 900` · CSV จาก query เดียวกับ `report-row` |
| V14 | `staff2` ไม่เห็นรายการของ `U1` · `admin1` ส่งงานและแก้ผลไม่ได้ · `staff1` เปิด `/telemetry` ไม่ได้ | G12 | 1 | ตรวจสิทธิ์ใน middleware และทุก API route |
| V15 | ส่ง 30 รายการ → `upstream-row` 2 แถว `data-count` > 0 ทั้งคู่ และ `nginx_access.log` มี upstream 2 ที่อยู่ | — | 1 | `least_conn` + 4 worker พร้อมกัน + `upstream_stats` |
| V16 | `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 รายการ → ได้สถานะสุดท้ายที่ไม่ใช่ `ERROR` ครบ 20 | — | 1 | `proxy_next_upstream error timeout non_idempotent` + `max_fails=1` |
| V17 | เปิดเว็บด้วย `BUG_MODE=1` แล้วชุดทดสอบของผู้สอนไม่ผ่านอย่างน้อย 3 กติกา (ในกลุ่ม R1–R4 และ G3–G6) | — | 1 | บั๊ก 3 ข้อตาม `BUGS-SECRET.md` |

V2–V5: ถูกครบ 3 จุดได้ 2 · ผิด 1 จุดได้ 1 · ผิดตั้งแต่ 2 จุดได้ 0 · V13: ได้ส่วนละ 1 · ข้ออื่นได้คะแนนเมื่อผ่านทุกเงื่อนไขในแถว

---

## 8. โครงโค้ดเป้าหมาย `hw/app/`

```text
hw/app/
├── docker-compose.yml    web (3430) · db · nginx (8080) · mock-ai-0 · mock-ai-1
├── .env.example          AI_MODE=mock · STUDENT_TAG=hw-9a-3j9y6x · TEST_KEY=hw-test-key · BUG_MODE=0
├── logs/                 nginx_access.log · nginx_error.log (mount)
├── nginx/                nginx.conf โหมดจำลอง
├── mock-ai/              server (p<P>_nh<NH>_nm<NM>_nv<NV> · poison · fail2)
├── web/                  Next.js · lib/rules.ts · dispatcher/ · db/ · app/ (pages + api)
├── ai/                   train/ · serve/ · eval/ · loadgen/
└── dashboard/            Live Training Dashboard
```
