# Requirements · SiteGate (แทร็ก A ข้อ 7)

**ระบบ:** SiteGate — ตรวจคนไม่ใส่หมวกนิรภัย หน้ากาก หรือเสื้อสะท้อนแสง หน้าประตูไซต์
**เลขผู้สอบ:** 9 · **แทร็ก:** A (YOLO11s Fine-tune · FastAPI Micro-batching · NGINX `least_conn`) · **ป้ายเครื่อง:** `hw-9a-3j9y6x`
**อ้างอิง:** [USER-STORIES.md](USER-STORIES.md) · [DESIGN.md](DESIGN.md) · `problems/07_sitegate.md` · `05_Final_Homework/README.md` (กติกากลาง)

**ค่าที่ใช้ในกติกา** (จาก `answer` = จำนวนกรอบที่ `conf` ≥ `conf_threshold`)

| ค่า | ชื่อคลาสในเฉลยดิบ | ความหมาย |
|---|---|---|
| `P` | `Person` | จำนวนคนในภาพ |
| `NH` | `NO-Hardhat` | จำนวนคนไม่ใส่หมวกนิรภัย |
| `NM` | `NO-Mask` | จำนวนคนไม่ใส่หน้ากาก |
| `NV` | `NO-Safety Vest` | จำนวนคนไม่ใส่เสื้อสะท้อนแสง |

- ค่าขอบที่เป็นร้อยละหรือทศนิยมเทียบด้วยจำนวนเต็ม (เช่น R3 ใช้ `NV × 100` เทียบ `50 × P` · G10 ใช้ `rate10` เทียบ `900`)
- จำนวนตัวอักษรนับเป็น Unicode code point หลังตัดช่องว่างหัวท้าย

---

## 1. Functional Requirements (FR)

| รหัส | ชื่อ | รายละเอียด |
|---|---|---|
| **FR-01** | เข้าสู่ระบบ | หน้า `/login` ตรวจชื่อผู้ใช้และรหัสผ่าน สร้าง session cookie (`HttpOnly`) · รหัสผิดแสดงข้อความใน `login-error` และไม่สร้าง session · บัญชี `staff1` (`U1`) · `staff2` (`U2`) · `reviewer1` · `admin1` |
| **FR-02** | ส่งภาพเป็นชุด | หน้า `/submit` (`submit-files` เลือกหลายไฟล์ · `submit-urgent` · `submit-send`) → `POST /api/submit` ตรวจ G1 · G2 · G3 · G6 ทั้งชุดก่อนบันทึก · ผิดข้อใดปฏิเสธทั้งชุด ไม่บันทึกรายการใด แสดง `submit-error` · G6 ตอบ HTTP 429 + `Retry-After` |
| **FR-03** | Outbox ใน PostgreSQL | ชุดที่ผ่านบันทึก 1 แถวต่อ 1 ภาพในตาราง `items` สถานะ `QUEUED` · `attempts = 0` · `seq = NULL` · `urgent` · `unit` ของผู้ส่ง · วันที่ส่งตาม Asia/Bangkok · ใน transaction เดียว |
| **FR-04** | Dispatcher จัดลำดับ | หยิบรายการด้วย `FOR UPDATE SKIP LOCKED` ตาม G4 (ด่วน 4 : ปกติ 1) · ตั้ง `seq` (เริ่ม 1 เพิ่มทีละ 1 ทั้งระบบ) เมื่อหยิบครั้งแรก · ตั้ง `PROCESSING` · ส่ง `POST /predict` ไป NGINX พร้อม `Authorization: Bearer <AI_API_KEY>` · บันทึก `X-Request-Id` และ `X-Upstream` ตามที่ได้รับ |
| **FR-05** | ลองซ้ำ | คำขอที่ HTTP ≠ 200 หรือเกิน 60 วินาที หรือเชื่อมต่อไม่ได้ ถูกส่งซ้ำ รวมไม่เกิน 3 ครั้ง · ครบ 3 ครั้งไม่สำเร็จ → `ERROR` (G5) |
| **FR-06** | คิดสถานะ | เว็บนับ `P` `NH` `NM` `NV` จาก `raw.boxes` ที่ `conf` ≥ `raw.conf_threshold` แล้วคิดสถานะตาม R1–R4 และ G7 ด้วยโมดูลกติกาเดียว (`web/lib/rules.ts`) ทั้งโหมดจำลองและโหมด GPU · บันทึก `status` และ `original_status` |
| **FR-07** | หน้าผล | `/results` แสดงทุกรายการที่ผู้ใช้มีสิทธิ์เห็นในหน้าเดียว ไม่แบ่งหน้า (≥ 300 แถว) รายการใหม่อยู่บน · `result-row` มี `data-item` · `data-unit` · `data-urgent` · `data-status` · `data-original-status` · `data-seq` · `data-attempts` · `data-upstream` · `data-request-id` · แสดง P · NH · NM · NV |
| **FR-08** | แก้ผล | ปุ่ม `override-open` เห็นเฉพาะ `reviewer1` · กล่องโต้ตอบ `override-status` · `override-reason` · `override-submit` · `override-error` · เหตุผล ≥ 10 ตัวอักษร · เก็บสถานะเดิม ผู้แก้ เวลา ในตาราง `overrides` แบบเพิ่มอย่างเดียว (G8) |
| **FR-09** | รายงานรายวัน | `/report` (`report-date` ค่าเริ่มต้นวันนี้ตาม Asia/Bangkok) · `report-row` 1 แถวต่อไซต์ (`U1` · `U2`) พร้อม `data-ok-rate` · `data-alert` · `data-total` · `data-n-*` ตาม G9 · G10 · `total` = OK + WARN + ALERT + INVALID + ERROR |
| **FR-10** | ส่งออก CSV | ปุ่ม `report-export-csv` ดาวน์โหลด CSV คอลัมน์ `date,unit,total,ok,warn,alert,invalid,error,ok_rate` ตัวเลขตรงกับ `report-row` (G11) |
| **FR-11** | หน้าสถานะระบบ | `/telemetry` (เฉพาะ `admin1`) แสดง `telemetry-pending` (รายการปกติ `QUEUED` + `PROCESSING`) และ `upstream-row` 1 แถวต่อ upstream (`data-upstream` · `data-state` · `data-count`) |
| **FR-12** | ควบคุมสิทธิ์ | ตรวจสิทธิ์ทั้งหน้าและ API ตาม G12 · ไม่มีสิทธิ์ → พากลับ `/login` หรือ 403 |
| **FR-13** | build-stamp และ health | ทุกหน้ามี `build-stamp` (`STUDENT_TAG` · `AI_MODE` · short commit · เวลา UTC ของเซิร์ฟเวอร์ · instance id ของ Vast.ai ในโหมด GPU) · `GET /api/health` → 200 `{"status":"ok"}` |
| **FR-14** | โหมดจำลองและ API ทดสอบ | `mock-ai-0` · `mock-ai-1` ตอบจากชื่อไฟล์ `p<P>_nh<NH>_nm<NM>_nv<NV>` (มีข้อความต่อท้ายได้ · ชื่อแบบอื่น = `p3_nh0_nm0_nv0`) · `poison` → 500 ทุกครั้ง · `fail2` → 500 ใน 2 ครั้งแรกแล้วปกติ · หน่วง `MOCK_DELAY_MS` · `POST /api/test/reset` และ `POST /api/test/dispatcher` เมื่อ `ENABLE_TEST_API=1` + `X-Test-Key: hw-test-key` |
| **FR-15** | BUG_MODE | `BUG_MODE=1` ทำให้กติกาผิดที่ค่าขอบ 3 ข้อ (ตาม `BUGS-SECRET.md`) · `BUG_MODE=0` ถูกทั้งหมด |
| **FR-16** | เทรนโมเดล | ดาวน์โหลด `construction-site-safety` รุ่น 28 (รูปแบบ YOLO) · Training Set 2,605 ภาพ · Validation Set 114 ภาพ · **ไม่ใช้ Test Set 82 ภาพ** · Fine-tune `yolo11s.pt` 10 คลาส ≥ 10 epoch · บันทึก `baseline.pt` เมื่อจบ epoch ที่ 3 · seed = `SEED` จาก nonce · ช่วง `train` ≤ 60 นาที · ไฟล์ `train-config.json` `train-log.csv` `val-log.csv` `val_predictions.jsonl` |
| **FR-17** | Serving 2 GPU และการวัด | FastAPI Micro-batching พอร์ต `8101`–`8104` (GPU 0) และ `8201`–`8204` (GPU 1) หลัง NGINX พอร์ต `8080` (`least_conn` · `proxy_next_upstream error timeout non_idempotent` · `log_format hw`) · สคริปต์วัดคุณภาพชุดวัดผลลับ · `loadgen` แบบ c1/c2/c3 · ทดสอบ Failover |

---

## 2. Business Rules (BR) · 16 ข้อ (G1–G12 · R1–R4)

### 2.1 กติกากลาง G1–G12

| รหัส | เรื่อง | กติกา | ค่าขอบ 3 จุด (ต่ำกว่า · เท่ากับ · สูงกว่าเส้น) |
|---|---|---|---|
| **BR-G1** | ขนาดชุด | ชุดละ 1–30 ภาพ · ผิดปฏิเสธทั้งชุด | **เส้น 30:** 29 → รับ · **30 → รับ** · **31 → ปฏิเสธทั้งชุด**<br>**เส้น 1:** **0 → ปฏิเสธ** · 1 → รับ · 2 → รับ |
| **BR-G2** | ขนาดรายการ | ภาพ JPG หรือ PNG ไม่เกิน 5 MB (5 × 1024 × 1024 = 5,242,880 ไบต์) · มีรายการใดผิด ปฏิเสธทั้งชุด · (ส่วนข้อความ 1–500 ตัวอักษรของ G2 ไม่ใช้ในโจทย์นี้ เพราะ input เป็นภาพ) | **เส้น 5,242,880 ไบต์:** 5,242,879 → รับ · **5,242,880 → รับ** · **5,242,881 (มากกว่า 1 ไบต์) → ปฏิเสธทั้งชุด**<br>**ชนิด:** JPG → รับ · PNG → รับ · ไฟล์ชนิดอื่นแม้ 1 ไฟล์ในชุด → ปฏิเสธทั้งชุด |
| **BR-G3** | งานด่วน | ติ๊ก "ด่วน" ได้ทั้งชุด · ชุดด่วนมีได้ไม่เกิน 5 ภาพ (1–5) | **เส้น 5:** 4 → รับ · **5 → รับ** · **6 → ปฏิเสธทั้งชุด** |
| **BR-G4** | ลำดับ 4 : 1 | หยิบด่วนก่อนปกติ · เมื่อมีปกติรออยู่ หยิบด่วนติดกันได้ไม่เกิน 4 รายการ รายการถัดไปต้องเป็นปกติ · ในกลุ่มเดียวกันเรียงตามเวลาที่รับ · วัดจาก `data-seq` | **เส้น 4 (มีปกติรอ):** **ด่วนติดกัน 3 → ถัดไปเป็นด่วนได้** · **ด่วนติดกัน 4 → ถัดไปต้องเป็นปกติ** · ด่วนติดกัน 5 → ผิดกติกา<br>**ไม่มีปกติรอ → ด่วนติดกันกี่รายการก็ได้** |
| **BR-G5** | ลองซ้ำ 3 ครั้ง | ไม่สำเร็จ = HTTP ไม่ใช่ 200 หรือเกิน 60 วินาที · ส่งรวมไม่เกิน 3 ครั้ง · ไม่สำเร็จครบ 3 ครั้ง → `ERROR` ไม่มีครั้งที่ 4 · ผู้ส่งงานส่งรายการนั้นใหม่ได้ | **เส้น 3 ครั้ง:** ล้มเหลว 1 ครั้งแล้วครั้งที่ 2 สำเร็จ → ผลปกติ (`data-attempts=2`) · **ล้มเหลว 2 ครั้งแล้วครั้งที่ 3 สำเร็จ → ผลปกติ (`data-attempts=3`)** · **ล้มเหลว 3 ครั้ง → `ERROR` (`data-attempts=3`)** · **`data-attempts` ไม่เกิน 3** |
| **BR-G6** | เพดาน 429 | P = จำนวนรายการ **ปกติ** ที่ `QUEUED` + `PROCESSING` ทั้งระบบ · ชุดปกติขนาด n รับเมื่อ P + n ≤ 200 · เกิน → ปฏิเสธทั้งชุด HTTP 429 + `Retry-After` = max(60, ⌈(P + n − 200) ÷ 8⌉ × 60) วินาที · ชุดด่วนไม่ถูกนับและไม่ถูกปฏิเสธด้วยกติกานี้ | **เส้น 200:** **P + n = 199 → รับ** · **200 → รับ** · **201 → 429 และ `Retry-After: 60`**<br>**สูตร Retry-After (เส้น 8):** P + n = 208 → 60 · 209 → 120 · 217 → 180 |
| **BR-G7** | ลำดับสถานะ | เข้าหลายเงื่อนไข ใช้สถานะที่สำคัญที่สุด: `INVALID` > `ALERT` > `WARN` > `OK` | (ไม่มีตัวเลข) ตัวอย่าง: `p16_nh1_nm0_nv0` → `INVALID` · `p5_nh0_nm1_nv3` → `ALERT` · `p5_nh0_nm1_nv1` → `WARN` |
| **BR-G8** | การแก้ผล | ผู้ตรวจทานเท่านั้น · เหตุผลยาว ≥ 10 ตัวอักษร (หลังตัดช่องว่างหัวท้าย) · เก็บสถานะเดิม ผู้แก้ และเวลา | **เส้น 10:** **9 → ปฏิเสธ** · **10 → รับ** · **11 → รับ** |
| **BR-G9** | อัตราปกติรายวัน | `OK ÷ (OK + WARN + ALERT) × 100` ปัดครึ่งขึ้นเหลือทศนิยม 1 ตำแหน่ง · ใช้สถานะหลังการแก้ผล · ไม่นับ `INVALID` และ `ERROR` · ตัวหาร 0 → `NA` · วันของรายการ = วันที่ส่งตาม Asia/Bangkok | **ตัวหาร:** D = 0 → `NA` · D = 1 (OK 1) → `100.0` · D = 2 (OK 1) → `50.0`<br>**การปัด:** 89.94% → `89.9` · 89.95% → `90.0` · 89.96% → `90.0` |
| **BR-G10** | สีแดงในรายงาน | อัตราปกติ **ต่ำกว่า** 90.0 → แดง · คำนวณจำนวนเต็ม `rate10 = floor((2000 × OK + D) ÷ (2 × D))` แล้วแดงเมื่อ `rate10 < 900` · `NA` ไม่แดง | **เส้น 90.0:** **89.9 → `red`** · **90.0 → `none`** · **90.1 → `none`** |
| **BR-G11** | ไฟล์ CSV | ปุ่มดาวน์โหลดรายงานรายวัน คอลัมน์ตามลำดับ `date,unit,total,ok,warn,alert,invalid,error,ok_rate` | (ไม่มีตัวเลข) 9 คอลัมน์ตามลำดับ · ตัวเลขตรงกับ `report-row` |
| **BR-G12** | สิทธิ์ | ผู้ส่งงาน: ส่งและดูผลของไซต์ตัวเอง · ผู้ตรวจทาน: ดูทุกไซต์ แก้ผล ดูรายงาน · ผู้ดูแลระบบ: ดูหน้า `/telemetry` อย่างเดียว | (ไม่มีตัวเลข) `staff2` ไม่เห็นรายการ `U1` · `admin1` ส่งงานและแก้ผลไม่ได้ · `staff1` เปิด `/telemetry` ไม่ได้ |

### 2.2 กติกาเฉพาะโจทย์ R1–R4

ไม่เข้ากติกาใด → `OK` · ชนกันใช้ G7

| รหัส | เรื่อง | เงื่อนไข → สถานะ | ค่าขอบ 3 จุด (ชื่อไฟล์โหมดจำลอง → สถานะที่คาด) |
|---|---|---|---|
| **BR-R1** | หมวกนิรภัย | NH ≥ 1 → `ALERT` | **เส้น NH = 1:** `p5_nh0_nm0_nv0` → `OK` · `p5_nh1_nm0_nv0` → `ALERT` · `p5_nh2_nm0_nv0` → `ALERT` |
| **BR-R2** | หน้ากาก | NM = 1 → `WARN` · NM ≥ 2 → `ALERT` | **เส้น NM = 1:** `p5_nh0_nm0_nv0` → `OK` · `p5_nh0_nm1_nv0` → `WARN` · `p5_nh0_nm2_nv0` → `ALERT`<br>**เส้น NM = 2:** `p5_nh0_nm1_nv0` → `WARN` · `p5_nh0_nm2_nv0` → `ALERT` · `p5_nh0_nm3_nv0` → `ALERT` |
| **BR-R3** | เสื้อสะท้อนแสง | NV ≥ 1 และ NV × 100 ≤ 50 × P → `WARN` · NV ≥ 1 และ NV × 100 > 50 × P → `ALERT` | **เส้น NV ÷ P = 50%:** `p4_nh0_nm0_nv1` (25%) → `WARN` · `p4_nh0_nm0_nv2` (50%) → `WARN` · `p4_nh0_nm0_nv3` (75%) → `ALERT`<br>(เส้น NV = 1 เสริม: `p4_nh0_nm0_nv0` → `OK`) |
| **BR-R4** | จำนวนคน | P = 0 หรือ P ≥ 16 → `INVALID` (ให้ถ่ายแยกกลุ่ม) | **เส้น P = 1:** `p0_nh0_nm0_nv0` → `INVALID` · `p1_nh0_nm0_nv0` → `OK` · `p2_nh0_nm0_nv0` → `OK`<br>**เส้น P = 16:** `p15_nh0_nm0_nv0` → `OK` · `p16_nh0_nm0_nv0` → `INVALID` · `p17_nh0_nm0_nv0` → `INVALID` |

---

## 3. Non-Functional Requirements (NFR · 9 ข้อ)

| รหัส | หมวด | ข้อกำหนดและตัวเลข |
|---|---|---|
| **NFR-01** | Serving SLO | ทุกขั้นโหลด (closed-loop · think time 0 · warm-up 10 วินาที + วัด 60 วินาที · ยิงผ่าน NGINX `http://127.0.0.1:8080` · timeout 60 วินาที) ผ่าน SLO เมื่อ **p95 ของ `latency_ms` ≤ 500 ms** (nearest-rank บนคำขอที่สำเร็จ) **และ error rate < 1%** |
| **NFR-02** | คุณภาพโมเดล | บนชุดวัดผลลับ 82 ภาพ: **`f1_no_hardhat` ของโมเดลที่เทรน ≥ 0.800** และ **`f1_no_hardhat` (trained) − `f1_no_hardhat` (baseline) ≥ 0.050** · baseline = checkpoint จบ epoch ที่ 3 · ใช้ `conf_threshold` และ `imgsz` เดียวกัน · ทศนิยม 3 ตำแหน่ง |
| **NFR-03** | Availability / Failover | GPU 2 ใบหลัง NGINX `least_conn` + `proxy_next_upstream error timeout non_idempotent` · หยุด process กลุ่ม GPU 1 (`82xx`) ที่วินาทีที่ 30 ของการทดสอบ 90 วินาที → **error ช่วง [40, 90) = 0** · โหมดจำลอง: `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 รายการ → ได้สถานะสุดท้ายที่ไม่ใช่ `ERROR` ครบ 20 |
| **NFR-04** | เวลาเปิดระบบ | `cd hw/app && cp .env.example .env && docker compose up -d --build` แล้ว `GET http://127.0.0.1:3430/api/health` ตอบ 200 `{"status":"ok"}` **ภายใน 600 วินาที** โดยไม่ต้องแก้ไฟล์ใด |
| **NFR-05** | เวลาประมวลผลชุด | ชุดขนาด **30 รายการ** ได้สถานะสุดท้ายครบ **ภายใน 60 วินาที** ในโหมดจำลอง (`MOCK_DELAY_MS=200`) |
| **NFR-06** | ความปลอดภัย | ทุกคำขอ Dispatcher → NGINX แนบ `Authorization: Bearer <AI_API_KEY>` · NGINX ตอบ 401 เมื่อ key ไม่ตรง · **ไม่มี API key · token · รหัสผ่านจริง · `.env` · storage state ใน repository ทุก branch** (มีได้เฉพาะ `.env.example`) · `nginx.conf` ที่ commit ใช้ `<AI_API_KEY>` หรือ `include` ไฟล์ที่ไม่ commit · ไม่เขียน key ลงล็อก · API ทดสอบเปิดเฉพาะ `ENABLE_TEST_API=1` และต้องมี `X-Test-Key` |
| **NFR-07** | Integrity / Audit | Outbox ใช้ transaction + `FOR UPDATE SKIP LOCKED` + advisory lock (G4 · G6) · `overrides` เพิ่มอย่างเดียว คง `original_status` · `X-Request-Id` / `X-Upstream` บันทึกตามที่ NGINX ส่ง ไม่สร้างเอง · ล็อก NGINX ใช้ `log_format hw` ปิดท้ายด้วย `hw-9a-3j9y6x` |
| **NFR-08** | Reproducibility | `SEED` = `int(sha256(NONCE)[:8], 16)` = **1136990768** (NONCE ของข้อนี้ `3j9y6xnf60ie`) ใช้ทุกไลบรารี · ช่วง `train` ≤ 60 นาที · ≥ 10 epoch · ห้ามใช้ Test Set (82 ภาพ) และชุดวัดผลลับในการเทรน เลือก checkpoint หรือ `conf_threshold` · ห้ามใช้ `best.pt` ของบทเรียน |
| **NFR-09** | Testability | ทุกหน้ามี `data-testid` และ `data-*` ครบตาม DESIGN.md §7 · `/results` แสดง ≥ 300 แถวในหน้าเดียว · ค่ากติการวมใน `web/lib/rules.ts` ไฟล์เดียว |

---

## 4. Traceability · User Story → Requirement

ทุกเรื่องระดับ Must (US-01 ถึง US-17) มี Requirement ≥ 1 ข้อ

| User Story | ลำดับ | FR | BR | NFR |
|---|---|---|---|---|
| US-01 เข้าสู่ระบบตามบทบาทและไซต์ | Must | FR-01, FR-12 | BR-G12 | NFR-06 |
| US-02 อัปโหลดชุด 1–30 ภาพ | Must | FR-02, FR-03 | BR-G1 | NFR-05 |
| US-03 ตรวจชนิดและขนาดไฟล์ | Must | FR-02 | BR-G2 | NFR-07 |
| US-04 ชุดด่วน 1–5 ภาพ | Must | FR-02, FR-03 | BR-G3 | NFR-07 |
| US-05 ด่วนก่อน 4 : 1 | Must | FR-04 | BR-G4 | NFR-07 |
| US-06 เพดานคิว 200 / 429 | Must | FR-02, FR-11 | BR-G6 | NFR-07 |
| US-07 ลองซ้ำ 3 ครั้ง | Must | FR-04, FR-05 | BR-G5 | NFR-03 |
| US-08 หมวกนิรภัย | Must | FR-06 | BR-R1 | NFR-02 |
| US-09 หน้ากาก | Must | FR-06 | BR-R2 | — |
| US-10 เสื้อสะท้อนแสง | Must | FR-06 | BR-R3 | — |
| US-11 จำนวนคน 0 / ≥ 16 | Must | FR-06 | BR-R4 | — |
| US-12 ลำดับสถานะ | Must | FR-06 | BR-G7 | — |
| US-13 ดูผลไซต์ตัวเอง | Must | FR-07, FR-12 | BR-G12 | NFR-09 |
| US-14 แก้ผลพร้อมเหตุผล | Must | FR-08, FR-12 | BR-G8, BR-G12 | NFR-07 |
| US-15 รายงานรายวันและสีแดง | Must | FR-09 | BR-G9, BR-G10 | NFR-09 |
| US-16 CSV | Must | FR-10 | BR-G11 | — |
| US-17 หน้าสถานะระบบ | Must | FR-11, FR-12, FR-13 | BR-G12 | NFR-04 |
| US-18 รู้ผลเกือบทันที | Should | FR-17 | — | NFR-01, NFR-05 |
| US-19 โมเดลแม่นพอ | Should | FR-16 | BR-R1 | NFR-02, NFR-08 |
| US-20 API key และ GPU 2 ใบ | Should | FR-04, FR-17 | BR-G5 | NFR-03, NFR-06 |
| US-21 แสดง P · NH · NM · NV | Could | FR-06, FR-07 | BR-R1–R4 | — |

**Requirement ที่ไม่ได้มาจาก User Story โดยตรง** (มาจากข้อกำหนดการตรวจของโจทย์กลาง): FR-14 โหมดจำลองและ API ทดสอบ · FR-15 `BUG_MODE`
