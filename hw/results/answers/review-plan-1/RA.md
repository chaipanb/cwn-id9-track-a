I found 18 problems in the plan: 4 high, 8 medium and 6 low. All 4 high-severity ones are fixed in `test/TEST-PLAN.md`, and I wrote `test/PLAN-REVIEW.md` in Thai with the two header lines, the findings table, the `ผลการแก้` column and a summary. I only edited the plan. The app code and `tc.spec.js` are unchanged, and none of the new or changed test cases has been run.

| Severity | Count | Fixed |
|---|---|---|
| สูง | 4 | 4 — all high fixed: **yes** |
| กลาง | 8 | 8 (PR-12 is fixed in the plan only; the test file still needs changing) |
| ต่ำ | 6 | 5 (PR-18 left alone: it is phase D1 work) |
| **Total** | **18** | **17** |

**What was already correct:**
- All 18 minimum test cases are present and marked `[MINIMUM]`.
- Every R1–R4 boundary value matches the problem file exactly, with no off-by-one.
- Every FR and BR has at least one test case.
- The Exit Criteria are numeric.
- Every automation name matches a real test in `tc.spec.js`.
- There are 4 charters, each with Explore, With and To discover.

**The 4 high-severity findings:**
- **PR-01 (G4):** TC-G4-1 never reached the 4-in-a-row urgent limit (it used only 2 normal + 2 urgent). It now uses 10 normal + 5 + 5 urgent with the exact `data-seq` expected at each position. I added TC-G4-2 for the case where no normal work is waiting.
- **PR-02 (G6):** The 199 point was never tested, and there was no test case for the `Retry-After` formula (208/209/217 → 60/120/180) or for urgent batches being exempt from the cap. This is now split into TC-G6-1 to TC-G6-5.
- **PR-03 (G9):** The plan said it covered D=0 → `NA`, rounding at 89.94/89.95/89.96, overrides and Bangkok dates, but no test case did. I added TC-G9-2 to TC-G9-5.
- **PR-04 (G10):** The automated test only checks the 89.9 → red point. It also sends 69 files in one batch, which the 30-file batch limit (G1) rejects, so it fails even when the website is correct. This is now split into TC-G10-1/2/3, with sends of 30 files or fewer per batch.

The plan grew from 51 to 74 test cases: 15 new and 8 from splitting existing ones. No test case was deleted. I rebuilt the traceability matrix, defined Must = 69 and Should = 5, and set the pass target to at least 71 of 74.

**Still open, in `tc.spec.js` (phase D4, outside what I was allowed to change):**
- The checks for TC-G12-2 and G12-3 accept `/telemetry` and `/submit` as valid URLs, so they pass even when an unauthorised user gets into the page.
- The script names each GIF after the first test case ID in the test name, so tests that cover several IDs produce only one GIF. Every test case needs its own GIF for D4a.
- TC-G10-1 needs to send files in batches of 30 or fewer.
- 32 test cases have no automated test yet; the plan's new "ช่องว่าง automation" section lists them.