import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeQuery, queryHint, resultSummary, sectionsFor, SEARCH_SECTIONS } from "../src/lib/globalSearch.ts";

test("FB-14 normalizeQuery: ตัดช่องว่าง · ช่องว่างซ้ำ · เลขไทย → อารบิก · จำกัดความยาว", () => {
  assert.equal(normalizeQuery("  JN-2026-๐๑๘๑  "), "JN-2026-0181");
  assert.equal(normalizeQuery("ร้าน   ทดสอบ\tสาขา"), "ร้าน ทดสอบ สาขา");
  assert.equal(normalizeQuery("๐๘๑-๒๓๔-๕๖๗๘"), "081-234-5678");
  assert.equal(normalizeQuery("x".repeat(300)).length, 100);
  assert.equal(normalizeQuery(undefined as unknown as string), "");
});

test("FB-14 queryHint: ว่าง / สั้นไป / พร้อมค้น", () => {
  assert.match(queryHint(""), /พิมพ์เลขงาน/);
  assert.match(queryHint(" a "), /อย่างน้อย 2/);
  assert.equal(queryHint("ab"), "");
});

test("FB-14 sectionsFor: แสดงเฉพาะหมวดที่มีสิทธิ์ (ช่างไม่เห็นสัญญา/ใบเสนอราคา)", () => {
  const tech = new Set(["jobs:view", "svcqueue:view"]);
  assert.deepEqual(sectionsFor((p) => tech.has(p)).map((s) => s.key), ["jobs", "queues"]);
  assert.equal(sectionsFor(() => true).length, SEARCH_SECTIONS.length);
  assert.equal(sectionsFor(() => false).length, 0);
});

test("FB-14 listHref: ส่งคำค้นแบบ encode ไปหน้ารายการเต็ม", () => {
  const job = SEARCH_SECTIONS.find((s) => s.key === "jobs")!;
  assert.equal(job.listHref("ร้าน & co"), "/jobs?status=ALL&q=%E0%B8%A3%E0%B9%89%E0%B8%B2%E0%B8%99%20%26%20co");
  assert.equal(SEARCH_SECTIONS.find((s) => s.key === "quotations")!.listHref("Q1"), "/quotations?stage=all&q=Q1");
});

test("FB-14 resultSummary", () => {
  assert.equal(resultSummary({}, true), "กำลังค้นหา…");
  assert.match(resultSummary({ jobs: 0 }, false), /ไม่พบผลลัพธ์/);
  assert.equal(resultSummary({ jobs: 2, equipment: 1 }, false), "พบ 3 รายการ");
});
