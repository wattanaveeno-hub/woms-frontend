/**
 * Full QA 16 ธ.ค. 2569 — frontend (unit)
 *   QA-012 (Low/security): ไม่ส่ง header X-Powered-By (next.config poweredByHeader: false)
 *   QA-017 (Low): คำทักทาย "สวัสดีคุณ/สวัสดีช่าง" เว้นวรรคเมื่อชื่อขึ้นต้นด้วยอักษรที่ไม่ใช่ไทย
 *   QA-020 (Low): /quotations ไม่เปิดที่ขั้นที่ว่างเมื่อผู้ใช้ไม่ได้เลือกขั้นเอง
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { greet } from "../src/lib/greeting.ts";
import { quotationStageFallback } from "../src/lib/quotationStage.ts";

const require = createRequire(import.meta.url);

test("QA012-1 next.config ปิด poweredByHeader", () => {
  const cfg = require("../next.config.js");
  assert.equal(cfg.poweredByHeader, false);
});

test("QA017-1 greet: ชื่อไทยต่อกัน · ชื่ออังกฤษ/ตัวเลขเว้นวรรค · ไม่มีชื่อ = คำนำหน้าอย่างเดียวไม่มีช่องว่างท้าย", () => {
  assert.equal(greet("สวัสดีคุณ", "สมชาย"), "สวัสดีคุณสมชาย");
  assert.equal(greet("สวัสดีคุณ", "QA qa-sales-01"), "สวัสดีคุณ QA qa-sales-01");
  assert.equal(greet("สวัสดีช่าง", "QA qa-tech-01"), "สวัสดีช่าง QA qa-tech-01");
  assert.equal(greet("สวัสดีคุณ", "  "), "สวัสดีคุณ");
  assert.equal(greet("สวัสดีคุณ", undefined), "สวัสดีคุณ");
});

test("QA020-1 ขั้นเริ่มต้น (ไม่ได้เลือกเอง) ว่าง แต่ขั้นอื่นมีใบ → แสดงทั้งหมด · เลือกเอง/ยังโหลดไม่เสร็จ/ขั้นเริ่มต้นมีใบ → ไม่เปลี่ยน", () => {
  const st = { draft: { count: 3 }, sent: { count: 0 }, accepted: { count: 7 }, opened: { count: 0 }, lost: { count: 0 }, cancelled: { count: 0 } };
  assert.equal(quotationStageFallback({ explicit: false, current: "sent", stages: st }), "all");
  assert.equal(quotationStageFallback({ explicit: true, current: "sent", stages: st }), null);
  assert.equal(quotationStageFallback({ explicit: false, current: "sent", stages: null }), null);
  assert.equal(quotationStageFallback({ explicit: false, current: "sent", stages: { ...st, sent: { count: 2 } } }), null);
  const none = Object.fromEntries(Object.keys(st).map((k) => [k, { count: 0 }]));
  assert.equal(quotationStageFallback({ explicit: false, current: "sent", stages: none }), null);
});
