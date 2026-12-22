# Test Plan · SiteGate (Track A, Problem 7)

**ผู้เขียน: Codex (OpenAI) — บัญชี cyolo1**

## ขอบเขตและวิธีทดสอบ

- **In scope:** เว็บโหมดจำลอง, authentication/role, upload, mock inference, status rules R1–R4, queue/dispatcher/retry, results, override, daily report/CSV, telemetry, health/build stamp และข้อกำหนดเชื่อมต่อ/โมเดลที่ตรวจจาก artifact ตาม FR/NFR.
- **Out of scope ของรอบเว็บจำลอง:** พิสูจน์คุณภาพ hidden set 82 ภาพและ benchmark บน GPU จริง; มี TC ตรวจ artifact/รายงานแยกไว้
- **Environment:** `AI_MODE=mock`, เว็บ `http://127.0.0.1:3430`, `MOCK_DELAY_MS=200`; reset ผ่าน `POST /api/test/reset` (`X-Test-Key: hw-test-key`); ใช้บัญชีและ fixture ใน `TEST-DATA.md`. API สำหรับ AI อยู่หลัง NGINX `:8080`.
- **การสังเกต:** DOM `data-testid`/`data-*`, HTTP status/headers, CSV, NGINX log และ artifacts ที่ระบุในกรณี; สถานะสุดท้ายรอไม่เกิน 60 วินาทีตามข้อกำหนดชุดจำลอง.
- **Risks:** งาน async ทำให้ผลไม่คงที่; test suite รวมหลาย TC ใน test เดียว; การทดสอบ 200 queue ใช้เวลานาน; mock ไม่แทนความแม่นของ GPU; ระวังข้อมูลข้ามไซต์/การคำนวณวันที่ไทย.

## Exit Criteria

1. 100% ของ Test Case ระดับ Must ผ่าน (69 จาก 69 ข้อ)
2. 0 ข้อบกพร่อง Critical หรือ High ยังเปิดอยู่
3. ผ่านอย่างน้อย 95% ของ Test Case ทั้งหมด (≥ 71 จาก 74 ข้อ)
4. เว็บ `/api/health` ตอบ HTTP 200 และ `{"status":"ok"}` ภายใน 600 วินาที; ชุดปกติ 30 ภาพได้สถานะสุดท้ายครบภายใน 60 วินาที
5. เมื่อรายงาน SLO: p95 `latency_ms` ≤ 500 ms และ error rate < 1%; คุณภาพ hidden set ต้อง `f1_no_hardhat` ≥ 0.800 และ trained-baseline ≥ 0.050 (เกณฑ์ข้อโจทย์ ไม่ใช่เงื่อนไข mock)
6. ทั้ง 18 ข้อที่ติด **[MINIMUM]** ผ่าน 18/18 เมื่อ `BUG_MODE=0` *(เพิ่มตาม PR-05)*

**นิยามระดับ (เพิ่มตาม PR-05):** **Must** = ทุก TC ที่ trace ไป US-01..US-17 หรือ FR-01..FR-15 (69 ข้อ) · **Should** = TC-SYS-3, TC-SYS-4, TC-SYS-5, TC-MODEL-1, TC-SLO-1 (5 ข้อ ผูกกับ US-18..US-20 / FR-16..FR-17)

## Test Cases

ทุกกรณีเริ่ม reset state และ login ตาม precondition เว้นแต่ระบุไว้; รายการที่มี **[MINIMUM]** คือขั้นต่ำครบทุกข้อจาก `07_sitegate.md` §9 (18 กรณี).

### TC-R1-1 · [MINIMUM] — R1 หมวก: NH=0

- **FR/BR/US:** FR-06 / BR-R1 / US-08
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p5_nh0_nm0_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=OK`; count P=5,NH=0
- **Automation (spec test name):** `TC-R1-1 p5_nh0_nm0_nv0.jpg => OK`

### TC-R1-2 · [MINIMUM] — R1 หมวก: NH=1

- **FR/BR/US:** FR-06 / BR-R1 / US-08
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p5_nh1_nm0_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=ALERT`; NH=1
- **Automation (spec test name):** `TC-R1-2 p5_nh1_nm0_nv0.jpg => ALERT`

### TC-R1-3 · [MINIMUM] — R1 หมวก: NH=2

- **FR/BR/US:** FR-06 / BR-R1 / US-08
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p5_nh2_nm0_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=ALERT`; NH=2
- **Automation (spec test name):** `TC-R1-3 p5_nh2_nm0_nv0.jpg => ALERT`

### TC-R2-1 · [MINIMUM] — R2 หน้ากาก: NM=0

- **FR/BR/US:** FR-06 / BR-R2 / US-09
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p5_nh0_nm0_nv0_r2.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=OK`; NM=0
- **Automation (spec test name):** `TC-R2-1 p5_nh0_nm0_nv0_r2.jpg => OK`

### TC-R2-2 · [MINIMUM] — R2 หน้ากาก: NM=1

- **FR/BR/US:** FR-06 / BR-R2 / US-09
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p5_nh0_nm1_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=WARN`; NM=1
- **Automation (spec test name):** `TC-R2-2 p5_nh0_nm1_nv0.jpg => WARN`

### TC-R2-3 · [MINIMUM] — R2 หน้ากาก: NM=2

- **FR/BR/US:** FR-06 / BR-R2 / US-09
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p5_nh0_nm2_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=ALERT`; NM=2
- **Automation (spec test name):** `TC-R2-3 p5_nh0_nm2_nv0.jpg => ALERT`

### TC-R2-4 · [MINIMUM] — R2 หน้ากาก: NM=3

- **FR/BR/US:** FR-06 / BR-R2 / US-09
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p5_nh0_nm3_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=ALERT`; NM=3
- **Automation (spec test name):** `TC-R2-4 p5_nh0_nm3_nv0.jpg => ALERT`

### TC-R3-1 · [MINIMUM] — R3 เสื้อ: NV/P=25%

- **FR/BR/US:** FR-06 / BR-R3 / US-10
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p4_nh0_nm0_nv1.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=WARN`
- **Automation (spec test name):** `TC-R3-1 p4_nh0_nm0_nv1.jpg => WARN`

### TC-R3-2 · [MINIMUM] — R3 เสื้อ: NV/P=50%

- **FR/BR/US:** FR-06 / BR-R3 / US-10
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p4_nh0_nm0_nv2.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=WARN` ที่ขอบเท่ากับ 50%
- **Automation (spec test name):** `TC-R3-2 p4_nh0_nm0_nv2.jpg => WARN`

### TC-R3-3 · [MINIMUM] — R3 เสื้อ: NV/P=75%

- **FR/BR/US:** FR-06 / BR-R3 / US-10
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p4_nh0_nm0_nv3.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=ALERT`
- **Automation (spec test name):** `TC-R3-3 p4_nh0_nm0_nv3.jpg => ALERT`

### TC-R3-4 — R3 เสื้อ: NV=0 (เส้น NV=1 ด้านต่ำ · เสริม) *(เพิ่มตาม PR-14)*

- **FR/BR/US:** FR-06 / BR-R3 / US-10
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p4_nh0_nm0_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=OK` (NV=0 ไม่เข้า R3)
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่มใน ruleCases: ['TC-R3-4','p4_nh0_nm0_nv0.jpg','OK'])`

### TC-R4-1 · [MINIMUM] — R4 จำนวนคน: P=0

- **FR/BR/US:** FR-06 / BR-R4 / US-11
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p0_nh0_nm0_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=INVALID`
- **Automation (spec test name):** `TC-R4-1 p0_nh0_nm0_nv0.jpg => INVALID`

### TC-R4-2 · [MINIMUM] — R4 จำนวนคน: P=1

- **FR/BR/US:** FR-06 / BR-R4 / US-11
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p1_nh0_nm0_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=OK`
- **Automation (spec test name):** `TC-R4-2 p1_nh0_nm0_nv0.jpg => OK`

### TC-R4-3 · [MINIMUM] — R4 จำนวนคน: P=2

- **FR/BR/US:** FR-06 / BR-R4 / US-11
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p2_nh0_nm0_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=OK`
- **Automation (spec test name):** `TC-R4-3 p2_nh0_nm0_nv0.jpg => OK`

### TC-R4-4 · [MINIMUM] — R4 จำนวนคน: P=15

- **FR/BR/US:** FR-06 / BR-R4 / US-11
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p15_nh0_nm0_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=OK`
- **Automation (spec test name):** `TC-R4-4 p15_nh0_nm0_nv0.jpg => OK`

### TC-R4-5 · [MINIMUM] — R4 จำนวนคน: P=16

- **FR/BR/US:** FR-06 / BR-R4 / US-11
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p16_nh0_nm0_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=INVALID`
- **Automation (spec test name):** `TC-R4-5 p16_nh0_nm0_nv0.jpg => INVALID`

### TC-R4-6 · [MINIMUM] — R4 จำนวนคน: P=17

- **FR/BR/US:** FR-06 / BR-R4 / US-11
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p17_nh0_nm0_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=INVALID`
- **Automation (spec test name):** `TC-R4-6 p17_nh0_nm0_nv0.jpg => INVALID`

### TC-PRI-1 · [MINIMUM] — G7 precedence: INVALID เหนือ ALERT

- **FR/BR/US:** FR-06 / BR-G7 / US-12
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p16_nh1_nm0_nv0.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=INVALID` แม้ NH≥1
- **Automation (spec test name):** `TC-PRI-1 p16_nh1_nm0_nv0.jpg => INVALID`

### TC-MOCK-1 · [MINIMUM] — ชื่อไฟล์ mock ที่ไม่ตรงรูปแบบ

- **FR/BR/US:** FR-14 / — / —
- **Preconditions:** ล็อกอิน staff1; mock พร้อม
- **Data:** gate.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** fallback P=3,NH=NM=NV=0; `data-status=OK`
- **Automation (spec test name):** `TC-MOCK-1 gate.jpg => OK`

### TC-MOCK-2 — ชื่อไฟล์ mock มีข้อความต่อท้าย + R3 เท่ากับเส้นที่ P=6 *(เพิ่มตาม PR-14)*

- **FR/BR/US:** FR-14, FR-06 / BR-R3, BR-G7 / US-10
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p6_nh0_nm1_nv3_a.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** แถว `data-item="p6_nh0_nm1_nv3_a.jpg"` มี `data-status=WARN` (parse ได้ P=6, NM=1, NV=3 · R3: 3×100=300 ≤ 50×6=300 → WARN · R2 NM=1 → WARN) · ถ้าได้ `OK` แปลว่า parse ส่วนต่อท้ายไม่ได้แล้วตกไปค่าตั้งต้น = ไม่ผ่าน
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่มใน ruleCases: ['TC-MOCK-2','p6_nh0_nm1_nv3_a.jpg','WARN'])`

### TC-G1-1 — ชุดปกติว่าง

- **FR/BR/US:** FR-02, FR-03 / BR-G1 / US-02
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** 0 ภาพ
- **Steps:** กดส่งชุดว่าง
- **Expected:** `POST /api/submit` ตอบ HTTP 400; แสดง `submit-error`; `result-row` = 0 แถว
- **Automation (spec test name):** `TC-G1-1 empty normal batch is rejected atomically`

### TC-G1-2 — ชุดปกติ 1 ภาพ

- **FR/BR/US:** FR-02, FR-03 / BR-G1 / US-02
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** 1 JPEG ถูกต้อง
- **Steps:** ส่งชุด
- **Expected:** สร้าง result-row 1 แถว
- **Automation (spec test name):** `TC-G1-2 normal batch of one is accepted`

### TC-G1-3 — ชุดปกติ 29 ภาพ

- **FR/BR/US:** FR-02, FR-03 / BR-G1 / US-02
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** 29 JPEG
- **Steps:** ส่งชุด
- **Expected:** รับ 29 แถวและสถานะจบครบ ≤60 วินาที
- **Automation (spec test name):** `TC-G1-3 normal batch of 29 is accepted`

### TC-G1-4 — ชุดปกติ 30 ภาพ

- **FR/BR/US:** FR-02, FR-03 / BR-G1 / US-02
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** 30 JPEG
- **Steps:** ส่งชุด
- **Expected:** รับ 30 แถวและสถานะจบครบ ≤60 วินาที
- **Automation (spec test name):** `TC-G1-4 normal batch of 30 is accepted`

### TC-G1-5 — ชุดปกติ 31 ภาพปฏิเสธทั้งชุด

- **FR/BR/US:** FR-02, FR-03 / BR-G1 / US-02
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** 31 JPEG
- **Steps:** ส่งชุด
- **Expected:** HTTP 400; `submit-error`; `result-row` = 0 แถว (ไม่บันทึกรายการใดทั้ง 31)
- **Automation (spec test name):** `TC-G1-5 normal batch of 31 is rejected atomically`

### TC-G1-6 — ชุดปกติ 2 ภาพ (เส้น 1 ด้านสูงกว่า) *(เพิ่มตาม PR-13)*

- **FR/BR/US:** FR-02, FR-03 / BR-G1 / US-02
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p5_nh0_nm0_nv0_a.jpg, p5_nh0_nm0_nv0_b.jpg
- **Steps:** ส่งชุด
- **Expected:** รับ; `result-row` 2 แถว `data-urgent=false` ได้สถานะสุดท้าย `OK` ทั้งคู่
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-G2-1 — JPEG ต่ำกว่าขีดจำกัด 1 ไบต์

- **FR/BR/US:** FR-02 / BR-G2 / US-03
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** 5,242,879 bytes JPEG
- **Steps:** ส่งชุด
- **Expected:** รับ 1 แถว
- **Automation (spec test name):** `TC-G2-1 JPEG one byte below 5 MiB is accepted`

### TC-G2-2 — JPEG เท่าขีดจำกัด

- **FR/BR/US:** FR-02 / BR-G2 / US-03
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** 5,242,880 bytes JPEG
- **Steps:** ส่งชุด
- **Expected:** รับ 1 แถว
- **Automation (spec test name):** `TC-G2-2 JPEG exactly 5 MiB is accepted`

### TC-G2-3 — เกินขนาด 1 ไบต์ปฏิเสธ atomic

- **FR/BR/US:** FR-02 / BR-G2 / US-03
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** 5,242,881 bytes + JPEG ปกติ
- **Steps:** ส่งทั้งคู่
- **Expected:** HTTP 400; `submit-error`; `result-row` = 0 แถว (ไฟล์ปกติในชุดเดียวกันก็ไม่ถูกบันทึก)
- **Automation (spec test name):** `TC-G2-3 JPEG one byte over 5 MiB rejects the whole batch`

### TC-G2-4 — รับ PNG

- **FR/BR/US:** FR-02 / BR-G2 / US-03
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** PNG 640x640
- **Steps:** ส่งชุด
- **Expected:** รับ 1 แถว
- **Automation (spec test name):** `TC-G2-4 a PNG image is accepted`

### TC-G2-5 — ไฟล์ไม่ใช่ภาพปฏิเสธ atomic

- **FR/BR/US:** FR-02 / BR-G2 / US-03
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** ข้อความปลอมเป็น JPG + JPG ถูกต้อง 2 ไฟล์
- **Steps:** ส่งชุด
- **Expected:** HTTP 400; `submit-error`; `result-row` = 0 แถว (JPG ถูกต้อง 2 ไฟล์ก็ไม่ถูกบันทึก)
- **Automation (spec test name):** `TC-G2-5 a non-image file rejects the whole batch`

### TC-G3-1 — ชุดด่วน 4 ภาพ

- **FR/BR/US:** FR-02, FR-03 / BR-G3 / US-04
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** 4 JPEG; urgent checked
- **Steps:** ส่งชุด
- **Expected:** รับครบ; ทุกแถว `data-urgent=true`
- **Automation (spec test name):** `TC-G3-1 urgent batch of 4 is accepted and marked urgent`

### TC-G3-2 — ชุดด่วน 5 ภาพ

- **FR/BR/US:** FR-02, FR-03 / BR-G3 / US-04
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** 5 JPEG; urgent checked
- **Steps:** ส่งชุด
- **Expected:** รับครบ; ทุกแถว `data-urgent=true`
- **Automation (spec test name):** `TC-G3-2 urgent batch of 5 is accepted and marked urgent`

### TC-G3-3 — ชุดด่วน 6 ภาพปฏิเสธ

- **FR/BR/US:** FR-02, FR-03 / BR-G3 / US-04
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** 6 JPEG; urgent checked
- **Steps:** ส่งชุด
- **Expected:** HTTP 400; `submit-error`; `result-row` = 0 แถว
- **Automation (spec test name):** `TC-G3-3 urgent batch of six is rejected atomically`

### TC-G4-1 — Dispatcher เส้น 4 : 1 ขณะมีปกติรอ *(แก้ตาม PR-01)*

- **FR/BR/US:** FR-04, FR-07 / BR-G4 / US-05
- **Preconditions:** ล็อกอิน staff1; reset; `POST /api/test/dispatcher {"paused":true}`
- **Data:** ชุดปกติ 10 ไฟล์ `p5_nh0_nm0_nv0_n01..n10.jpg` → ชุดด่วน 5 ไฟล์ `_u01..u05` → ชุดด่วน 5 ไฟล์ `_u06..u10`
- **Steps:** ส่งตามลำดับ → `paused=false` → รอจนทุกแถวมี `data-seq`
- **Expected:** `data-seq` 1–4 = u01..u04 · 5 = n01 · 6–9 = u05..u08 · 10 = n02 · 11–12 = u09..u10 · 13–20 = n03..n10 · ด่วนติดกัน 3 (seq 3) → seq 4 ยังเป็นด่วน · ด่วนติดกัน 4 → รายการถัดไปเป็นปกติ · ไม่มีด่วนติดกัน 5 ขณะมีปกติรอ · ด่วนครบ 10 ก่อนปกติรายการที่ 3
- **Automation (spec test name):** `TC-G4-1 dispatcher serves urgent work before normal work after resume` — **ครอบคลุมบางส่วน**: spec ปัจจุบันใช้ปกติ 2 + ด่วน 2 ตรวจได้แค่ seq 1–4 ไม่ถึงเส้น 4 ต้องเปลี่ยนข้อมูลเป็นชุดนี้

### TC-G4-2 — ไม่มีปกติรอ → ด่วนติดกันเกิน 4 ได้ *(เพิ่มตาม PR-01)*

- **FR/BR/US:** FR-04 / BR-G4 / US-05
- **Preconditions:** ล็อกอิน staff1; reset; `paused=true`
- **Data:** ชุดด่วน 5 ไฟล์ `p5_nh0_nm0_nv0_v1..v5.jpg` + ชุดด่วน 1 ไฟล์ `_v6` (ไม่มีชุดปกติ)
- **Steps:** ส่งทั้งสองชุด → `paused=false` → รอ `data-seq` ครบ
- **Expected:** `data-seq` 1–6 = v1..v6 ตามลำดับรับ ทุกแถว `data-urgent=true` (ด่วนติดกัน 6 ได้เพราะไม่มีปกติรอ)
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-G5-1 — retry และขีดจำกัด 3 ครั้ง

- **FR/BR/US:** FR-05, FR-07 / BR-G5 / US-07
- **Preconditions:** mock พร้อม; reset
- **Data:** ok, fail2, poison
- **Steps:** ส่งชุดและตรวจ attempts
- **Expected:** OK/1, OK/3, ERROR/3; ไม่มีครั้งที่ 4
- **Automation (spec test name):** `TC-G5-1 mock retries fail2 twice and poison only three times`

### TC-G5-2 — ส่งรายการ poison ใหม่หลังได้ ERROR *(เพิ่มตาม PR-15)*

- **FR/BR/US:** FR-05 / BR-G5 / US-07
- **Preconditions:** ต่อจาก TC-G5-1 (มีแถว poison `ERROR` `data-attempts=3`)
- **Data:** p5_nh0_nm0_nv0_poison.jpg (ส่งซ้ำเป็นชุดใหม่)
- **Steps:** ส่งชุดใหม่และรอสถานะสุดท้าย
- **Expected:** มีแถว `data-item="p5_nh0_nm0_nv0_poison.jpg"` 2 แถว · แถวใหม่ `data-status=ERROR` `data-attempts=3` (เริ่มนับใหม่ ไม่ใช่ 4+) · แถวเดิมไม่เปลี่ยน · `nginx_access.log` มี `/predict` ของรายการใหม่ 3 บรรทัด
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-G6-1 — คิวปกติ P+n=199 รับ *(แยกตาม PR-02)*

- **FR/BR/US:** FR-02, FR-11 / BR-G6 / US-06
- **Preconditions:** reset; `paused=true`; ส่งชุดปกติ 30×5 + 20 = 170 รายการ (สลับ staff1/staff2)
- **Data:** ชุดปกติ n=29
- **Steps:** ส่งชุด; admin1 เปิด `/telemetry`
- **Expected:** รับ (ไม่มี `submit-error`); `telemetry-pending` = 199
- **Automation (spec test name):** ไม่มีจุดนี้ใน tc.spec.js (spec ปัจจุบันไปถึง 180 แล้วส่ง 20 → ข้าม 199) — เสนอเพิ่ม

### TC-G6-2 — คิวปกติ P+n=200 รับ *(แยกตาม PR-02)*

- **FR/BR/US:** FR-02, FR-11 / BR-G6 / US-06
- **Preconditions:** ต่อจาก TC-G6-1 (P=199)
- **Data:** ชุดปกติ n=1
- **Steps:** ส่งชุด; อ่าน telemetry
- **Expected:** รับ; `telemetry-pending` = 200
- **Automation (spec test name):** `TC-G6-1 to TC-G6-3 queue cap accepts 200 pending items then rejects item 201` (ส่วน 180+20=200)

### TC-G6-3 — คิวปกติ P+n=201 → 429 *(แยกตาม PR-02)*

- **FR/BR/US:** FR-02, FR-11 / BR-G6 / US-06
- **Preconditions:** ต่อจาก TC-G6-2 (P=200)
- **Data:** ชุดปกติ n=1 ผ่าน UI และ `POST /api/submit`
- **Steps:** ส่งชุด; อ่าน response และ telemetry
- **Expected:** HTTP 429; header `Retry-After: 60`; แสดง `submit-error`; `telemetry-pending` ยัง 200; ไม่มีแถวใหม่
- **Automation (spec test name):** `TC-G6-1 to TC-G6-3 queue cap accepts 200 pending items then rejects item 201`

### TC-G6-4 — สูตร Retry-After ที่เส้น 8 (208/209/217) *(เพิ่มตาม PR-02)*

- **FR/BR/US:** FR-02 / BR-G6 / US-06
- **Preconditions:** ต่อจาก TC-G6-2 (P=200)
- **Data:** `POST /api/submit` ชุดปกติ n=8, 9, 17 แยกกันทีละชุด
- **Steps:** ส่งทีละชุดและอ่าน header
- **Expected:** P+n=208 → 429 `Retry-After: 60` · 209 → 429 `Retry-After: 120` · 217 → 429 `Retry-After: 180` (= max(60, ⌈(P+n−200)÷8⌉×60)); `telemetry-pending` ยัง 200
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-G6-5 — ชุดด่วนไม่ถูกนับและไม่ถูกปฏิเสธด้วย G6 *(เพิ่มตาม PR-02)*

- **FR/BR/US:** FR-02, FR-11 / BR-G6, BR-G3 / US-06
- **Preconditions:** ต่อจาก TC-G6-2 (P=200)
- **Data:** ชุดด่วน 5 ไฟล์ `p5_nh0_nm0_nv0_w1..w5.jpg`
- **Steps:** ติ๊ก `submit-urgent` แล้วส่ง; อ่าน telemetry
- **Expected:** รับ (HTTP ไม่ใช่ 429); 5 แถว `data-urgent=true`; `telemetry-pending` ยัง 200
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-G7-1 — G7: R2 WARN + R3 ALERT → ALERT *(แยกตาม PR-07)*

- **FR/BR/US:** FR-06 / BR-G7 / US-12
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p5_nh0_nm1_nv3.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=ALERT` (R3: 300 > 250)
- **Automation (spec test name):** `TC-G7-1 to TC-G7-3 precedence gives INVALID, ALERT and WARN`

### TC-G7-2 — G7: R2 WARN + R3 WARN → WARN *(แยกตาม PR-07)*

- **FR/BR/US:** FR-06 / BR-G7 / US-12
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p5_nh0_nm1_nv1.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=WARN` (R3: 100 ≤ 250)
- **Automation (spec test name):** `TC-G7-1 to TC-G7-3 precedence gives INVALID, ALERT and WARN`

### TC-G7-3 — G7: R4 INVALID (P=0) + R3 → INVALID *(แยกตาม PR-07)*

- **FR/BR/US:** FR-06 / BR-G7, BR-R4 / US-12
- **Preconditions:** ล็อกอิน staff1; reset
- **Data:** p0_nh0_nm0_nv1.jpg
- **Steps:** ส่งภาพและเปิดแถวผล
- **Expected:** `data-status=INVALID`
- **Automation (spec test name):** `TC-G7-1 to TC-G7-3 precedence gives INVALID, ALERT and WARN`

### TC-G8-1 — override ปฏิเสธเหตุผล 9 ตัวอักษร

- **FR/BR/US:** FR-08 / BR-G8 / US-14
- **Preconditions:** reviewer1; item WARN
- **Data:** รายการ `p5_nh0_nm1_nv0_g8.jpg` (WARN) · เลือก `OK` · reason `123456789` (9 code points)
- **Steps:** เปิด override; submit
- **Expected:** `override-error` แสดง; `data-status=WARN`; ไม่มีแถวใน `overrides`
- **Automation (spec test name):** `TC-G8-1 to TC-G8-3 reviewer override enforces trimmed 10 character reason`

### TC-G8-2 — override รับเหตุผล trim แล้ว 10 ตัว

- **FR/BR/US:** FR-08 / BR-G8 / US-14
- **Preconditions:** reviewer1; item WARN
- **Data:** `  1234567890  ` (หลัง trim = 10 code points)
- **Steps:** submit เปลี่ยนเป็น OK
- **Expected:** `data-status=OK`, `data-original-status=WARN`
- **Automation (spec test name):** `TC-G8-1 to TC-G8-3 reviewer override enforces trimmed 10 character reason`

### TC-G8-3 — override รับเหตุผล 11 ตัวอักษร *(เพิ่มตาม PR-06)*

- **FR/BR/US:** FR-08 / BR-G8 / US-14
- **Preconditions:** reviewer1; reset; รายการใหม่ `p5_nh0_nm1_nv0_g8b.jpg` = WARN
- **Data:** เลือก `ALERT` · reason `12345678901` (11 code points)
- **Steps:** เปิด override; submit
- **Expected:** ไม่มี `override-error`; `data-status=ALERT`; `data-original-status=WARN`
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-G8-4 — ผู้ส่งงานและผู้ดูแลระบบแก้ผลไม่ได้ *(เพิ่มตาม PR-06)*

- **FR/BR/US:** FR-08, FR-12 / BR-G8, BR-G12 / US-14
- **Preconditions:** reset; staff1 ส่ง `p5_nh0_nm1_nv0_g8c.jpg` (WARN)
- **Data:** staff1 และ admin1
- **Steps:** เปิด `/results` ด้วยแต่ละบัญชี; ส่งคำขอแก้ผลตรง (endpoint/server action ที่ `override-submit` เรียก) ด้วย session ของแต่ละบัญชี
- **Expected:** ไม่มี `override-open` ในหน้า; คำขอแก้ผลตรงได้ HTTP 403 (หรือพากลับ `/login`); `data-status` ยัง WARN
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-G9-1 — รายงานไม่นับ INVALID/ERROR ในอัตรา

- **FR/BR/US:** FR-09 / BR-G9 / US-15
- **Preconditions:** reviewer1; reset
- **Data:** 9 OK + 1 WARN + 1 INVALID + 1 ERROR
- **Steps:** เปิด report วันนี้ Bangkok
- **Expected:** `report-row[data-unit=U1]`: `data-ok-rate=90.0` · `data-alert=none` · `data-total=12` · `data-n-ok=9` · `data-n-warn=1` · `data-n-invalid=1` · `data-n-error=1`
- **Automation (spec test name):** `TC-G9-1 report excludes INVALID and ERROR from OK rate and exports CSV`

### TC-G9-2 — อัตราปกติเปลี่ยนตามการแก้ผล *(เพิ่มตาม PR-03)*

- **FR/BR/US:** FR-09, FR-08 / BR-G9, BR-G10 / US-15
- **Preconditions:** ต่อจาก TC-G9-1
- **Data:** reviewer1 แก้ OK 1 รายการ → WARN (reason ≥10)
- **Steps:** แก้ผล แล้วเปิด `/report`
- **Expected:** `data-ok-rate=80.0` · `data-alert=red` · `data-total=12` · `data-n-ok=8` · `data-n-warn=2`
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-G9-3 — ตัวหาร D=0 → NA *(เพิ่มตาม PR-03)*

- **FR/BR/US:** FR-09 / BR-G9, BR-G10 / US-15
- **Preconditions:** reviewer1; reset
- **Data:** staff1 ส่ง `p0_nh0_nm0_nv0_x.jpg` (INVALID) + `p5_nh0_nm0_nv0_poison.jpg` (ERROR)
- **Steps:** รอสถานะสุดท้าย แล้วเปิด `/report`
- **Expected:** `data-ok-rate=NA` · `data-alert=none` · `data-total=2`
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-G9-4 — การปัดครึ่งขึ้นที่ 89.94 / 89.95 / 89.96 *(เพิ่มตาม PR-03)*

- **FR/BR/US:** FR-09 / BR-G9, BR-G10 / US-15
- **Preconditions:** unit test ของ `web/lib/rules.ts` (ค่า 89.95% ต้องใช้ D เป็นพหุคูณของ 2000 จึงสร้างผ่านเว็บไม่ได้ในเวลาจำกัด)
- **Data:** OK/D = 17988/20000 · 1799/2000 · 17992/20000
- **Steps:** เรียกฟังก์ชันคิด ok_rate และ alert
- **Expected:** `89.9` + `red` · `90.0` + `none` · `90.0` + `none`
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่มเป็น unit test)`

### TC-G9-5 — วันรายงานตาม Asia/Bangkok *(เพิ่มตาม PR-03)*

- **FR/BR/US:** FR-09 / BR-G9 / US-15
- **Preconditions:** reviewer1; reset; staff1 ส่ง 1 ภาพ OK วันนี้
- **Data:** วันที่คาด = `new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'})`
- **Steps:** เปิด `/report`; อ่าน `report-date`; เปลี่ยนเป็นวันก่อนหน้า
- **Expected:** `report-date` = วันที่ตาม Asia/Bangkok และ U1 `data-total=1`; วันก่อนหน้า U1 `data-total=0`
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-G10-1 — เส้นแดง: 89.9 → red *(แยกตาม PR-04)*

- **FR/BR/US:** FR-09 / BR-G10 / US-15
- **Preconditions:** reviewer1; reset
- **Data:** 62 OK + 7 WARN ส่งเป็น 3 ชุด ≤ 30 ภาพ (30 OK · 30 OK · 2 OK + 7 WARN) · 62÷69 = 89.855%
- **Steps:** รอสถานะสุดท้ายครบ 69 แล้วเปิด `/report`
- **Expected:** U1 `data-ok-rate=89.9` · `data-alert=red` · `data-total=69`
- **Automation (spec test name):** `TC-G10-1 to TC-G10-3 report rate and red threshold at 89.9, 90.0, 90.1` — **สคริปต์ผิด**: spec ส่ง 69 ไฟล์ในชุดเดียว ซึ่งถูก G1 ปฏิเสธ (>30) ต้องแบ่งชุด

### TC-G10-2 — เส้นแดง: 90.0 → none *(แยกตาม PR-04)*

- **FR/BR/US:** FR-09 / BR-G10 / US-15
- **Preconditions:** reviewer1; reset
- **Data:** 9 OK + 1 WARN (1 ชุด) · D=10
- **Steps:** รอสถานะสุดท้ายแล้วเปิด `/report`
- **Expected:** U1 `data-ok-rate=90.0` · `data-alert=none`
- **Automation (spec test name):** ไม่มีใน tc.spec.js ที่ assert `data-alert` (TC-G9-1 ตรวจแค่ ok-rate) — เสนอเพิ่ม

### TC-G10-3 — เส้นแดง: 90.1 → none *(แยกตาม PR-04)*

- **FR/BR/US:** FR-09 / BR-G10 / US-15
- **Preconditions:** reviewer1; reset
- **Data:** 64 OK + 7 WARN ส่งเป็น 3 ชุด (30 OK · 30 OK · 4 OK + 7 WARN) · 64÷71 = 90.141%
- **Steps:** รอสถานะสุดท้ายแล้วเปิด `/report`
- **Expected:** U1 `data-ok-rate=90.1` · `data-alert=none` · `data-total=71`
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-G11-1 — CSV schema และค่าตรงแถว

- **FR/BR/US:** FR-10 / BR-G11 / US-16
- **Preconditions:** reviewer1; report มีข้อมูล
- **Data:** 1 OK
- **Steps:** ดาวน์โหลด CSV ตรวจ header และ U1
- **Expected:** บรรทัดแรก = `date,unit,total,ok,warn,alert,invalid,error,ok_rate`; แถว U1 = `<วันนี้ Asia/Bangkok>,U1,1,1,0,0,0,0,100.0` เท่ากับ `data-total` `data-n-*` `data-ok-rate` ของ `report-row[data-unit=U1]`
- **Automation (spec test name):** `TC-G11-1 CSV header and U1 report row match the displayed report`

### TC-G12-1 — แยกผลข้ามไซต์

- **FR/BR/US:** FR-07, FR-12 / BR-G12 / US-13
- **Preconditions:** staff1 ส่ง U1 แล้ว login staff2
- **Data:** หนึ่งรายการ U1
- **Steps:** เปิด /results ด้วย staff2
- **Expected:** ไม่มีแถว data-unit=U1
- **Automation (spec test name):** `TC-G12-1 staff2 cannot see staff1 U1 results`

### TC-G12-2 — staff1 เปิด /telemetry ไม่ได้ *(แยกตาม PR-08)*

- **FR/BR/US:** FR-11, FR-12 / BR-G12 / US-17
- **Preconditions:** reset; ล็อกอิน staff1
- **Data:** `GET /telemetry`
- **Steps:** เปิดหน้า
- **Expected:** URL เป็น `/login` หรือ HTTP 403; ไม่มี `telemetry-pending` ในหน้า
- **Automation (spec test name):** `TC-G12-2 to TC-G12-4 role guards staff, admin and reviewer pages` — **assert อ่อน**: regex `/(login|telemetry)/` ผ่านแม้ staff1 เข้าได้ ต้องตรวจว่าไม่มี `telemetry-pending`

### TC-G12-3 — admin1 ส่งงานและแก้ผลไม่ได้ *(แยกตาม PR-08)*

- **FR/BR/US:** FR-01, FR-08, FR-12 / BR-G12 / US-14, US-17
- **Preconditions:** reset; มีรายการ U1 1 แถว; ล็อกอิน admin1
- **Data:** `/submit`, `POST /api/submit` 1 JPEG, `/results`
- **Steps:** เปิดหน้าและเรียก API
- **Expected:** `/submit` → `/login` หรือ 403; `POST /api/submit` → HTTP 403 และไม่มีแถวใหม่; ไม่มี `override-open`
- **Automation (spec test name):** `TC-G12-2 to TC-G12-4 role guards staff, admin and reviewer pages` — **assert อ่อน**: regex `/(login|submit)/` ผ่านแม้ admin1 เข้า /submit ได้; ไม่ตรวจ API

### TC-G12-4 — reviewer1 เห็นทุกไซต์และรายงาน *(แยกตาม PR-08)*

- **FR/BR/US:** FR-07, FR-09, FR-12 / BR-G12 / US-13, US-15
- **Preconditions:** reset; staff1 ส่ง 1 ภาพ (U1) และ staff2 ส่ง 1 ภาพ (U2); ล็อกอิน reviewer1
- **Data:** `/results`, `/report`
- **Steps:** เปิดหน้า
- **Expected:** `/results` มี `result-row` ทั้ง `data-unit=U1` และ `U2` และมี `override-open`; `/report` มี `report-row` U1 และ U2
- **Automation (spec test name):** `TC-G12-2 to TC-G12-4 role guards staff, admin and reviewer pages` — ตรวจแค่ URL ยังไม่ตรวจแถว U1/U2

### TC-AUTH-1 — ล็อกอิน role ทั้ง 4 และรหัสผิด

- **FR/BR/US:** FR-01, FR-12 / BR-G12 / US-01
- **Preconditions:** ระบบพร้อม; reset
- **Data:** staff1/staff2/reviewer1/admin1 และ wrong-pass
- **Steps:** ล็อกอินทีละบัญชี
- **Expected:** 4 บัญชีถูกเข้าได้; รหัสผิดแสดง login-error และไม่มี session
- **Automation (spec test name):** `ไม่มี test ชื่อนี้ใน tc.spec.js (เสนอเพิ่ม)`

### TC-RES-1 — หน้าผล ≥300 แถวไม่แบ่งหน้า ใหม่อยู่บน ครบ data-* *(เพิ่มตาม PR-09)*

- **FR/BR/US:** FR-07 / NFR-09 / US-13, US-21
- **Preconditions:** reset; staff1; dispatcher ทำงาน
- **Data:** 10 ชุด × 30 = 300 ภาพ `p5_nh0_nm0_nv0_r001..r300.jpg` (รอแต่ละชุดได้สถานะสุดท้ายก่อนส่งชุดถัดไป เพื่อไม่ชน G6)
- **Steps:** ส่งครบ แล้วเปิด `/results`
- **Expected:** `result-row` = 300 ในหน้าเดียว ไม่มีตัวแบ่งหน้า; แถวแรก `data-item` = r300 (ใหม่อยู่บน); ทุกแถวมี `data-item` `data-unit=U1` `data-urgent=false` `data-status=OK` `data-original-status=OK` `data-seq` `data-attempts=1` `data-upstream` `data-request-id` ไม่ว่าง และแสดง P·NH·NM·NV = 5·0·0·0
- **Automation (spec test name):** `ไม่มีใน tc.spec.js (เสนอเพิ่ม)`

### TC-SYS-1 — health และ build stamp

- **FR/BR/US:** FR-13 / — / US-17
- **Preconditions:** เปิด stack ใหม่
- **Data:** health endpoint, STUDENT_TAG, AI_MODE
- **Steps:** GET /api/health และอ่าน build-stamp
- **Expected:** HTTP 200 `{"status":"ok"}`; `build-stamp` มี `hw-9a-3j9y6x` · `mock` · short commit · เวลา UTC; health ตอบภายใน ≤600 วินาทีหลัง `docker compose up -d --build`
- **Automation (spec test name):** `ไม่มี test ชื่อนี้ใน tc.spec.js (เสนอเพิ่ม)`

### TC-SYS-2 — mock API test key และ fallback suffix

- **FR/BR/US:** FR-14 / — / —
- **Preconditions:** ENABLE_TEST_API=1; mock พร้อม
- **Data:** filename suffix, fallback, poison/fail2, key ผิด
- **Steps:** เรียก reset/dispatcher และส่งชื่อไฟล์ตาม data
- **Expected:** `POST /api/test/reset` + `X-Test-Key: hw-test-key` → 2xx; key ผิดหรือไม่มี header → HTTP 403; suffix ดู TC-MOCK-2; retry ดู TC-G5-1
- **Automation (spec test name):** `TC-MOCK-1 covers fallback only; ส่วน API ไม่มี test`

### TC-SYS-3 — API key สำหรับ upstream

- **FR/BR/US:** FR-04, FR-17 / — / US-20
- **Preconditions:** NGINX mock พร้อม
- **Data:** Authorization ถูก/ผิด
- **Steps:** เรียก upstream ผ่าน proxy
- **Expected:** key ผิดตอบ 401; dispatcher แนบ bearer key; ไม่บันทึก key ใน log
- **Automation (spec test name):** `ไม่มี test ชื่อนี้ใน tc.spec.js (เสนอเพิ่ม)`

### TC-SYS-4 — routing ไป upstream สองตัว

- **FR/BR/US:** FR-11, FR-17 / — / US-20
- **Preconditions:** mock-ai-0/1 พร้อม
- **Data:** batch 30
- **Steps:** ส่ง batch; ตรวจ upstream-row และ access log
- **Expected:** ทั้ง upstream มี data-count>0; log แสดงสอง upstream
- **Automation (spec test name):** `ไม่มี test ชื่อนี้ใน tc.spec.js (V15 ใช้ suite ผู้สอน)`

### TC-SYS-5 — mock failover เมื่อ upstream หยุด

- **FR/BR/US:** FR-05, FR-17 / BR-G5 / US-20
- **Preconditions:** หยุด mock-ai-1 และรอ 10 วินาที
- **Data:** 20 ภาพ
- **Steps:** ส่งชุดและรอจบ
- **Expected:** 20 สถานะสุดท้ายไม่ใช่ ERROR
- **Automation (spec test name):** `ไม่มี test ชื่อนี้ใน tc.spec.js (V16 ใช้ suite ผู้สอน)`

### TC-MODEL-1 — ข้อกำหนดเทรนและคุณภาพโมเดล

- **FR/BR/US:** FR-16 / — / US-19
- **Preconditions:** มี artifacts ฝึกและ hidden eval ที่ได้รับอนุญาต
- **Data:** 2,605 train; 114 validation; hidden 82
- **Steps:** ตรวจ config, split, baseline epoch 3, เวลา และ metrics
- **Expected:** ไม่ใช้ test/hidden train; ≥10 epochs; train ≤60 นาที; F1 ≥0.800 และ trained-baseline ≥0.050
- **Automation (spec test name):** `ตรวจ artifact/รายงาน (manual; ไม่ใช่ tc.spec.js)`

### TC-SLO-1 — Serving SLO ตามระดับโหลด

- **FR/BR/US:** FR-17 / — / US-18
- **Preconditions:** ระบบ GPU จริงและ loadgen พร้อม
- **Data:** ทุก c1/c2/c3 ตาม spec
- **Steps:** warm-up 10s; วัด 60s ต่อระดับผ่าน NGINX
- **Expected:** p95 latency_ms ≤500ms และ error rate <1% ทุกระดับ
- **Automation (spec test name):** `ผล serving (manual; ไม่ใช่ tc.spec.js)`

### TC-SEC-1 — ตรวจ secret และ test API access *(ปรับตาม PR-10)*

- **FR/BR/US:** FR-14 / NFR-06 / —
- **Preconditions:** repo และ config พร้อม
- **Data:** `git ls-files` ทุก branch; `.env.example`; `nginx.conf`
- **Steps:** สแกนไฟล์ที่ track หา key/token/password จริง และ `.env`/storage state; เรียก test API โดยไม่มี key
- **Expected:** ไม่พบ secret จริงหรือ `.env` ใน repository (มีได้เฉพาะ `.env.example`); `nginx.conf` ใช้ `<AI_API_KEY>`/include; test API ไม่มี key → 403
- **Automation (spec test name):** `review/config check; ไม่พบใน tc.spec.js`

### TC-BUG-1 — BUG_MODE=0 ถูกทั้งหมด · BUG_MODE=1 ผิดที่ค่าขอบ *(เพิ่มตาม PR-10)*

- **FR/BR/US:** FR-15 / BR-R1–R4, BR-G3–G6 / —
- **Preconditions:** เปิด stack ใหม่ด้วย `BUG_MODE=0` แล้ว `BUG_MODE=1` (ไม่เปิดดู BUGS-SECRET.md)
- **Data:** ชุด `tc.spec.js` ทั้งหมด
- **Steps:** รันทั้งชุดในแต่ละโหมด เก็บผลลง `test/evidence/bughunt/`
- **Expected:** `BUG_MODE=0`: TC-R*, TC-PRI-1, TC-MOCK-*, TC-G* ผ่าน 100%; `BUG_MODE=1`: มี TC ไม่ผ่านใน BR ที่ต่างกัน ≥ 1 กติกา (เป้า 3 จาก 3) และบันทึกรหัส TC ใน `BUG-HUNT.md`
- **Automation (spec test name):** `รันทั้งชุด tc.spec.js สองโหมด (D5)`

## Traceability Matrix

| Requirement | Test Case(s) |
|---|---|
| FR-01 | TC-G12-3, TC-AUTH-1 |
| FR-02 | TC-G1-1..TC-G1-6, TC-G2-1..TC-G2-5, TC-G3-1..TC-G3-3, TC-G6-1..TC-G6-5 |
| FR-03 | TC-G1-1..TC-G1-6, TC-G3-1..TC-G3-3 |
| FR-04 | TC-G4-1, TC-G4-2, TC-SYS-3 |
| FR-05 | TC-G5-1, TC-G5-2, TC-SYS-5 |
| FR-06 | TC-R1-1..TC-R1-3, TC-R2-1..TC-R2-4, TC-R3-1..TC-R3-4, TC-R4-1..TC-R4-6, TC-PRI-1, TC-MOCK-2, TC-G7-1..TC-G7-3 |
| FR-07 | TC-RES-1, TC-G4-1, TC-G5-1, TC-G12-1, TC-G12-4 |
| FR-08 | TC-G8-1..TC-G8-4, TC-G9-2, TC-G12-3 |
| FR-09 | TC-G9-1..TC-G9-5, TC-G10-1..TC-G10-3, TC-G12-4 |
| FR-10 | TC-G11-1 |
| FR-11 | TC-G6-1..TC-G6-5, TC-G12-2, TC-SYS-4 |
| FR-12 | TC-G12-1..TC-G12-4, TC-G8-4, TC-AUTH-1 |
| FR-13 | TC-SYS-1 |
| FR-14 | TC-MOCK-1, TC-MOCK-2, TC-SYS-2, TC-SEC-1 |
| FR-15 | TC-BUG-1 |
| FR-16 | TC-MODEL-1 |
| FR-17 | TC-SYS-3, TC-SYS-4, TC-SYS-5, TC-SLO-1 |
| BR-G1 | TC-G1-1..TC-G1-6 |
| BR-G2 | TC-G2-1..TC-G2-5 |
| BR-G3 | TC-G3-1..TC-G3-3, TC-G6-5 |
| BR-G4 | TC-G4-1, TC-G4-2 |
| BR-G5 | TC-G5-1, TC-G5-2, TC-SYS-5 |
| BR-G6 | TC-G6-1..TC-G6-5 |
| BR-G7 | TC-PRI-1, TC-G7-1..TC-G7-3, TC-MOCK-2 |
| BR-G8 | TC-G8-1..TC-G8-4 |
| BR-G9 | TC-G9-1..TC-G9-5 |
| BR-G10 | TC-G10-1..TC-G10-3, TC-G9-2, TC-G9-3, TC-G9-4 |
| BR-G11 | TC-G11-1 |
| BR-G12 | TC-G12-1..TC-G12-4, TC-G8-4, TC-AUTH-1 |
| BR-R1 | TC-R1-1..TC-R1-3, TC-PRI-1 |
| BR-R2 | TC-R2-1..TC-R2-4, TC-G7-1, TC-G7-2 |
| BR-R3 | TC-R3-1..TC-R3-4, TC-MOCK-2, TC-G7-1..TC-G7-3 |
| BR-R4 | TC-R4-1..TC-R4-6, TC-PRI-1, TC-G7-3 |

### Boundary values covered

- G1: 0 / 1 / 2 และ 29 / 30 / 31 ภาพ; G2: 5,242,879 / 5,242,880 / 5,242,881 bytes และ JPG/PNG/ชนิดผิด; G3: 4 / 5 / 6 ภาพ; G4: ด่วนติดกัน 3 → ด่วน · 4 → ปกติ · ไม่มีปกติรอ → ด่วน 6 ติดกัน (TC-G4-1, TC-G4-2); G5: ล้มเหลว 2 แล้วสำเร็จครั้งที่ 3 · ล้มเหลวครบ 3 · ส่งใหม่ (จุด "ล้ม 1 สำเร็จครั้งที่ 2" mock ไม่มีชื่อไฟล์รองรับ); G6: 199 / 200 / 201 และ Retry-After 208 / 209 / 217 → 60 / 120 / 180 · ชุดด่วนไม่ถูกนับ (TC-G6-1..5).
- G8: 9 / 10 / 11 code points (TC-G8-1..3) + สิทธิ์ (TC-G8-4); G9: D = 0 → NA · ปัด 89.94 / 89.95 / 89.96 · override · วัน Asia/Bangkok (TC-G9-2..5); G10: 89.9 / 90.0 / 90.1 (TC-G10-1..3); R1 NH 0/1/2; R2 NM 0/1/2/3; R3 NV/P 25/50/75% + NV=0 + 50% ที่ P=6; R4 P 0/1/2/15/16/17.

### ตารางเทียบรหัสกับ TEST-DATA.md *(เพิ่มตาม PR-16)*

| รหัสในแผนนี้ | รหัสใน `TEST-DATA.md` |
|---|---|
| TC-G7-1 · TC-G7-2 · TC-G7-3 | TC-PRI-2 · TC-PRI-3 · TC-PRI-4 |
| TC-G8-1 (9) · TC-G8-2 (10) · TC-G8-3 (11) · TC-G8-4 (สิทธิ์) | TC-G8-2 · TC-G8-3 · TC-G8-4 · TC-G8-5 (TEST-DATA TC-G8-1 = 4 ตัวอักษร ไม่ใช่ค่าขอบ) |
| TC-AUTH-1 | TC-SYS-2 |
| TC-SYS-4 (routing) · TC-SYS-5 (failover) | TC-SYS-3 · TC-SYS-4 |
| TC-SYS-2 (test API) · TC-SYS-3 (API key) | ไม่มีใน TEST-DATA |

## Coverage notes

จำนวน Test Case ในแผนนี้: **74** (เดิม 51 · เพิ่ม/แยก 23 ข้อตาม `PLAN-REVIEW.md`). ข้อขั้นต่ำของไฟล์โจทย์ §9: **ครบ 18/18** และทำเครื่องหมาย `[MINIMUM]` ไว้ทุกข้อ.

ทุก FR-01 ถึง FR-17 และ BR-G1 ถึง BR-G12 / BR-R1 ถึง BR-R4 มี Test Case อย่างน้อยหนึ่งข้อใน traceability matrix. **FR/BR ที่ไม่มี Test Case: ไม่มี.**

### ช่องว่าง automation (`tc.spec.js` มี 41 tests) *(เพิ่มตาม PR-12)*

- **ยังไม่มี test:** TC-R3-4, TC-MOCK-2, TC-G1-6, TC-G4-2, TC-G5-2, TC-G6-1, TC-G6-4, TC-G6-5, TC-G8-3, TC-G8-4, TC-G9-2..TC-G9-5, TC-G10-2, TC-G10-3, TC-AUTH-1, TC-RES-1, TC-SYS-1..TC-SYS-5, TC-SEC-1; TC-MODEL-1/TC-SLO-1 ตรวจจาก artifact (manual).
- **มี test แต่ครอบคลุมบางส่วน/assert อ่อน:** TC-G4-1 (ข้อมูล 2+2 ไม่ถึงเส้น 4) · TC-G10-1 (สคริปต์ผิด: ส่ง 69 ไฟล์ในชุดเดียว ถูก G1 ปฏิเสธ) · TC-G12-2/TC-G12-3 (regex ยอมรับ URL `/telemetry` และ `/submit` จึงจับการละเมิดสิทธิ์ไม่ได้) · TC-G12-4 (ไม่ตรวจแถว U1/U2).
- **GIF:** `afterEach` ตั้งชื่อ GIF ตามรหัส TC แรกในชื่อ test เท่านั้น test ที่รวมหลายรหัส (`TC-G6-1 to TC-G6-3`, `TC-G7-1 to TC-G7-3`, `TC-G8-1 to TC-G8-3`, `TC-G10-1 to TC-G10-3`, `TC-G12-2 to TC-G12-4`) จึงได้ GIF ไฟล์เดียว ต้องแยก test ให้ 1 test ต่อ 1 TC ก่อนระยะ D4 เพื่อให้ทุก TC มี `evidence/gif/TC-*.gif`.
