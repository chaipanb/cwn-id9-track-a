# BUG-HUNT · SiteGate (แทร็ก A ข้อ 7) · `hw-9a-3j9y6x`

## สรุป

**จับได้ 3 จาก 3 บั๊ก** ด้วยชุดทดสอบ Playwright ชุดเดียวกับรอบปกติ (74 เทสต์ ครอบคลุม 74 Test Case ของ `TEST-PLAN.md`)

| รอบ | เว็บ | ผล | หลักฐาน |
|---|---|---|---|
| ปกติ | `BUG_MODE=0` | ดู `TEST-REPORT.md` (ผลรายข้อ) | `test/evidence/run-final.json` · `test/evidence/run-final.txt` · GIF ใน `evidence/gif/` |
| Bug Hunt | `BUG_MODE=1` (ตัวแปรเดียวที่เปลี่ยน) | 68 ผ่าน · 6 ไม่ผ่าน · ใช้เวลา 12.2 นาที | `test/evidence/bughunt/run-bugmode1.json` · `run-bugmode1.txt` · GIF ของข้อที่ไม่ผ่านใน `bughunt/gif/` (TC-PRI-1 · TC-G3-3 · TC-SYS-5 · TC-BUG-1 · ไม่ใส่ TC-R2-3 และ TC-R4-5 เพราะไฟล์ใหญ่ 3.0–3.1 MB เกินเพดาน 3 MB · ผลของ 2 ข้อนี้อยู่ใน `run-bugmode1.json`/`.txt`) |

วิธีรัน: ปิดเว็บแล้วเปิดใหม่ด้วย `BUG_MODE=1` (`docker compose up -d web`) → รันทั้งชุด `test/e2e/tc.spec.js` → เก็บผลใน `test/evidence/bughunt/` → คืนค่าเป็น `BUG_MODE=0` แล้วจึงเปิด `BUGS-SECRET.md` มาเทียบ (ไม่ได้เปิดดูก่อนรัน)

## เทียบกับ BUGS-SECRET.md

| บั๊ก | กติกา · ค่าขอบ | TC ที่จับได้ | ผลที่คาด → ผลที่ได้ (รอบ `BUG_MODE=1`) | จับได้ |
|---|---|---|---|---|
| BUG-1 | R2 หน้ากาก NM = 2 | **TC-R2-3** (`p5_nh0_nm2_nv0.jpg`) | `ALERT` → `WARN` | ใช่ |
| BUG-2 | R4 จำนวนคน P = 16 | **TC-R4-5** (`p16_nh0_nm0_nv0.jpg`) · และ **TC-PRI-1** (`p16_nh1_nm0_nv0.jpg`) | `INVALID` → `OK` · `INVALID` → `ALERT` | ใช่ |
| BUG-3 | G3 ชุดด่วน 6 รายการ | **TC-G3-3** (ชุดด่วน 6 ไฟล์) | `submit-error` แสดง + 0 แถว → ไม่มี `submit-error` (ชุดถูกรับ) | ใช่ |

ค่าขอบที่อยู่รอบบั๊กยังผ่านในรอบ `BUG_MODE=1` ตามที่ BUGS-SECRET ระบุว่า "จุดที่ยังถูก": TC-R2-1 · TC-R2-2 · TC-R2-4 (NM = 0, 1, 3) · TC-R4-1 · TC-R4-2 · TC-R4-3 · TC-R4-4 · TC-R4-6 (P = 0, 1, 2, 15, 17) · TC-G3-1 · TC-G3-2 (ชุดด่วน 4, 5) → ยืนยันว่าเทสต์แยกค่าขอบได้ตรงจุด

## ข้อที่ไม่ผ่านในรอบ BUG_MODE=1 ที่ไม่ใช่บั๊กที่ฝัง

| TC | สาเหตุ | หมวด |
|---|---|---|
| TC-SYS-5 | อ่านผล Failover จริงจากเครื่อง GPU: สคริปต์ `failover_test.py` เปิดกลุ่ม GPU 1 กลับ (รีสตาร์ททั้ง cluster รวม NGINX) ที่วินาที 43.8 แทนที่จะรอถึง 90 → error ช่วง [40, 90) = 34,990 (ConnectionRefused ที่ NGINX) · ไม่เกี่ยวกับ `BUG_MODE` (ไม่ผ่านเหมือนกันในรอบปกติ) | สคริปต์ผิด (สคริปต์ Failover บน GPU) |
| TC-BUG-1 | รอบนี้รันก่อนเขียนไฟล์นี้ เทสต์จึงหา `BUG-HUNT.md` ไม่พบ · รอบปกติหลังเขียนไฟล์แล้วผ่าน | สคริปต์ผิด (ลำดับการรัน) |

## ข้อที่จับไม่ได้

ไม่มี: จับได้ครบ 3 บั๊ก
