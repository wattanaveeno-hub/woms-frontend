/**
 * 16 ธ.ค. 2569 — ตัวนำเข้า Excel แบบเดียวกันทุกหน้า (ต้นแบบ /customers/import)
 *   ตรรกะของขั้นตอน: ตรวจไฟล์ก่อนส่ง · ยืนยันได้เมื่อไร · ต้องติ๊กรับทราบเมื่อไร · ข้อความสถานะ · ไฟล์รายการที่ต้องแก้
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  IMPORT_STEP_LABELS,
  ackText,
  checkFromServerReport,
  commitBlock,
  confirmSentences,
  fileProblem,
  filterIssues,
  issuesCsv,
  needsAck,
  outcomeFromServerReport,
  pageOf,
  saveStateText,
  type ImportCheck,
} from "../src/lib/importWizard.ts";

const base = (x: Partial<ImportCheck> = {}): ImportCheck => ({ fileName: "qa.xlsx", total: 10, ok: 8, problems: 2, issues: [], warnings: [], mode: "SKIP_PROBLEMS", token: null, ...x });

test("IMPW-1 ขั้นตอนเหมือนหน้านำเข้าลูกค้า: เลือกไฟล์ → ตรวจสอบ → ยืนยัน → ผล", () => {
  assert.deepEqual([...IMPORT_STEP_LABELS], ["เลือกไฟล์", "ตรวจสอบข้อมูล", "ยืนยันนำเข้า", "ผลการนำเข้า"]);
});

test("IMPW-2 fileProblem: รับเฉพาะ .xlsx · .xls/.csv บอกวิธีแก้ · เกินขนาด · ไฟล์ว่าง", () => {
  assert.equal(fileProblem("a.xlsx", 100, 1000), "");
  assert.equal(fileProblem("A.XLSX", 100, 1000), "");
  assert.match(fileProblem("a.csv", 100, 1000), /บันทึกเป็น \.xlsx/);
  assert.match(fileProblem("a.xls", 100, 1000), /บันทึกเป็น \.xlsx/);
  assert.match(fileProblem("a.pdf", 100, 1000), /เฉพาะไฟล์ Excel/);
  assert.match(fileProblem("a.xlsx", 7 * 1024 * 1024, 6 * 1024 * 1024), /ใหญ่เกิน 6 MB/);
  assert.match(fileProblem("a.xlsx", 0, 1000), /ไฟล์ว่าง/);
});

test("IMPW-3 commitBlock: ไม่มีแถวที่ผ่าน = ยืนยันไม่ได้ · ALL_OR_NOTHING ต้องไม่มีปัญหาเลย · SKIP_PROBLEMS ยืนยันได้", () => {
  assert.match(commitBlock(base({ ok: 0, problems: 10 })), /ไม่มีแถวที่นำเข้าได้/);
  assert.match(commitBlock(base({ mode: "ALL_OR_NOTHING" })), /ต้องแก้ให้ครบทุกแถว/);
  assert.equal(commitBlock(base({ mode: "ALL_OR_NOTHING", problems: 0, ok: 10 })), "");
  assert.equal(commitBlock(base()), "");
});

test("IMPW-4 needsAck: มีแถวที่จะถูกข้าม หรือมีคำเตือน → ต้องติ๊กรับทราบก่อนยืนยัน", () => {
  assert.equal(needsAck(base()), true);
  assert.equal(needsAck(base({ problems: 0 })), false);
  assert.equal(needsAck(base({ problems: 0, warnings: ["คอลัมน์ไม่รู้จัก"] })), true);
  assert.match(ackText(base({ warnings: ["x"] })), /แถวที่มีปัญหา 2 แถวจะไม่ถูกนำเข้า และอ่านคำเตือน 1 รายการแล้ว/);
});

test("IMPW-5 saveStateText: บอกเสมอว่าบันทึกแล้วหรือยัง", () => {
  assert.match(saveStateText(0, null, false), /ยังไม่มีการบันทึก/);
  assert.match(saveStateText(1, null, false), /ยังไม่ถูกบันทึก/);
  assert.match(saveStateText(2, null, true), /กำลังบันทึก/);
  assert.match(saveStateText(3, { ok: true, lines: [], issues: [] }, false), /บันทึกข้อมูลเรียบร้อย/);
  assert.match(saveStateText(3, { ok: false, lines: [], issues: [] }, false), /ไม่มีข้อมูลถูกบันทึก/);
});

test("IMPW-6 แปลงรายงานของเซิร์ฟเวอร์: ตอนตรวจ created = จะเพิ่ม · ตอนบันทึก = เพิ่มจริง", () => {
  const rep = { dryRun: true, total: 5, created: 3, updated: 0, skipped: 2, errors: [{ row: 3, message: "ไม่ผ่าน: x" }], warnings: ["w"] };
  const c = checkFromServerReport(rep, "f.xlsx", { t: 1 });
  assert.equal(c.ok, 3);
  assert.equal(c.problems, 2);
  assert.equal(c.mode, "SKIP_PROBLEMS");
  assert.deepEqual(c.token, { t: 1 });
  const o = outcomeFromServerReport({ ...rep, dryRun: false }, "เครื่อง");
  assert.equal(o.ok, true);
  assert.match(o.lines[0], /บันทึกเครื่องใหม่ 3 รายการ จาก 5 แถว/);
  assert.match(o.lines.join(" "), /ไม่ได้บันทึก 2 แถว/);
  assert.equal(outcomeFromServerReport({ ...rep, created: 0 }, "x").ok, false);
  assert.match(confirmSentences(c, "เครื่อง").join(" "), /จะบันทึกเครื่อง 3 รายการ.*ไม่นำเข้า 2 แถว/);
});

test("IMPW-7 issuesCsv: มี BOM ภาษาไทย · escape จุลภาค/อัญประกาศ · กันสูตร Excel (=, +, -, @)", () => {
  const csv = issuesCsv([
    { row: 2, field: "ชื่อ", key: "=HYPERLINK(\"x\")", message: "ไม่ผ่าน: ชื่อ, ยาวเกิน" },
    { row: 3, message: "-5" },
  ]);
  assert.ok(csv.startsWith("﻿"));
  assert.match(csv, /แถว,คอลัมน์,ค่า,ปัญหา/);
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  assert.match(csv, /"ไม่ผ่าน: ชื่อ, ยาวเกิน"/);
  assert.match(csv, /3,,,'-5/);
});

test("IMPW-8 filterIssues / pageOf: ค้นหาเลขแถว/ข้อความ · แบ่งหน้าไม่เกินขอบ", () => {
  const issues = Array.from({ length: 30 }, (_, i) => ({ row: i + 2, message: i === 5 ? "Serial ซ้ำ" : "ไม่ผ่าน" }));
  assert.equal(filterIssues(issues, "serial").length, 1);
  assert.equal(filterIssues(issues, "12").length, 1);
  assert.equal(filterIssues(issues, " ").length, 30);
  const p = pageOf(issues, 5, 25);
  assert.equal(p.page, 1);
  assert.equal(p.pages, 2);
  assert.equal(p.items.length, 5);
  assert.equal(pageOf([], 0, 25).pages, 1);
});
