// QA 3/12/69 — เครื่องที่ต้องการ (งานติดตั้ง): รวมรายการตามกลุ่ม · จำนวน · ลบรายการ · ตรวจก่อนส่ง
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_QUEUE_ITEMS,
  isModelPending,
  newRequirement,
  patchGroup,
  removeGroup,
  requirementGroups,
  requirementIssues,
  requirementSummary,
  setGroupQty,
} from "../src/lib/queueRequirements.ts";
import { addressFromMap } from "../src/lib/customerAddress.ts";

const stock = { machineType: "ตู้แช่", model: "X-1", serial: "SN1", note: "", equipmentId: "e1" };
const req = (g: string, model = "RT-188", extra = {}) => ({ machineType: "ตู้แช่", model, serial: "", note: "", requestGroup: g, ...extra });

test("รวมรายการตาม requestGroup · เครื่องจากคลังไม่นับ · รายการเดิมไม่มีกลุ่ม = รายการละเครื่อง", () => {
  const items = [req("a"), stock, req("a"), req("b"), { machineType: "", model: "Y", serial: "", note: "" }];
  const g = requirementGroups(items);
  assert.deepEqual(g.map((x) => [x.key, x.indexes]), [["g:a", [0, 2]], ["g:b", [3]], ["i:4", [4]]]);
  assert.deepEqual(requirementSummary(items), { lines: 3, machines: 4 });
});

test("เปลี่ยนจำนวน: เพิ่มต่อท้ายรายการ (ไม่เอา itemId/SN/เครื่องจริง) · ลดเอาท้ายออก · ไม่ต่ำกว่า 1 · ไม่เกิน 50", () => {
  const items = [{ ...req("a"), itemId: "it-1", note: "ใต้เคาน์เตอร์", condition: "USED" as const }, req("b")];
  const up = setGroupQty(items, "g:a", 3);
  assert.equal(up.length, 4);
  assert.deepEqual(up.slice(0, 3).map((x) => x.requestGroup), ["a", "a", "a"]);
  assert.equal(up[1].itemId, undefined);
  assert.equal(up[1].note, "ใต้เคาน์เตอร์");
  assert.equal(up[1].condition, "USED");
  assert.equal(up[3].requestGroup, "b");
  const down = setGroupQty(up, "g:a", 1);
  assert.equal(down.length, 2);
  assert.equal(down[0].itemId, "it-1");
  assert.equal(setGroupQty(down, "g:a", 0).length, 2);
  const many = setGroupQty([req("z")], "g:z", 999);
  assert.equal(many.length, MAX_QUEUE_ITEMS);
  // รายการเดิมที่ไม่มีกลุ่ม: เพิ่มจำนวนแล้วได้กลุ่มเดียวกัน
  const legacy = setGroupQty([{ machineType: "", model: "Y", serial: "", note: "" }], "i:0", 2, () => "new-g");
  assert.deepEqual(legacy.map((x) => x.requestGroup), ["new-g", "new-g"]);
});

test("แก้ทั้งรายการพร้อมกัน · ลบรายการไม่กระทบเครื่องจากคลัง", () => {
  const items = [req("a"), req("a"), stock, req("b")];
  const p = patchGroup(items, "g:a", { pmMode: "PACKAGE", pmRounds: 2 });
  assert.equal(p[0].pmRounds, 2);
  assert.equal(p[1].pmRounds, 2);
  assert.equal(p[3].pmRounds, undefined);
  assert.equal(p[2].pmMode, undefined);
  const r = removeGroup(items, "g:a");
  assert.deepEqual(r.map((x) => x.requestGroup ?? x.equipmentId), ["e1", "b"]);
});

test("ตรวจก่อนส่ง: ต้องเลือกรุ่น หรือประเภทเมื่อไม่ทราบรุ่น", () => {
  const items = [req("a"), req("b", ""), { ...newRequirement("c") }];
  const unknown = new Set(["g:b"]);
  assert.deepEqual(requirementIssues(items, unknown), ["รายการที่ 3: เลือกรุ่นที่ต้องการ หรือติ๊ก “ยังไม่ทราบรุ่น”"]);
  const noType = [{ ...newRequirement("d") }];
  assert.deepEqual(requirementIssues(noType, new Set(["g:d"])), ["รายการที่ 1: เลือกประเภทเครื่อง (ยังไม่ทราบรุ่น)"]);
  assert.equal(isModelPending(req("b", "")), true);
  assert.equal(isModelPending(req("a")), false);
});

test("QA 3/12/69: ผลแผนที่ที่ไม่ตรงฐานข้อมูล (matched: false) ไม่เติมตำบล/อำเภอ/จังหวัด", () => {
  const prev = { address: "", subdistrict: "", district: "", province: "", postcode: "", lat: "", lng: "" };
  const g = { lat: 13.75, lng: 100.34, street: "ถนนเลียบคลองทวีวัฒนา", subdistrict: "ทวีวัฒนา", district: "ท่าตลาด", province: "นครปฐม", postcode: "", matched: false };
  assert.deepEqual(addressFromMap(prev as any, g, true), { lat: "13.75", lng: "100.34", address: "ถนนเลียบคลองทวีวัฒนา" });
});

test("QA 3/12/69: ลิงก์สถานที่ Google ใช้พิกัดสถานที่ (!3d!4d) ไม่ใช่จุดกึ่งกลางจอ (@)", async () => {
  const { parseLatLng } = await import("../src/lib/equipmentRules.ts");
  assert.deepEqual(parseLatLng("https://www.google.com/maps/place/x/@13.7253,100.3591,15z/data=!3m1!4b1!4m6!3m5!8m2!3d13.7308125!4d100.3670625"), { lat: 13.7308125, lng: 100.3670625 });
  assert.deepEqual(parseLatLng("https://www.google.com/maps/@13.7,100.5,15z"), { lat: 13.7, lng: 100.5 });
  assert.deepEqual(parseLatLng("13.7308125, 100.3670625"), { lat: 13.7308125, lng: 100.3670625 });
});
