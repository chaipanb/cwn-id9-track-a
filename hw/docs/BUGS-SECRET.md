# BUGS-SECRET · `BUG_MODE=1` · SiteGate (แทร็ก A ข้อ 7)

> **เอกสารลับสำหรับระยะ D5 และ V17** — ห้ามเปิดอ่านก่อนรันชุดทดสอบ Bug Hunt (D5) · ห้ามมีคำใบ้ของบั๊กบนหน้าเว็บ ในล็อก หรือในข้อความตอบกลับของ API

**ป้ายเครื่อง:** `hw-9a-3j9y6x`
**กติกาที่เลือก:** 3 ข้อจากกลุ่มที่โจทย์อนุญาต (R1–R4 และ G3–G6) → **R2 · R4 · G3** · ทุกข้อผิดที่ **ค่าขอบ** (off-by-one)
**กลไก:** อ่าน `BUG_MODE` ที่เดียวใน `web/lib/rules.ts` · `BUG_MODE=0` หรือไม่ตั้งค่า → ถูกทั้งหมด · `BUG_MODE=1` → ผิด 3 ข้อนี้พร้อมกัน

---

## ตาราง 3 บั๊ก

| # | กติกา | กติกาที่ถูก (`BUG_MODE=0`) | พฤติกรรมที่ผิด (`BUG_MODE=1`) | ค่าขอบที่เผยบั๊ก | จุดที่ยังถูก (บั๊กซ่อนอยู่) | TC / ชุดตรวจที่จับได้ |
|---|---|---|---|---|---|---|
| **BUG-1** | **R2** หน้ากาก (เส้น NM = 2) | NM = 1 → `WARN` · **NM ≥ 2 → `ALERT`** | เปลี่ยนเป็น **NM ≥ 3 → `ALERT`** และ NM = 2 ตกไปเป็น `WARN` (เงื่อนไข WARN กลายเป็น `1 ≤ NM ≤ 2`) | `p5_nh0_nm2_nv0.jpg` (NM = 2) ควรได้ **`ALERT`** แต่ได้ **`WARN`** | NM = 0 → `OK` · NM = 1 → `WARN` · NM = 3 → `ALERT` ยังถูก | TC-R2-3 · V3 (ผิดทั้งจุด "สูงกว่า" ของเส้น NM = 1 และจุด "เท่ากับ" ของเส้น NM = 2) |
| **BUG-2** | **R4** จำนวนคน (เส้น P = 16) | P = 0 หรือ **P ≥ 16 → `INVALID`** | เปลี่ยนเป็น P = 0 หรือ **P ≥ 17 → `INVALID`** | `p16_nh0_nm0_nv0.jpg` (P = 16) ควรได้ **`INVALID`** แต่ได้ **`OK`** | P = 0 → `INVALID` · P = 1, 2, 15 → `OK` · P = 17 → `INVALID` ยังถูก | TC-R4-5 · V5 (และ TC-PRI-1 `p16_nh1_nm0_nv0` ได้ `ALERT` แทน `INVALID` → V6) |
| **BUG-3** | **G3** ชุดด่วน (เส้น 5 รายการ) | ชุดด่วน **≤ 5 รายการ → รับ** · 6 → ปฏิเสธทั้งชุด | เพดานเปลี่ยนเป็น **≤ 6** ชุดด่วน 6 รายการถูกรับ | ชุดด่วน 6 ไฟล์ `p5_nh0_nm0_nv0_u1..u6.jpg` ควร **ปฏิเสธ** (`submit-error` · 0 แถว) แต่ **รับ 6 แถว** | ชุดด่วน 4 และ 5 → รับ · 7 → ปฏิเสธ ยังถูก | TC-G3-3 · V8 |

---

## รูปแบบในโค้ด (`web/lib/rules.ts`)

```ts
const MODE: 0 | 1 = process.env.BUG_MODE?.trim() === '1' ? 1 : 0;

// BUG-1 · R2 เส้น NM = 2 : ปกติ ALERT เมื่อ NM >= 2 · BUG_MODE=1 → NM >= 3
export const MASK_ALERT_MIN = 2;
const maskAlertMin = MASK_ALERT_MIN + MODE;

// BUG-2 · R4 เส้น P = 16 : ปกติ INVALID เมื่อ P >= 16 · BUG_MODE=1 → P >= 17
export const PERSON_INVALID_MIN = 16;
const personInvalidMin = PERSON_INVALID_MIN + MODE;

// BUG-3 · G3 เส้น 5 : ปกติชุดด่วน <= 5 · BUG_MODE=1 → <= 6
export const MAX_URGENT_BATCH = 5;
export const maxUrgentBatch = MAX_URGENT_BATCH + MODE;

export function evaluate(P: number, NH: number, NM: number, NV: number) {
  if (P === 0 || P >= personInvalidMin) return 'INVALID';            // R4
  if (NH >= 1) return 'ALERT';                                       // R1
  if (NM >= maskAlertMin) return 'ALERT';                            // R2
  if (NV >= 1 && NV * 100 > 50 * P) return 'ALERT';                  // R3
  if (NM >= 1) return 'WARN';                                        // R2 (NM = 1 · หรือ NM = 2 เมื่อ BUG_MODE=1)
  if (NV >= 1 && NV * 100 <= 50 * P) return 'WARN';                  // R3
  return 'OK';
}
```

- ฝั่ง client ไม่ hardcode เพดาน 5 · `/submit` ส่งคำขอให้ API ตรวจด้วย `maxUrgentBatch` เพื่อให้บั๊กเห็นผ่าน UI จริงเมื่อรัน Playwright
- บั๊กไม่ทำให้กรณีทั่วไปพัง: ภาพปกติ (`gate.jpg` → `OK`) ยังผ่าน V1 · G4 G5 G6 ยังถูก

## การตรวจว่าตรงเกณฑ์

1. 3 ข้ออยู่ในกลุ่มที่อนุญาต: R2 · R4 (กลุ่ม R1–R4) และ G3 (กลุ่ม G3–G6)
2. ทุกข้อผิดที่ค่าขอบพอดี 1 จุด (off-by-one) และจุดอื่นของเส้นเดียวกันยังถูก
3. เปิดเว็บด้วย `BUG_MODE=1` → ชุดทดสอบผู้สอนไม่ผ่าน V3 (R2) · V5 (R4) · V8 (G3) = **3 กติกา** ตาม V17
4. TC ที่ควรจับได้ในระยะ D5: TC-R2-3 · TC-R4-5 · TC-G3-3 (และ TC-PRI-1)
