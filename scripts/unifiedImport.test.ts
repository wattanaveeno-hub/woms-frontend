import { test } from "node:test";
import assert from "node:assert/strict";
import { issueFixKind, newIdempotencyKey, stepOfBatch, summarySentences, BATCH_STEP_LABELS } from "../src/lib/unifiedImport.ts";

test("FB-09 ขั้นตอน 5 ขั้นตามที่ Spec แนะนำ และขั้นที่แสดงตรงกับสถานะชุด", () => {
  assert.deepEqual([...BATCH_STEP_LABELS], ["เลือกไฟล์", "ตรวจสอบข้อมูล", "แก้ไขรายการที่มีปัญหา", "ยืนยันนำเข้า", "ดูผลการนำเข้า"]);
  assert.equal(stepOfBatch(null, "check"), 0);
  assert.equal(stepOfBatch({ status: "NEEDS_REVIEW" }, "check"), 1);
  assert.equal(stepOfBatch({ status: "NEEDS_REVIEW" }, "fix"), 2);
  assert.equal(stepOfBatch({ status: "READY" }, "confirm"), 3);
  assert.equal(stepOfBatch({ status: "COMMITTING" }, "check"), 3);
  assert.equal(stepOfBatch({ status: "COMPLETED" }, "fix"), 4);
});

test("FB-09 ปุ่มแก้ตามชนิดปัญหา", () => {
  assert.equal(issueFixKind({ code: "NAME_MATCHES_EXISTING", level: "BLOCK", rowNos: [3] }), "MATCH");
  assert.equal(issueFixKind({ code: "CODE_NOT_FOUND", level: "BLOCK", rowNos: [3] }), "MATCH");
  assert.equal(issueFixKind({ code: "GROUP_CONFLICT", level: "BLOCK", rowNos: [3, 4] }), "CHOOSE_VALUE");
  assert.equal(issueFixKind({ code: "MOVE_NEEDS_CONFIRM", level: "BLOCK", rowNos: [3] }), "MOVE");
  assert.equal(issueFixKind({ code: "CHANGE_VALUE", level: "WARN", field: "address", rowNos: [3] }), "SKIP_CHANGE");
  assert.equal(issueFixKind({ code: "BAD_DATE", level: "BLOCK", field: "lastPmDate", rowNos: [3] }), "EDIT_ROW");
  assert.equal(issueFixKind({ code: "NO_CUSTOMER_KEY", level: "BLOCK", field: "customerImportKey", rowNos: [3] }), "NONE");
});

test("FB-09 สรุปก่อนยืนยันเป็นภาษาง่าย ไม่แสดงบรรทัด 0 · แสดงรายการที่ต้องแก้เสมอ", () => {
  const z = { total: 0, create: 0, fill: 0, change: 0, unchanged: 0, review: 0 };
  const s = summarySentences({
    rowsRead: 28, rowsExcluded: 0, rowsWithEquipment: 23,
    customers: { ...z, total: 5, create: 5 }, branches: { ...z, total: 8, create: 8 },
    equipment: { ...z, total: 23, create: 20, fill: 1, change: 2 }, blocking: 0, warnings: 0, pmReady: 0, pmWaiting: 0, moves: 0,
  });
  assert.deepEqual(s, ["ลูกค้าใหม่ 5 ราย", "สาขาใหม่ 8 สาขา", "เครื่องใหม่ 20 เครื่อง", "อัปเดตเครื่องเดิม 3 เครื่อง", "รายการที่ต้องแก้ไข 0 รายการ"]);
});

test("FB-09 idempotencyKey เดิมเมื่อกดซ้ำ/รีเฟรชในรุ่นผลตรวจเดียวกัน · รุ่นใหม่ได้ key ใหม่", () => {
  const m = new Map<string, string>();
  const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  const a = newIdempotencyKey("665f0c0c0c0c0c0c0c0c0c0c", "tok1", store);
  assert.equal(newIdempotencyKey("665f0c0c0c0c0c0c0c0c0c0c", "tok1", store), a);
  assert.notEqual(newIdempotencyKey("665f0c0c0c0c0c0c0c0c0c0c", "tok2", store), a);
  assert.match(a, /^[A-Za-z0-9_\-]{8,80}$/);
});
