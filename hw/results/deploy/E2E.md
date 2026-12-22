# C1 · E2E ผ่านเว็บบนเครื่องเรา (AI_MODE=gpu) · ป้ายเครื่อง hw-9a-3j9y6x · instance 67089000

เวลา (UTC): 2026-12-21T08:02:04Z · เว็บ http://127.0.0.1:3430 → SSH tunnel → NGINX :8080 (แบบที่ 3 · 8 server บน 2 GPU)

10 รายการแรกของ ORDER = sorted(ids, key=sha256(f'{nonce}:{id}')) · nonce 3j9y6xnf60ie

| # | id | สถานะ | P | NH | NM | NV | request_id | x_upstream | พบใน nginx_access.log |
|---|---|---|---|---|---|---|---|---|---|
| 1 | bce86afc | ALERT | 1 | 1 | 0 | 1 | `b9f76348b7d3d3e5b9ffc1ff2b67d365` | 127.0.0.1:8203 | ใช่ |
| 2 | 667e817d | OK | 1 | 0 | 0 | 0 | `b41c1a4033ea05e09e1b1cc2a776835e` | 127.0.0.1:8101 | ใช่ |
| 3 | bbf10730 | ALERT | 1 | 1 | 0 | 1 | `1dbca5ba5f05589982a9a24ed61432fb` | 127.0.0.1:8102 | ใช่ |
| 4 | 26e0727d | INVALID | 0 | 0 | 0 | 0 | `5dc429c7037223dbb4e8c1d36de9e931` | 127.0.0.1:8201 | ใช่ |
| 5 | 3a5d910e | INVALID | 21 | 0 | 7 | 9 | `c33a219f123dd68bc03f7d9abe39e0cd` | 127.0.0.1:8103 | ใช่ |
| 6 | 116f4358 | WARN | 1 | 0 | 1 | 0 | `e5c45758ab1a129286e0a3e7af8af9d4` | 127.0.0.1:8202 | ใช่ |
| 7 | 86da41ea | OK | 1 | 0 | 0 | 0 | `8a2e15dadcd0eed520a894382f819fcf` | 127.0.0.1:8104 | ใช่ |
| 8 | 62bbd8db | ALERT | 1 | 0 | 0 | 1 | `6676038696fb538b9f36bcebfc77fac5` | 127.0.0.1:8204 | ใช่ |
| 9 | 77e8d8d4 | INVALID | 0 | 0 | 0 | 0 | `103ed06b609f6e99082d74d9748acfc4` | 127.0.0.1:8203 | ใช่ |
| 10 | fab2bbcb | INVALID | 0 | 0 | 0 | 0 | `13e71366d32e899549c2c15d93c56dc8` | 127.0.0.1:8201 | ใช่ |

สรุป: request_id พบใน nginx_access.log 10/10 · กลุ่ม GPU ที่รับงาน: GPU0 (81xx), GPU1 (82xx)
