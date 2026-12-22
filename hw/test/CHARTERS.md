# Test Charters · SiteGate (Track A, Problem 7)

สภาพแวดล้อม: โหมดจำลอง `AI_MODE=mock`, เว็บ `http://127.0.0.1:3430`, ใช้บัญชีทดสอบใน `TEST-DATA.md`; รีเซ็ตข้อมูลก่อน charter แต่ละใบ

## Charter 1 — กติกาสถานะจากภาพ

- **Explore:** ผลการแปลงจำนวนคนและอุปกรณ์เป็นสถานะ `OK/WARN/ALERT/INVALID` รวมถึงกรณีชนกัน
- **With:** ภาพ mock ตาม `TEST-DATA.md` ตาราง R1–R4 และ G7, หน้า `/submit` และ `/results`, `staff1`
- **To discover:** ค่าขอบและลำดับความสำคัญแสดงสถานะตรงตามกติกาหรือไม่ และแถวผลเก็บ P/NH/NM/NV ตรงหรือไม่
- **Timebox:** 30 นาที
- **Risks:** เปรียบเทียบอัตราส่วนผิดที่ 50%, ใช้สถานะรองแทน `INVALID`, parser ชื่อไฟล์ตีความค่าผิด
- **ผลที่คาด:** ทุกค่าขอบ R1–R4 และตัวอย่าง G7 ได้สถานะตามตารางในโจทย์; ไม่เข้ากติกาเป็น `OK`
- **ผลที่พบ:** [บันทึก Charter 1](EXPLORATION.md#charter-1)

## Charter 2 — การส่งชุดและการควบคุมคิว

- **Explore:** ชุดปกติ/ด่วน, ชนิดและขนาดไฟล์, การปฏิเสธแบบ atomic, fairness 4:1, เพดานคิวและ Retry-After
- **With:** `TEST-DATA.md` หมวด G1–G6, `staff1`/`staff2`, `admin1` สำหรับ telemetry, Dispatcher หยุด/เริ่มได้
- **To discover:** ขอบเขตชุดทุกค่า, ไม่มีแถวหลงเหลือเมื่อปฏิเสธ, ลำดับ `data-seq` และนโยบาย retry เป็นไปตามข้อกำหนดหรือไม่
- **Timebox:** 35 นาที
- **Risks:** การตรวจบางส่วนก่อน insert ทำให้ข้อมูลค้าง, งานด่วนกลบงานปกติ, Retry-After คำนวณผิด
- **ผลที่คาด:** 1–30 ภาพปกติและ 1–5 ภาพด่วนรับได้; เกินขอบปฏิเสธทั้งชุด; queue ปกติรับได้ถึง 200 และรายการที่ 201 ตอบ 429 ตามสูตร
- **ผลที่พบ:** [บันทึก Charter 2](EXPLORATION.md#charter-2)

## Charter 3 — สิทธิ์ การแก้ผล และรายงาน

- **Explore:** แยกข้อมูลตามไซต์และบทบาท, override, รายงานตามวันไทย, อัตราปกติ/สีแดง และ CSV
- **With:** `staff1`, `staff2`, `reviewer1`, `admin1`; `TEST-DATA.md` G8–G12; `/results`, `/report`, `/telemetry`
- **To discover:** ข้อมูลที่มองเห็น, ประวัติสถานะต้นฉบับ, การนับ/ปัดค่า/สี และ CSV ตรงกันหรือไม่
- **Timebox:** 30 นาที
- **Risks:** เปิดเผยข้อมูลข้ามไซต์, override ทับค่าเดิม, นับ INVALID/ERROR ในตัวหาร, เปลี่ยนสีที่ 90.0
- **ผลที่คาด:** จำกัดสิทธิ์ตรงบทบาท; เหตุผลหลัง trim ต้อง ≥10 code points; `ok_rate` ปัดครึ่งขึ้น 1 ตำแหน่ง; ต่ำกว่า 90.0 เป็นแดง; CSV ตรงแถวรายงาน
- **ผลที่พบ:** [บันทึก Charter 3](EXPLORATION.md#charter-3)

## Charter 4 — การตอบสนองของระบบจำลองและความพร้อมใช้

- **Explore:** health/build stamp, test API, retries, upstream distribution และ failover ในเว็บจำลอง
- **With:** `AI_MODE=mock`, `MOCK_DELAY_MS=200`, `TEST-DATA.md` หมวดระบบ, Playwright และ logs; ห้ามดู secret bug oracle
- **To discover:** เริ่มระบบ/ตรวจสุขภาพได้, จำลอง upstream มีปัญหาแล้วระบบกู้คำขอ, หลักฐาน status และ routing เพียงพอหรือไม่
- **Timebox:** 25 นาที
- **Risks:** false positive จาก state ค้าง, timeout, upstream หนึ่งตัวไม่รับโหลด, API ทดสอบเปิดโดยไม่มี key
- **ผลที่คาด:** `/api/health` ตอบ 200 ภายใน 600 วินาที; failover โหมดจำลองส่ง 20 รายการแล้วไม่มี `ERROR`; API ทดสอบต้องมี `X-Test-Key`
- **ผลที่พบ:** [บันทึก Charter 4](EXPLORATION.md#charter-4)
