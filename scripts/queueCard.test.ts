// FB-15: รุ่นเครื่องบนการ์ดคิวช่าง (หลายเครื่อง)
import { test } from "node:test";
import assert from "node:assert/strict";
import { queueModelsLabel, queueMachineCount } from "../src/lib/queueCard.ts";

test("FB-15 รุ่นเดียว / หลายเครื่องรุ่นเดียว", () => {
  assert.equal(queueModelsLabel([{ model: "IM-45CA" }]), "IM-45CA");
  assert.equal(queueModelsLabel([{ model: "IM-45CA" }, { model: "IM-45CA" }]), "IM-45CA ×2");
});
test("FB-15 หลายรุ่น · เกิน 2 รุ่นย่อเป็น +n รุ่น · ไม่ระบุรุ่นยังนับ", () => {
  assert.equal(queueModelsLabel([{ model: "IM-45CA" }, { model: "SRM-45A" }, { model: "IM-45CA" }]), "IM-45CA ×2 · SRM-45A");
  assert.equal(queueModelsLabel([{ model: "A" }, { model: "B" }, { model: "C" }, { model: "D" }]), "A · B +2 รุ่น");
  assert.equal(queueModelsLabel([{ model: "" }, { model: " " }]), "ยังไม่ระบุรุ่น ×2");
  assert.equal(queueModelsLabel([]), "");
  assert.equal(queueModelsLabel(undefined), "");
  assert.equal(queueMachineCount([{ model: "A" }, { model: "B" }]), 2);
});
