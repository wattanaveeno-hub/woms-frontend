/**
 * Full QA 16 ธ.ค. 2569 รอบ 3 — QA-026: ค่าที่หน้าเว็บเติมเองจากใบเสนอราคา (ชื่องานของคิว) ต้องไม่เกินเพดานปลายทาง
 *   คิว jobName ≤ 200 · ใบงาน jobName ≤ 300 · ใบเสนอราคา customerName ≤ 200 (backend)
 */
import test from "node:test";
import assert from "node:assert/strict";
import { fitText, TEXT_LIMITS, queueJobNameFromQuotation } from "../src/lib/textLimit.ts";

test("QA026-FE-1 fitText: สั้นกว่าเพดาน = เดิม · ยาวกว่า = ตัดแล้วจบด้วย … ยาวเท่าเพดาน · นับตัวอักษรไทยถูก", () => {
  assert.equal(fitText("QA ลูกค้า", 200), "QA ลูกค้า");
  const t = fitText("ก".repeat(300), 200);
  assert.equal(Array.from(t).length, 200);
  assert.ok(t.endsWith("…"));
  assert.equal(fitText(undefined, 10), "");
});

test("QA026-FE-2 ชื่องานของคิวจากใบเสนอราคา ≤ เพดานคิว (ใบเดิมที่ชื่อลูกค้า 300 ตัว)", () => {
  assert.equal(TEXT_LIMITS.queueJobName, 200);
  assert.ok(Array.from(queueJobNameFromQuotation("ก".repeat(300))).length <= 200);
  assert.equal(queueJobNameFromQuotation("QA ลูกค้า"), "QA ลูกค้า");
});
