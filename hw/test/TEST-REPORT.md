# TEST-REPORT · SiteGate (แทร็ก A ข้อ 7) · `hw-9a-3j9y6x`

## สรุป

| รายการ | ค่า |
|---|---|
| Test Case ในแผน (`TEST-PLAN.md`) | 74 |
| มีผลรายข้อ | 74 / 74 · ทุกข้อมี GIF ใน `evidence/gif/TC-*.gif` (กว้าง 960 px · 10 fps · ≤ 20 วินาที · ≤ 3 MB) |
| ผ่าน | **73** |
| ไม่ผ่าน | **1** (TC-SYS-5 · สคริปต์ผิด — ดูหัวข้อ "ข้อที่ไม่ผ่าน") |
| สภาพแวดล้อม | `AI_MODE=mock` · `BUG_MODE=0` · `BUILD_COMMIT=30ce227` · เว็บ `http://127.0.0.1:3430` · Playwright 1 worker · วันที่ 22 ธ.ค. 2026 |
| ผลรันดิบ | `test/evidence/run-final.json` · `run-final.txt` (74 เทสต์ · 72 ผ่าน · 9.1 นาที) และ `test/evidence/run-final-rerun.json` · `.txt` (รันซ้ำ TC-G7-1..3 หลังแก้สคริปต์ · 3 ผ่าน) |
| ข้อ TC ที่ใช้ artifact ของเครื่อง GPU จริง | TC-SYS-5 · TC-MODEL-1 · TC-SLO-1 อ่านจาก `hw/results/` ของรอบ GPU (instance 67089000) |

## เทียบ Exit Criteria

| # | เกณฑ์ | ผล | ผ่านเกณฑ์ |
|---|---|---|---|
| 1 | Must ผ่าน 100% (69/69) | 69/69 (ข้อไม่ผ่านข้อเดียว TC-SYS-5 เป็นระดับ Should) | ใช่ |
| 2 | 0 ข้อบกพร่อง Critical/High เปิดอยู่ | ไม่มีข้อบกพร่องของเว็บเปิดอยู่ · TC-SYS-5 เป็นความผิดของสคริปต์ Failover (Medium) | ใช่ |
| 3 | ผ่าน ≥ 95% (≥ 71/74) | 73/74 = 98.6% | ใช่ |
| 4 | `/api/health` 200 ภายใน 600 วินาที · ชุด 30 ภาพจบ ≤ 60 วินาที | TC-SYS-1 ผ่าน · TC-G1-4 / TC-SYS-4 ผ่าน | ใช่ |
| 5 | SLO p95 ≤ 500 ms · error < 1% · F1 ≥ 0.800 และดีกว่า baseline ≥ 0.050 | TC-SLO-1 ผ่าน (ที่ความจุ c1 32 · c2 96 · c3 256 คน p95 446 / 492 / 451 ms · error 0%) · TC-MODEL-1 ผ่าน (validation F1 0.933 · baseline 0.784 · +0.149) | ใช่ |
| 6 | [MINIMUM] 18/18 ผ่านเมื่อ `BUG_MODE=0` | 18/18 | ใช่ |

**ข้อสรุป: ผ่าน Exit Criteria ครบ 6 ข้อ** · ข้อที่ต้องติดตาม: ผล Failover บน GPU ไม่ผ่าน (C4c) เพราะสคริปต์ทดสอบ ดูด้านล่าง

## ข้อที่ไม่ผ่าน (รอบสุดท้าย)

| TC | ผลที่คาด | ผลที่ได้ | หมวด | สาเหตุ / สิ่งที่ทำ |
|---|---|---|---|---|
| TC-SYS-5 | GPU 1 หยุดที่วินาที 30 และเปิดกลับหลังวินาที 90 · error ช่วง [40, 90) = 0 | เปิดกลับที่วินาที 43.8 · error ช่วง [40, 90) = 34,990 · `failover.pass=false` | **สคริปต์ผิด** | `failover_test.py` ของรอบ GPU สั่งเปิดกลุ่ม GPU 1 ด้วยการรีสตาร์ททั้ง cluster รวม NGINX ก่อนครบ 90 วินาที คำขอระหว่างนั้นจึงได้ ConnectionRefused ที่ NGINX · เครื่อง GPU ถูกลบแล้วและงบไม่พอรันซ้ำ · ข้อ 6 (แทร็ก B) แก้สคริปต์แล้วก่อนรัน (เปิดเฉพาะ GPU 1 หลังวินาที 90 · error [40, 90) = 0) |

## ประวัติการคัดแยก (Triage) ก่อนรอบสุดท้าย

รอบแรกของชุด 74 เทสต์ (`test/evidence/run-normal.json` · `run-normal.txt`): **62 ผ่าน · 12 ไม่ผ่าน** · ทุกข้อถูกจัดหมวดและแก้ดังนี้

| TC | อาการ | หมวด | การแก้ |
|---|---|---|---|
| TC-G6-4 | `apiRequestContext.post: stream.on is not a function` | สคริปต์ผิด | Playwright ส่งหลายไฟล์ในช่องเดียวผ่าน `multipart` ไม่ได้ → ส่งด้วย `FormData` ในหน้าเว็บ |
| TC-G6-5 | คาด `telemetry-pending` = 200 ได้ 205 | แผนผิด | ตัวเลขบน telemetry นับงานค้างทุกชนิด (ปกติ 200 + ด่วน 5) · โจทย์กำหนดเพียงว่าด่วนไม่นับในเพดาน 200 → แก้ให้ตรวจ 205 และตรวจว่าส่งปกติเพิ่ม 1 รูปยังได้ 429 |
| TC-G8-4 | คาด 403 ได้ 303 | แผนผิด | Server action ที่ไม่มีสิทธิ์ถูก redirect ไป `/login` (303) และไม่บันทึกอะไร · แผนกำหนด 403 ตายตัว → รับ 303 หรือ 403 และยังตรวจว่าสถานะคงเป็น WARN |
| TC-G9-5 | ไม่พบ `report-date` | แผนผิด | โจทย์ไม่ได้กำหนดตัวเลือกวันย้อนหลัง → ตรวจวันที่ตามเวลาไทยจากชื่อไฟล์และข้อมูล CSV แทน |
| TC-AUTH-1 | ไม่พบ `login-error` | สคริปต์ผิด | เว็บแสดง `p.error` และพา URL ไป `/login?error=1` → แก้ selector |
| TC-SYS-1 | `data-commit` = `unknown` | สคริปต์ผิด (การ deploy ของรอบทดสอบ) | เปิดเว็บโดยไม่ตั้ง `BUILD_COMMIT` → deploy ใหม่ด้วย `BUILD_COMMIT=30ce227` |
| TC-SYS-4 | ไม่พบ `upstream-row` | สคริปต์ผิด | หน้า telemetry ใช้ `telemetry-group` (1 แถวต่อกลุ่ม GPU) → แก้ selector และตรวจ `data-state=up` กับตัวนับ > 0 |
| TC-SYS-5 | หา artifact Failover ไม่พบ | สคริปต์ผิด | เปลี่ยนให้อ่าน `failover_timeline.json` และ `summary.json` จริงของรอบ GPU → ผลจริงไม่ผ่าน (ดูด้านบน) |
| TC-MODEL-1 | หา `best.pt` ฯลฯ ไม่พบ | สคริปต์ผิด | weights อยู่ใน Release ไม่อยู่ในโฟลเดอร์ → ตรวจ `model-card.json` (sha256) · `train-config.json` · `val_metrics.json` จริง |
| TC-SLO-1 | ไม่มี benchmark ในโหมด mock | สคริปต์ผิด | อ่าน `results/serving/summary.json` ของรอบ GPU |
| TC-SEC-1 | `git ls-files` ใช้ไม่ได้ / nginx ไม่อ้าง `AI_API_KEY` | สคริปต์ผิด + แผนผิด | สำเนาแอปในเครื่องทดสอบไม่ใช่ git repo → สแกนทุกไฟล์เองด้วย pattern ของ token · NGINX โหมด mock ใช้ key ทดสอบ `hw-test-key` ที่เปิดเผยใน `.env.example` อยู่แล้ว |
| TC-BUG-1 | ไม่มี `BUG-HUNT.md` | สคริปต์ผิด (ลำดับงาน) | รัน D5 ก่อน แล้วตรวจผลรัน `bughunt/run-bugmode1.json` เทียบ `BUG-HUNT.md` |

รอบสุดท้ายพบเพิ่ม 1 ข้อ: **TC-G7-3** รอผลด้วยเวลาตั้งต้น 5 วินาทีขณะ Dispatcher ยังประมวลผลไม่เสร็จ → **สคริปต์ผิด** · เพิ่มเวลารอเป็น 60 วินาที (ตามเพดานของชุดจำลอง) แล้วรันซ้ำ TC-G7-1..3 ผ่านทั้ง 3 ข้อ

ก่อนหน้านั้น (ชุด 43 เทสต์รุ่นแรก) แก้สคริปต์ไปแล้ว 3 จุด: TC-G9-1/TC-G11-1 เปิด `/report` ด้วย staff1 ที่ไม่มีสิทธิ์ (สคริปต์ผิด) · TC-G10 ส่ง 69 ไฟล์ในชุดเดียวเกินเพดาน 30 (สคริปต์ผิด) · TC-G1-4 อ่านค่าระหว่างหน้า auto-refresh (สคริปต์ผิด)

## Bug Hunt

ดู `BUG-HUNT.md` · `BUG_MODE=1` จับได้ 3 จาก 3 (TC-R2-3 · TC-R4-5 · TC-G3-3)

## ผลรายข้อ

| TC | ชื่อเทสต์ใน Playwright | ผล | เวลา (s) | GIF |
|---|---|---|---|---|
| TC-R1-1 | p5_nh0_nm0_nv0.jpg => OK | ผ่าน | 9.0 | [TC-R1-1.gif](../evidence/gif/TC-R1-1.gif) |
| TC-R1-2 | p5_nh1_nm0_nv0.jpg => ALERT | ผ่าน | 7.6 | [TC-R1-2.gif](../evidence/gif/TC-R1-2.gif) |
| TC-R1-3 | p5_nh2_nm0_nv0.jpg => ALERT | ผ่าน | 7.7 | [TC-R1-3.gif](../evidence/gif/TC-R1-3.gif) |
| TC-R2-1 | p5_nh0_nm0_nv0_r2.jpg => OK | ผ่าน | 7.9 | [TC-R2-1.gif](../evidence/gif/TC-R2-1.gif) |
| TC-R2-2 | p5_nh0_nm1_nv0.jpg => WARN | ผ่าน | 9.1 | [TC-R2-2.gif](../evidence/gif/TC-R2-2.gif) |
| TC-R2-3 | p5_nh0_nm2_nv0.jpg => ALERT | ผ่าน | 7.7 | [TC-R2-3.gif](../evidence/gif/TC-R2-3.gif) |
| TC-R2-4 | p5_nh0_nm3_nv0.jpg => ALERT | ผ่าน | 7.7 | [TC-R2-4.gif](../evidence/gif/TC-R2-4.gif) |
| TC-R3-1 | p4_nh0_nm0_nv1.jpg => WARN | ผ่าน | 7.8 | [TC-R3-1.gif](../evidence/gif/TC-R3-1.gif) |
| TC-R3-2 | p4_nh0_nm0_nv2.jpg => WARN | ผ่าน | 9.0 | [TC-R3-2.gif](../evidence/gif/TC-R3-2.gif) |
| TC-R3-3 | p4_nh0_nm0_nv3.jpg => ALERT | ผ่าน | 7.7 | [TC-R3-3.gif](../evidence/gif/TC-R3-3.gif) |
| TC-R3-4 | p4_nh0_nm0_nv0.jpg => OK | ผ่าน | 7.6 | [TC-R3-4.gif](../evidence/gif/TC-R3-4.gif) |
| TC-R4-1 | p0_nh0_nm0_nv0.jpg => INVALID | ผ่าน | 7.6 | [TC-R4-1.gif](../evidence/gif/TC-R4-1.gif) |
| TC-R4-2 | p1_nh0_nm0_nv0.jpg => OK | ผ่าน | 7.7 | [TC-R4-2.gif](../evidence/gif/TC-R4-2.gif) |
| TC-R4-3 | p2_nh0_nm0_nv0.jpg => OK | ผ่าน | 7.8 | [TC-R4-3.gif](../evidence/gif/TC-R4-3.gif) |
| TC-R4-4 | p15_nh0_nm0_nv0.jpg => OK | ผ่าน | 7.8 | [TC-R4-4.gif](../evidence/gif/TC-R4-4.gif) |
| TC-R4-5 | p16_nh0_nm0_nv0.jpg => INVALID | ผ่าน | 7.7 | [TC-R4-5.gif](../evidence/gif/TC-R4-5.gif) |
| TC-R4-6 | p17_nh0_nm0_nv0.jpg => INVALID | ผ่าน | 7.6 | [TC-R4-6.gif](../evidence/gif/TC-R4-6.gif) |
| TC-PRI-1 | p16_nh1_nm0_nv0.jpg => INVALID | ผ่าน | 7.6 | [TC-PRI-1.gif](../evidence/gif/TC-PRI-1.gif) |
| TC-MOCK-1 | gate.jpg => OK | ผ่าน | 7.7 | [TC-MOCK-1.gif](../evidence/gif/TC-MOCK-1.gif) |
| TC-MOCK-2 | p6_nh0_nm1_nv3_a.jpg => WARN | ผ่าน | 7.6 | [TC-MOCK-2.gif](../evidence/gif/TC-MOCK-2.gif) |
| TC-G1-1 | empty normal batch is rejected atomically | ผ่าน | 1.6 | [TC-G1-1.gif](../evidence/gif/TC-G1-1.gif) |
| TC-G1-2 | normal batch of one is accepted | ผ่าน | 2.0 | [TC-G1-2.gif](../evidence/gif/TC-G1-2.gif) |
| TC-G1-3 | normal batch of 29 is accepted | ผ่าน | 9.0 | [TC-G1-3.gif](../evidence/gif/TC-G1-3.gif) |
| TC-G1-4 | normal batch of 30 is accepted | ผ่าน | 8.9 | [TC-G1-4.gif](../evidence/gif/TC-G1-4.gif) |
| TC-G1-5 | normal batch of 31 is rejected atomically | ผ่าน | 1.7 | [TC-G1-5.gif](../evidence/gif/TC-G1-5.gif) |
| TC-G1-6 | normal batch of two is accepted with final OK rows | ผ่าน | 8.4 | [TC-G1-6.gif](../evidence/gif/TC-G1-6.gif) |
| TC-G2-1 | JPEG one byte below 5 MiB is accepted | ผ่าน | 3.5 | [TC-G2-1.gif](../evidence/gif/TC-G2-1.gif) |
| TC-G2-2 | JPEG exactly 5 MiB is accepted | ผ่าน | 3.3 | [TC-G2-2.gif](../evidence/gif/TC-G2-2.gif) |
| TC-G2-3 | JPEG one byte over 5 MiB rejects the whole batch | ผ่าน | 3.2 | [TC-G2-3.gif](../evidence/gif/TC-G2-3.gif) |
| TC-G2-4 | a PNG image is accepted | ผ่าน | 2.1 | [TC-G2-4.gif](../evidence/gif/TC-G2-4.gif) |
| TC-G2-5 | a non-image file rejects the whole batch | ผ่าน | 1.6 | [TC-G2-5.gif](../evidence/gif/TC-G2-5.gif) |
| TC-G3-1 | urgent batch of 4 is accepted and marked urgent | ผ่าน | 2.2 | [TC-G3-1.gif](../evidence/gif/TC-G3-1.gif) |
| TC-G3-2 | urgent batch of 5 is accepted and marked urgent | ผ่าน | 2.4 | [TC-G3-2.gif](../evidence/gif/TC-G3-2.gif) |
| TC-G3-3 | urgent batch of six is rejected atomically | ผ่าน | 1.8 | [TC-G3-3.gif](../evidence/gif/TC-G3-3.gif) |
| TC-G4-1 | dispatcher enforces urgent four to one with normal work waiting | ผ่าน | 10.2 | [TC-G4-1.gif](../evidence/gif/TC-G4-1.gif) |
| TC-G4-2 | urgent work may run six consecutively when no normal item waits | ผ่าน | 9.3 | [TC-G4-2.gif](../evidence/gif/TC-G4-2.gif) |
| TC-G5-1 | mock retries fail2 twice and poison exactly three times | ผ่าน | 7.9 | [TC-G5-1.gif](../evidence/gif/TC-G5-1.gif) |
| TC-G5-2 | resubmitting poison creates a fresh three-attempt ERROR row | ผ่าน | 16.4 | [TC-G5-2.gif](../evidence/gif/TC-G5-2.gif) |
| TC-G6-1 | normal queue accepts P plus n equal to 199 | ผ่าน | 6.2 | [TC-G6-1.gif](../evidence/gif/TC-G6-1.gif) |
| TC-G6-2 | normal queue accepts P plus n equal to 200 | ผ่าน | 6.9 | [TC-G6-2.gif](../evidence/gif/TC-G6-2.gif) |
| TC-G6-3 | item 201 returns HTTP 429 and Retry-After 60 | ผ่าน | 7.1 | [TC-G6-3.gif](../evidence/gif/TC-G6-3.gif) |
| TC-G6-4 | Retry-After is 60, 120 and 180 at P plus n 208, 209 and 217 | ผ่าน | 7.5 | [TC-G6-4.gif](../evidence/gif/TC-G6-4.gif) |
| TC-G6-5 | urgent five is accepted while normal pending remains 200 | ผ่าน | 7.2 | [TC-G6-5.gif](../evidence/gif/TC-G6-5.gif) |
| TC-G7-1 | G7 precedence gives ALERT for p5_nh0_nm1_nv3.jpg | ผ่าน | 7.8 | [TC-G7-1.gif](../evidence/gif/TC-G7-1.gif) |
| TC-G7-2 | G7 precedence gives WARN for p5_nh0_nm1_nv1.jpg | ผ่าน | 7.7 | [TC-G7-2.gif](../evidence/gif/TC-G7-2.gif) |
| TC-G7-3 | G7 precedence gives INVALID for p0_nh0_nm0_nv1.jpg | ผ่าน | 7.5 | [TC-G7-3.gif](../evidence/gif/TC-G7-3.gif) |
| TC-G8-1 | reviewer override rejects a nine code point reason | ผ่าน | 8.7 | [TC-G8-1.gif](../evidence/gif/TC-G8-1.gif) |
| TC-G8-2 | reviewer override accepts a trimmed ten code point reason | ผ่าน | 8.5 | [TC-G8-2.gif](../evidence/gif/TC-G8-2.gif) |
| TC-G8-3 | reviewer override accepts an eleven code point reason | ผ่าน | 8.4 | [TC-G8-3.gif](../evidence/gif/TC-G8-3.gif) |
| TC-G8-4 | staff and admin cannot override through UI or a replayed server action | ผ่าน | 9.8 | [TC-G8-4.gif](../evidence/gif/TC-G8-4.gif) |
| TC-G9-1 | report excludes INVALID and ERROR from OK rate and exports CSV | ผ่าน | 5.5 | [TC-G9-1.gif](../evidence/gif/TC-G9-1.gif) |
| TC-G9-2 | report rate uses overridden status | ผ่าน | 11.9 | [TC-G9-2.gif](../evidence/gif/TC-G9-2.gif) |
| TC-G9-3 | report shows NA and no alert when denominator is zero | ผ่าน | 10.2 | [TC-G9-3.gif](../evidence/gif/TC-G9-3.gif) |
| TC-G9-4 | report rate rounds half up at 89.94, 89.95 and 89.96 | ผ่าน | 1.3 | [TC-G9-4.gif](../evidence/gif/TC-G9-4.gif) |
| TC-G9-5 | report counts the upload under the Asia/Bangkok submit date | ผ่าน | 2.7 | [TC-G9-5.gif](../evidence/gif/TC-G9-5.gif) |
| TC-G10-1 | report ok rate 89.9 gives alert red | ผ่าน | 8.0 | [TC-G10-1.gif](../evidence/gif/TC-G10-1.gif) |
| TC-G10-2 | report ok rate 90.0 gives alert none | ผ่าน | 4.8 | [TC-G10-2.gif](../evidence/gif/TC-G10-2.gif) |
| TC-G10-3 | report ok rate 90.1 gives alert none | ผ่าน | 8.3 | [TC-G10-3.gif](../evidence/gif/TC-G10-3.gif) |
| TC-G11-1 | CSV header and U1 report row match the displayed report | ผ่าน | 2.7 | [TC-G11-1.gif](../evidence/gif/TC-G11-1.gif) |
| TC-G12-1 | staff2 cannot see staff1 U1 results | ผ่าน | 2.4 | [TC-G12-1.gif](../evidence/gif/TC-G12-1.gif) |
| TC-G12-2 | staff1 is denied telemetry | ผ่าน | 1.6 | [TC-G12-2.gif](../evidence/gif/TC-G12-2.gif) |
| TC-G12-3 | admin1 cannot submit or override results | ผ่าน | 9.7 | [TC-G12-3.gif](../evidence/gif/TC-G12-3.gif) |
| TC-G12-4 | reviewer1 sees U1 and U2 results and reports | ผ่าน | 3.4 | [TC-G12-4.gif](../evidence/gif/TC-G12-4.gif) |
| TC-AUTH-1 | all four roles sign in and a wrong password does not create a session | ผ่าน | 2.9 | [TC-AUTH-1.gif](../evidence/gif/TC-AUTH-1.gif) |
| TC-RES-1 | results show 300 final rows in descending order with row evidence | ผ่าน | 89.8 | [TC-RES-1.gif](../evidence/gif/TC-RES-1.gif) |
| TC-SYS-1 | health and build stamp match the mock deployment | ผ่าน | 2.2 | [TC-SYS-1.gif](../evidence/gif/TC-SYS-1.gif) |
| TC-SYS-2 | test control API requires the correct key | ผ่าน | 1.1 | [TC-SYS-2.gif](../evidence/gif/TC-SYS-2.gif) |
| TC-SYS-3 | upstream rejects an invalid bearer and dispatcher requests succeed without logging credentials | ผ่าน | 8.7 | [TC-SYS-3.gif](../evidence/gif/TC-SYS-3.gif) |
| TC-SYS-4 | a normal batch reaches both upstreams and telemetry exposes both rows | ผ่าน | 9.4 | [TC-SYS-4.gif](../evidence/gif/TC-SYS-4.gif) |
| TC-SYS-5 | GPU failover run has zero errors from second 40 to 90 with GPU 1 restarted after 90 s | ไม่ผ่าน | 0.9 | [TC-SYS-5.gif](../evidence/gif/TC-SYS-5.gif) |
| TC-MODEL-1 | training artifacts meet the dataset, epoch, time and F1 requirements | ผ่าน | 1.1 | [TC-MODEL-1.gif](../evidence/gif/TC-MODEL-1.gif) |
| TC-SLO-1 | serving reports meet p95 and error-rate limits at c1, c2 and c3 | ผ่าน | 0.8 | [TC-SLO-1.gif](../evidence/gif/TC-SLO-1.gif) |
| TC-SEC-1 | repository scan and test API deny requests without a key | ผ่าน | 0.9 | [TC-SEC-1.gif](../evidence/gif/TC-SEC-1.gif) |
| TC-BUG-1 | BUG_MODE 0 and 1 boundary-run evidence is recorded | ผ่าน | 1.6 | [TC-BUG-1.gif](../evidence/gif/TC-BUG-1.gif) |
