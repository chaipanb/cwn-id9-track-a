# DELIVERY · SiteGate (แทร็ก A ข้อ 7) · `hw-9a-3j9y6x`

ผู้สอบ 9 · repo `chaipanb/cwn-id9-track-a` · เว็บ `BUILD_COMMIT=30ce227` · GPU instance 67089000 (2 × RTX 3090 Ti) · ค่าใช้จ่าย GPU 0.569 USD (`results/cost.md`)

## 1. สรุปผู้บริหาร

- **ส่งมอบได้ตาม Exit Criteria** ของ `test/TEST-PLAN.md` (ผ่านครบ 6 ข้อ · `test/TEST-REPORT.md`) · User Story ระดับ Must ผ่าน **17/17** เรื่อง · Test Case ผ่าน **73/74** (98.6%) · ขั้นต่ำโจทย์ [MINIMUM] 18/18
- **คุณภาพโมเดล:** `f1_no_hardhat` บน validation Trained **0.933** เทียบ Baseline 0.784 (**+0.149**) ผ่านเป้า ≥ 0.800 และ ≥ +0.050 (`results/train/COMPARE.md`) · ผลบนชุดวัดผลลับ 82 ภาพอยู่ใน `results/quality/predictions.jsonl` (เฉลยอยู่ที่ผู้สอน)
- **Serving บน GPU จริง:** ความจุภายใต้ SLO p95 ≤ 500 ms · error < 1% ได้ c1 = 32 · c2 = 96 · c3 = 256 ผู้ใช้พร้อมกัน (c3 ≈ 735 req/s · p95 451 ms) · เว็บต่อ GPU ผ่าน NGINX ครบ 10/10 รายการและใช้ทั้ง 2 กลุ่ม GPU (`results/deploy/E2E.md`)
- **ข้อที่ยังไม่ผ่าน 1 เรื่อง (ระดับ Should):** การทดสอบ Failover บน GPU ไม่ผ่าน (error ช่วง [40, 90) = 34,990) เพราะสคริปต์ทดสอบรีสตาร์ท NGINX ก่อนวินาที 90 ไม่ใช่เพราะ serving ล้ม · เครื่องถูกลบแล้วและงบไม่พอรันซ้ำ จึงรายงานตามจริง
- **งบ:** ใช้ 0.569 USD จากงบ 3 USD ต่อคน (แทร็ก B 1.001 USD · รวม 2 แทร็ก 1.570 USD ไม่เกินงบ)

## 2. ตาราง User Story → Requirement → Test Case → ผล

ผลจาก `test/evidence/run-final.json` และ `run-final-rerun.json` (BUG_MODE=0) · เรื่องที่ไม่มี TC อ้าง US ตรง ๆ จะจับคู่ผ่าน FR (มีวงเล็บ "ผ่าน FR")

| User Story | ระดับ | Requirement | Test Case | ผล |
|---|---|---|---|---|
| US-01 เข้าสู่ระบบตามบทบาทและไซต์ | Must | FR-01, FR-12 | TC-G8-4 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-G12-4 (ผ่าน FR) | **ผ่าน** 5/5 |
| US-02 อัปโหลดชุด 1–30 ภาพ | Must | FR-02, FR-03 | TC-G1-1 · TC-G1-2 · TC-G1-3 · TC-G1-4 · TC-G1-5 · TC-G1-6 | **ผ่าน** 6/6 |
| US-03 ตรวจชนิดและขนาดไฟล์ | Must | FR-02 | TC-G2-1 · TC-G2-2 · TC-G2-3 · TC-G2-4 · TC-G2-5 | **ผ่าน** 5/5 |
| US-04 ชุดด่วน 1–5 ภาพ | Must | FR-02, FR-03 | TC-G3-1 · TC-G3-2 · TC-G3-3 | **ผ่าน** 3/3 |
| US-05 ด่วนก่อน 4 : 1 | Must | FR-04 | TC-G4-1 · TC-G4-2 | **ผ่าน** 2/2 |
| US-06 เพดานคิว 200 / 429 | Must | FR-02, FR-11 | TC-G6-1 · TC-G6-2 · TC-G6-3 · TC-G6-4 · TC-G6-5 | **ผ่าน** 5/5 |
| US-07 ลองซ้ำ 3 ครั้ง | Must | FR-04, FR-05 | TC-G5-1 · TC-G5-2 | **ผ่าน** 2/2 |
| US-08 หมวกนิรภัย | Must | FR-06 | TC-R1-1 · TC-R1-2 · TC-R1-3 | **ผ่าน** 3/3 |
| US-09 หน้ากาก | Must | FR-06 | TC-R2-1 · TC-R2-2 · TC-R2-3 · TC-R2-4 | **ผ่าน** 4/4 |
| US-10 เสื้อสะท้อนแสง | Must | FR-06 | TC-R3-1 · TC-R3-2 · TC-R3-3 · TC-R3-4 · TC-MOCK-2 | **ผ่าน** 5/5 |
| US-11 จำนวนคน 0 / ≥ 16 | Must | FR-06 | TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-5 · TC-R4-6 | **ผ่าน** 6/6 |
| US-12 ลำดับสถานะ | Must | FR-06 | TC-PRI-1 · TC-G7-1 · TC-G7-2 · TC-G7-3 | **ผ่าน** 4/4 |
| US-13 ดูผลไซต์ตัวเอง | Must | FR-07, FR-12 | TC-G12-1 · TC-G12-4 · TC-RES-1 | **ผ่าน** 3/3 |
| US-14 แก้ผลพร้อมเหตุผล | Must | FR-08, FR-12 | TC-G8-1 · TC-G8-2 · TC-G8-3 · TC-G8-4 · TC-G12-3 | **ผ่าน** 5/5 |
| US-15 รายงานรายวันและสีแดง | Must | FR-09 | TC-G9-1 · TC-G9-2 · TC-G9-3 · TC-G9-4 · TC-G9-5 · TC-G10-1 · TC-G10-2 · TC-G10-3 · TC-G12-4 | **ผ่าน** 9/9 |
| US-16 CSV | Must | FR-10 | TC-G11-1 | **ผ่าน** 1/1 |
| US-17 หน้าสถานะระบบ | Must | FR-11, FR-12, FR-13 | TC-G12-2 · TC-G12-3 · TC-SYS-1 | **ผ่าน** 3/3 |
| US-18 รู้ผลเกือบทันที | Should | FR-17 | TC-SLO-1 | **ผ่าน** 1/1 |
| US-19 โมเดลแม่นพอ | Should | FR-16 | TC-MODEL-1 | **ผ่าน** 1/1 |
| US-20 API key และ GPU 2 ใบ | Should | FR-04, FR-17 | TC-SYS-3 · TC-SYS-4 · TC-SYS-5 | **ไม่ผ่าน** 2/3 (ไม่ผ่าน: TC-SYS-5) |
| US-21 แสดง P · NH · NM · NV | Could | FR-06, FR-07 | TC-RES-1 | **ผ่าน** 1/1 |

**สรุปตาราง:** Must 17/17 เรื่องผ่าน · Should 2/3 (US-20 ไม่ผ่านเพราะ TC-SYS-5 Failover) · Could 1/1

## 3. ผล Serving (`results/serving/SERVING.md` · `summary.json`)

| แบบ | ค่าที่ตั้งจริง | ความจุ | p95 ที่ความจุ | throughput | error |
|---|---|---:|---:|---:|---:|
| c1 | 1 process · `MODE=single` · `MAX_BATCH=1` | 32 | 446 ms | 93.1 req/s | 0% |
| c2 | 1 process · `MODE=micro` · `MAX_BATCH=32` · `MAX_WAIT_MS=5` | 96 | 492 ms | 249.9 req/s | 0% |
| c3 | 8 process (4 ต่อ GPU) · micro-batch · NGINX `least_conn` | 256 | 451 ms | 734.6 req/s | 0% |

c2 ÷ c1 = 3.0 · c3 ÷ c2 = 2.67 · Failover (c3 · n = 8): error [0, 30) = 0 · [30, 40) = 5 · [40, 90) = 34,990 → **ไม่ผ่าน** (สาเหตุ: สคริปต์)

## 4. สิ่งที่ยังไม่ผ่าน / ข้อจำกัดที่ต้องเปิดเผย

| # | เรื่อง | ผลกระทบ | สถานะ |
|---|---|---|---|
| 1 | Failover บน GPU ไม่ผ่าน (TC-SYS-5 · C4c) · `failover_test.py` เปิด GPU 1 กลับด้วย `cluster.sh start c3` ที่ วินาที 43.8 ซึ่งรีสตาร์ท NGINX ด้วย | คะแนน Failover ของแทร็กนี้ · ไม่กระทบการใช้งานปกติ | ปิดไม่ได้ (เครื่องถูกลบแล้ว) · แก้สคริปต์แล้วในแทร็ก B และผ่าน |
| 2 | Timelapse: เฟรม 1 → 2 ห่างกัน 7 วินาที และไม่มีเฟรมช่วง eval (ขั้น eval ใช้เวลาไม่ถึง 1 นาที น้อยกว่ารอบจับภาพ) | หลักฐานภาพช่วง eval มีเฉพาะ log และไฟล์ผล | เปิดเผย |
| 3 | หน้า Billing ของ Vast แสดงยอดรวมการใช้งาน ไม่มีแถวแยกราย instance ในวิดีโอย้อนตรวจ | ใช้ `vast_billing.csv` (export จริง) ยืนยันยอดแทน | เปิดเผย |
| 4 | `loadgen_raw.jsonl` · `nginx_access.log` · `nginx_error.log` เกินขนาดที่ GitHub รับ จึงเก็บเป็น `.gz` (เนื้อหาไม่แก้) | ต้อง `gunzip` ก่อนตรวจ K7/K10 | เปิดเผย |
| 5 | หัวหน้าทีมตัดสิน "ok" แทนผู้ตรวจในงาน B06 ของแทร็ก A (ผู้ตรวจพบเพียงประเด็นเล็ก) และ B13 หมดเวลา 2 ครั้ง (เว็บขึ้นปกติ) | ดู `plan/REPORT.md` | เปิดเผย |
| 6 | ผลบนชุดวัดผลลับยังไม่ทราบ (เฉลยอยู่ที่ผู้สอน) · `COMPARE.md` ระบุ 3 `id` ที่ดูด้วยตาแล้วเห็นว่าผิด | — | รอผลตรวจ |

## 5. ข้อสรุปการส่งมอบ

**ส่งมอบได้** — ผ่าน Exit Criteria ครบ 6 ข้อตาม `test/TEST-PLAN.md` ได้แก่ Must ผ่าน 100% (69/69 TC · 17/17 User Story) · ไม่มีข้อบกพร่อง Critical/High เปิดอยู่ · ผ่าน 73/74 ≥ 95% · health และชุด 30 ภาพผ่าน · SLO และ F1 ผ่าน (`summary.json`: c1/c2/c3 p95 446/492/451 ms · error 0%) · [MINIMUM] 18/18 · ข้อที่ไม่ผ่านข้อเดียว (TC-SYS-5 Failover) เป็นระดับ Should และเป็นความผิดของสคริปต์ทดสอบ ต้องติดตามแก้ในรอบถัดไปก่อนใช้งานจริงที่ต้องการ High Availability
