// FB-11: ตัวเลือก MachinePicker ตามประเภทงาน
import { test } from "node:test";
import assert from "node:assert/strict";
import { machinePickRule } from "../src/lib/machinePickRule.ts";
import { usesStockMachines } from "../src/lib/installType.ts";

test("FB-11 ติดตั้งทุกแบบ + ส่งเครื่อง = เครื่องว่างในคลังเท่านั้น", () => {
  for (const t of ["INSTALL", "INSTALL_RENT", "INSTALL_SALE", "INSTALL_HIRE_PURCHASE", "DELIVERY"]) {
    assert.deepEqual(machinePickRule(t, "c1", "s1"), { availableOnly: true, atCustomer: undefined });
  }
});

test("FB-11 ซ่อม/PM = เครื่องของลูกค้าและสาขาในใบงาน · ยังไม่เลือกลูกค้า = ต้องเลือกก่อน (หน้าเปิดงาน)", () => {
  for (const t of ["PM", "CM", "PM_CM", "RETRIEVE", "REMOVE", "PART_REPLACE"]) {
    assert.deepEqual(machinePickRule(t, "c1", "s1"), { availableOnly: false, atCustomer: { customerId: "c1", siteId: "s1" } });
    assert.equal(machinePickRule(t, "", "").atCustomer, null);
    // ใบงานเก่าที่ไม่ผูกลูกค้า: คงพฤติกรรมเดิม
    assert.equal(machinePickRule(t, "", "", false).atCustomer, undefined);
  }
});

test("FB-11 งานย้ายเครื่องแสดงเครื่องทุกสาขาของลูกค้า · งานอื่น/ยังไม่เลือกประเภท = เดิม", () => {
  assert.deepEqual(machinePickRule("MOVE", "c1", "s1").atCustomer, { customerId: "c1" });
  assert.deepEqual(machinePickRule("OTHER", "c1", "s1"), { availableOnly: false, atCustomer: undefined });
  assert.deepEqual(machinePickRule("", "c1", "s1"), { availableOnly: false, atCustomer: undefined });
});

test("FB-11 กลุ่มงานเครื่องในคลังตรงกับ usesStockMachines (หน้าเปิดคิว) ทุกประเภทงาน", () => {
  const all = ["INSTALL", "INSTALL_RENT", "INSTALL_SALE", "INSTALL_HIRE_PURCHASE", "PM", "CM", "PM_CM", "MOVE", "RETRIEVE", "DELIVERY", "REMOVE", "PART_REPLACE", "OTHER"];
  for (const t of all) assert.equal(machinePickRule(t, "c", "s").availableOnly, usesStockMachines(t), t);
});
