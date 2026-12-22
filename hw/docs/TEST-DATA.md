# Test Data · SiteGate (แทร็ก A ข้อ 7)

**ป้ายเครื่อง:** `hw-9a-3j9y6x` · **โหมด:** `AI_MODE=mock` · `MOCK_DELAY_MS=200`
**อ้างอิง:** [REQUIREMENTS.md](REQUIREMENTS.md) §2 · [DESIGN.md](DESIGN.md) §7 ส่วนที่ 3 · `problems/07_sitegate.md` หัวข้อ 5 และ 9

---

## 1. กติกาชื่อไฟล์ของโหมดจำลอง

- รูปแบบ `p<P>_nh<NH>_nm<NM>_nv<NV>` เช่น `p6_nh0_nm1_nv3.jpg` · มีข้อความต่อท้ายได้ เช่น `p6_nh0_nm1_nv3_a.jpg`
- ชื่อไฟล์แบบอื่น = `p3_nh0_nm0_nv0` (→ `OK`)
- มีคำว่า `poison` → mock ตอบ 500 ทุกครั้ง · มีคำว่า `fail2` → 500 ใน 2 ครั้งแรก แล้วปกติในครั้งที่ 3
- ไฟล์ทดสอบทุกไฟล์เป็น JPG จริง 640 × 640 ขนาดเล็ก (ประมาณ 10–20 KB) ยกเว้นกลุ่ม G2 ที่กำหนดขนาดไบต์
- ไฟล์ในชุดเดียวกันที่ค่าเหมือนกันใช้ส่วนต่อท้าย `_a` `_b` … ให้ชื่อไม่ซ้ำ (`data-item` = ชื่อไฟล์)
- ทุกกรณีเริ่มจาก `POST /api/test/reset` (header `X-Test-Key: hw-test-key`) และส่งด้วย `staff1` (`U1`) ถ้าไม่ระบุอื่น

---

## 2. ค่าขอบของ R1–R4 (ครบทุกจุดในตารางค่าขอบของโจทย์) · G7 · Mock

| รหัส TC | กติกา | เส้น · จุด | ไฟล์ | P | NH | NM | NV | สถานะที่คาด |
|---|---|---|---|---|---|---|---|---|
| TC-R1-1 | R1 | เส้น NH = 1 · ต่ำกว่า | `p5_nh0_nm0_nv0.jpg` | 5 | 0 | 0 | 0 | `OK` |
| TC-R1-2 | R1 | เส้น NH = 1 · เท่ากับ | `p5_nh1_nm0_nv0.jpg` | 5 | 1 | 0 | 0 | `ALERT` |
| TC-R1-3 | R1 | เส้น NH = 1 · สูงกว่า | `p5_nh2_nm0_nv0.jpg` | 5 | 2 | 0 | 0 | `ALERT` |
| TC-R2-1 | R2 | เส้น NM = 1 · ต่ำกว่า | `p5_nh0_nm0_nv0_r2.jpg` | 5 | 0 | 0 | 0 | `OK` |
| TC-R2-2 | R2 | เส้น NM = 1 · เท่ากับ / เส้น NM = 2 · ต่ำกว่า | `p5_nh0_nm1_nv0.jpg` | 5 | 0 | 1 | 0 | `WARN` |
| TC-R2-3 | R2 | เส้น NM = 1 · สูงกว่า / เส้น NM = 2 · เท่ากับ | `p5_nh0_nm2_nv0.jpg` | 5 | 0 | 2 | 0 | `ALERT` |
| TC-R2-4 | R2 | เส้น NM = 2 · สูงกว่า | `p5_nh0_nm3_nv0.jpg` | 5 | 0 | 3 | 0 | `ALERT` |
| TC-R3-1 | R3 | เส้น NV ÷ P = 50% · ต่ำกว่า (25%) | `p4_nh0_nm0_nv1.jpg` | 4 | 0 | 0 | 1 | `WARN` |
| TC-R3-2 | R3 | เส้น NV ÷ P = 50% · เท่ากับ (50%) | `p4_nh0_nm0_nv2.jpg` | 4 | 0 | 0 | 2 | `WARN` |
| TC-R3-3 | R3 | เส้น NV ÷ P = 50% · สูงกว่า (75%) | `p4_nh0_nm0_nv3.jpg` | 4 | 0 | 0 | 3 | `ALERT` |
| TC-R3-4 | R3 | เส้น NV = 1 · ต่ำกว่า (เสริม) | `p4_nh0_nm0_nv0.jpg` | 4 | 0 | 0 | 0 | `OK` |
| TC-R4-1 | R4 | เส้น P = 1 · ต่ำกว่า | `p0_nh0_nm0_nv0.jpg` | 0 | 0 | 0 | 0 | `INVALID` |
| TC-R4-2 | R4 | เส้น P = 1 · เท่ากับ | `p1_nh0_nm0_nv0.jpg` | 1 | 0 | 0 | 0 | `OK` |
| TC-R4-3 | R4 | เส้น P = 1 · สูงกว่า | `p2_nh0_nm0_nv0.jpg` | 2 | 0 | 0 | 0 | `OK` |
| TC-R4-4 | R4 | เส้น P = 16 · ต่ำกว่า | `p15_nh0_nm0_nv0.jpg` | 15 | 0 | 0 | 0 | `OK` |
| TC-R4-5 | R4 | เส้น P = 16 · เท่ากับ | `p16_nh0_nm0_nv0.jpg` | 16 | 0 | 0 | 0 | `INVALID` |
| TC-R4-6 | R4 | เส้น P = 16 · สูงกว่า | `p17_nh0_nm0_nv0.jpg` | 17 | 0 | 0 | 0 | `INVALID` |
| TC-PRI-1 | G7 | R4 `INVALID` + R1 `ALERT` | `p16_nh1_nm0_nv0.jpg` | 16 | 1 | 0 | 0 | `INVALID` |
| TC-PRI-2 | G7 | R2 `WARN` (NM = 1) + R3 `ALERT` (3 ÷ 5 = 60%) | `p5_nh0_nm1_nv3.jpg` | 5 | 0 | 1 | 3 | `ALERT` |
| TC-PRI-3 | G7 | R2 `WARN` + R3 `WARN` (1 ÷ 5 = 20%) | `p5_nh0_nm1_nv1.jpg` | 5 | 0 | 1 | 1 | `WARN` |
| TC-PRI-4 | G7 | R4 `INVALID` (P = 0) + R3 (NV ≥ 1) | `p0_nh0_nm0_nv1.jpg` | 0 | 0 | 0 | 1 | `INVALID` |
| TC-MOCK-1 | Mock | ชื่อไม่ตรงรูปแบบ → `p3_nh0_nm0_nv0` | `gate.jpg` | 3 | 0 | 0 | 0 | `OK` |
| TC-MOCK-2 | Mock | ข้อความต่อท้ายรูปแบบ | `p6_nh0_nm1_nv3_a.jpg` | 6 | 0 | 1 | 3 | `WARN` (3 × 100 = 300 ≤ 50 × 6 = 300) |

ทุกจุดในตารางค่าขอบของโจทย์ (R1 3 จุด · R2 เส้น NM = 1 และ NM = 2 · R3 3 จุด · R4 เส้น P = 1 และ P = 16) อยู่ใน TC-R1-1 ถึง TC-R4-6 ครบ · TC ขั้นต่ำหัวข้อ 9 ของโจทย์ (TC-R1-1..3 · TC-R2-1..4 · TC-R3-1..3 · TC-R4-1..6 · TC-PRI-1 · TC-MOCK-1) ครบ 18 ข้อ

---

## 3. ค่าขอบของกติกากลาง

### G1 · ขนาดชุด

| TC | ข้อมูล | ผลที่คาด |
|---|---|---|
| TC-G1-1 | ชุดปกติ 0 ไฟล์ (กด `submit-send` โดยไม่เลือกไฟล์) | ปฏิเสธ · `submit-error` · เพิ่ม 0 แถว |
| TC-G1-2 | ชุดปกติ 1 ไฟล์ `p5_nh0_nm0_nv0_g1.jpg` | รับ 1 แถว |
| TC-G1-3 | ชุดปกติ 29 ไฟล์ `p5_nh0_nm0_nv0_01.jpg` … `_29.jpg` | รับ 29 แถว |
| TC-G1-4 | ชุดปกติ 30 ไฟล์ `_01` … `_30` | รับ 30 แถว · ได้สถานะสุดท้ายครบภายใน 60 วินาที |
| TC-G1-5 | ชุดปกติ 31 ไฟล์ `_01` … `_31` | ปฏิเสธทั้งชุด · `submit-error` · เพิ่ม 0 แถว |

### G2 · ขนาดและชนิดไฟล์

| TC | ข้อมูล | ผลที่คาด |
|---|---|---|
| TC-G2-1 | `p5_nh0_nm0_nv0_lt.jpg` JPEG ขนาด **5,242,879** ไบต์ (เติมไบต์หลัง EOI) | รับ |
| TC-G2-2 | `p5_nh0_nm0_nv0_eq.jpg` JPEG ขนาด **5,242,880** ไบต์ (= 5 × 1024 × 1024) | รับ |
| TC-G2-3 | `p5_nh0_nm0_nv0_gt.jpg` JPEG ขนาด **5,242,881** ไบต์ + JPEG ปกติ 1 ไฟล์ในชุดเดียวกัน | ปฏิเสธทั้งชุด · เพิ่ม 0 แถว |
| TC-G2-4 | `p5_nh0_nm0_nv0_png.png` PNG จริง 640 × 640 | รับ |
| TC-G2-5 | `p5_nh0_nm0_nv0_fake.jpg` (ไฟล์ข้อความ) + JPEG ปกติ 2 ไฟล์ | ปฏิเสธทั้งชุด · เพิ่ม 0 แถว |

### G3 · ชุดด่วน

| TC | ข้อมูล | ผลที่คาด |
|---|---|---|
| TC-G3-1 | ติ๊ก `submit-urgent` · 4 ไฟล์ `p5_nh0_nm0_nv0_u1..u4.jpg` | รับ · ทุกแถว `data-urgent="true"` |
| TC-G3-2 | ติ๊ก `submit-urgent` · 5 ไฟล์ `_u1..u5` | รับ · ทุกแถว `data-urgent="true"` |
| TC-G3-3 | ติ๊ก `submit-urgent` · 6 ไฟล์ `_u1..u6` | ปฏิเสธทั้งชุด · `submit-error` · เพิ่ม 0 แถว |

### G4 · ลำดับ 4 : 1

| TC | ข้อมูล | ผลที่คาด (`data-seq`) |
|---|---|---|
| TC-G4-1 | `paused=true` → ชุดปกติ 10 ไฟล์ `p5_nh0_nm0_nv0_n01..n10.jpg` → ชุดด่วน 5 ไฟล์ `_u01..u05` → ชุดด่วน 5 ไฟล์ `_u06..u10` → `paused=false` | 1–4 = `u01..u04` · 5 = `n01` · 6–9 = `u05..u08` · 10 = `n02` · 11–12 = `u09..u10` · 13–20 = `n03..n10` · ด่วนติดกัน 3 (seq 3) → seq 4 ยังเป็นด่วน · ด่วนติดกัน 4 → ถัดไปเป็นปกติ · ด่วนครบ 10 ก่อนปกติรายการที่ 3 |
| TC-G4-2 | reset · `paused=true` → ชุดด่วน 5 ไฟล์ + ชุดด่วน 1 ไฟล์ (ไม่มีปกติรอ) → `paused=false` | seq 1–6 เป็นด่วนทั้งหมดติดกัน (ไม่มีปกติรอ → ไม่จำกัด) |

### G5 · ลองซ้ำ 3 ครั้ง

| TC | ข้อมูล | ผลที่คาด |
|---|---|---|
| TC-G5-1 | ชุด 3 ไฟล์: `p5_nh0_nm0_nv0_ok.jpg` · `p5_nh0_nm0_nv0_fail2.jpg` · `p5_nh0_nm0_nv0_poison.jpg` | `ok` → `OK` `data-attempts=1` · `fail2` (ล้ม 2 ครั้ง ครั้งที่ 3 สำเร็จ) → `OK` `data-attempts=3` · `poison` (ล้ม 3 ครั้ง) → `ERROR` `data-attempts=3` · ไม่มีครั้งที่ 4 (ใน `nginx_access.log` มี `/predict` ของ `poison` 3 บรรทัด) |
| TC-G5-2 | ส่ง `p5_nh0_nm0_nv0_poison.jpg` ซ้ำเป็นชุดใหม่ | เป็นรายการใหม่ `attempts` เริ่มนับใหม่ · ได้ `ERROR` `data-attempts=3` อีกครั้ง |

### G6 · เพดาน 429

| TC | ข้อมูล | ผลที่คาด |
|---|---|---|
| TC-G6-1 | reset · `paused=true` · ส่งชุดปกติ 30 × 5 = 150 และ 20 = 170 รายการ (สลับ `staff1`/`staff2`) · จากนั้นชุดปกติ n = 29 | P + n = **199** → รับ |
| TC-G6-2 | ต่อจาก TC-G6-1 ส่งชุดปกติ n = 1 | P + n = **200** → รับ · `telemetry-pending` = 200 |
| TC-G6-3 | ต่อจาก TC-G6-2 ส่งชุดปกติ n = 1 | P + n = **201** → HTTP **429** · `Retry-After: 60` · `submit-error` · P ยังเป็น 200 |
| TC-G6-4 | ต่อจาก TC-G6-2 ส่งชุดปกติ n = 8 / 9 / 17 แยกกัน | P + n = 208 → 429 `Retry-After: 60` · 209 → 429 `Retry-After: 120` · 217 → 429 `Retry-After: 180` |
| TC-G6-5 | ต่อจาก TC-G6-2 ส่งชุด **ด่วน** 5 ไฟล์ | รับ (ไม่ถูกนับใน P และไม่ถูกปฏิเสธ) · `telemetry-pending` ยัง 200 |

### G8 · การแก้ผล (`reviewer1` · รายการเดิม `p5_nh0_nm1_nv0_g8.jpg` = `WARN` → ขอเปลี่ยนเป็น `OK`)

| TC | เหตุผล | ความยาว (code point หลัง trim) | ผลที่คาด |
|---|---|---|---|
| TC-G8-1 | `ผ่าน` | 4 | ปฏิเสธ · `override-error` |
| TC-G8-2 | `123456789` | **9** | ปฏิเสธ · `override-error` · ยังเป็น `WARN` |
| TC-G8-3 | `  1234567890  ` | **10** | รับ · `data-status="OK"` · `data-original-status="WARN"` |
| TC-G8-4 | `12345678901` | **11** | รับ · `data-original-status` ยังเป็น `WARN` |
| TC-G8-5 | `staff1` / `admin1` พยายามแก้ผล | — | ไม่เห็น `override-open` · API ตอบ 403 |

### G9 · G10 · G11 · รายงาน (ไซต์ `U1` วันเดียวกันตาม Asia/Bangkok · แต่ละกรณีเริ่มจาก reset)

| TC | ข้อมูล | ok_rate | `data-alert` |
|---|---|---|---|
| TC-G10-1 | 62 `OK` (`p5_nh0_nm0_nv0_*`) + 7 `WARN` (`p5_nh0_nm1_nv0_*`) · D = 69 · 62 ÷ 69 = 89.855% | **89.9** | **`red`** |
| TC-G10-2 | 9 `OK` + 1 `WARN` · D = 10 | **90.0** | **`none`** |
| TC-G10-3 | 64 `OK` + 7 `WARN` · D = 71 · 64 ÷ 71 = 90.141% | **90.1** | **`none`** |
| TC-G9-1 | TC-G10-2 + 1 `INVALID` (`p0_nh0_nm0_nv0_x.jpg`) + 1 `ERROR` (`p5_nh0_nm0_nv0_poison.jpg`) | `90.0` (ไม่นับ `INVALID` `ERROR`) · `data-total=12` · `data-n-invalid=1` · `data-n-error=1` | `none` |
| TC-G9-2 | ต่อจาก TC-G9-1 `reviewer1` แก้ `OK` 1 รายการเป็น `WARN` | `80.0` · `data-total` ยัง 12 | `red` |
| TC-G9-3 | มีเฉพาะ 1 `INVALID` + 1 `ERROR` (ตัวหาร 0) | `NA` | `none` |
| TC-G9-4 | unit test ฟังก์ชันปัด: OK/D = 1799/2000 (89.95%) · 17988/20000 (89.94%) · 17992/20000 (89.96%) | `90.0` · `89.9` · `90.0` | `none` · `red` · `none` |
| TC-G11-1 | ดาวน์โหลด `report-export-csv` หลัง TC-G9-1 | หัว `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · แถว `U1` = `…,12,9,1,0,1,1,90.0` ตรงกับ `report-row` |

### G12 · สิทธิ์

| TC | ข้อมูล | ผลที่คาด |
|---|---|---|
| TC-G12-1 | `staff1` ส่ง `p5_nh0_nm0_nv0_s1.jpg` · `staff2` เปิด `/results` | `staff2` ไม่เห็นแถว `data-unit="U1"` |
| TC-G12-2 | `admin1` เปิด `/submit` และเรียก `POST /api/submit` · เรียก API แก้ผล | พากลับ `/login` หรือ 403 |
| TC-G12-3 | `staff1` เปิด `/telemetry` | พากลับ `/login` หรือ 403 |
| TC-G12-4 | `reviewer1` เปิด `/results` และ `/report` | เห็นทั้ง `U1` และ `U2` |

---

## 4. ข้อมูลทดสอบระบบ (V1 · V15 · V16)

| TC | ข้อมูล | ผลที่คาด |
|---|---|---|
| TC-SYS-1 | 3 คำสั่งเปิดระบบในโฟลเดอร์ใหม่ | `/api/health` 200 `{"status":"ok"}` ภายใน 600 วินาที · `build-stamp` แสดง `hw-9a-3j9y6x` และ `mock` |
| TC-SYS-2 | ล็อกอิน 4 บัญชีด้วย `Hw-test-pass` · `staff1` ด้วยรหัส `wrong-pass` | เข้าได้ 4 บัญชี · รหัสผิดแสดง `login-error` |
| TC-SYS-3 | ส่ง 30 ไฟล์ `p5_nh0_nm0_nv0_01..30.jpg` | `upstream-row` 2 แถว `data-count` > 0 ทั้งคู่ · `hw/app/logs/nginx_access.log` มี upstream 2 ที่อยู่ |
| TC-SYS-4 | `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 ไฟล์ `p5_nh0_nm0_nv0_f01..f20.jpg` | ได้ `OK` ครบ 20 (ไม่มี `ERROR`) · `upstream-row` ของ `mock-ai-1` เป็น `down` |
