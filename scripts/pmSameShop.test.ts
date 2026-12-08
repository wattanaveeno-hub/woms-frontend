// FB-17: เครื่องร้านเดียวกันเสนอเป็นงานเดียว
import { test } from "node:test";
import assert from "node:assert/strict";
import { proposeSiblings, shopCounts, shopKeyOf } from "../src/lib/pmRoundRules.ts";

const row = (key: string, siteId: string, roundMonth: string, extra: Record<string, unknown> = {}) => ({ key, siteId, roundMonth, kind: "SCHEDULED", status: "DUE", ok: true, ...extra });

test("FB-17 นับเครื่องร้านเดียวกันเดือนเดียวกัน · ไม่นับรอบที่เสร็จ · ไม่มีสาขา = ไม่จัดกลุ่ม", () => {
  const rows = [row("a", "s1", "2027-01"), row("b", "s1", "2027-01"), row("c", "s1", "2027-02"), row("d", "s1", "2027-01", { status: "DONE" }), row("e", "", "2027-01")];
  const m = shopCounts(rows);
  assert.equal(m.get("s1|2027-01"), 2);
  assert.equal(m.get("s1|2027-02"), 1);
  assert.equal(shopKeyOf(rows[4]), "");
  assert.equal(m.has(""), false);
});

test("FB-17 เครื่องที่เสนอรวมได้: ร้าน/เดือน/แบบรอบเดียวกัน และผู้ใช้เสนอได้ · ไม่รวมตัวเอง", () => {
  const rows = [
    row("a", "s1", "2027-01"),
    row("b", "s1", "2027-01"),
    row("c", "s1", "2027-01", { ok: false }),
    row("d", "s1", "2027-01", { kind: "UNSCHEDULED" }),
    row("e", "s2", "2027-01"),
    row("f", "s1", "2027-02"),
  ];
  const sib = proposeSiblings(rows[0], rows, (r) => !!(r as any).ok);
  assert.deepEqual(sib.map((r) => r.key), ["b"]);
  assert.deepEqual(proposeSiblings(row("x", "", "2027-01"), rows, () => true), []);
});
