จัดทำเอกสารแล้ว:

- [CHARTERS.md](/workspace/plans/hw9a-sitegate/app/test/CHARTERS.md) — 4 charters ครบช่อง Explore / With / To discover, timebox, risks, ผลที่คาด และ “รอสำรวจ”
- [TEST-PLAN.md](/workspace/plans/hw9a-sitegate/app/test/TEST-PLAN.md) — 51 TC, รวมขั้นต่ำจากโจทย์ครบ 18/18 พร้อม traceability และ numeric exit criteria

**FR/BR ที่ไม่มี Test Case: ไม่มี** — ครอบคลุม FR-01–FR-17 และ BR-G1–G12, BR-R1–R4

ชุด Playwright ปัจจุบันมี 41 tests และมีช่องว่างที่ระบุไว้ในแผน: ยังไม่พิสูจน์ G4 fairness 4:1 โดยตรง หรือสูตร Retry-After ที่ 208/209/217; FR-16/FR-17 ต้องตรวจ artifacts และ benchmark แยกจากเว็บจำลอง ไม่ได้รัน test ตามคำสั่งที่มีในงาน