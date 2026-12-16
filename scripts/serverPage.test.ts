import { test } from "node:test";
import assert from "node:assert/strict";
import { nextPageState, pageForKey, type PageState } from "../src/lib/serverPage.ts";

test("pageForKey: ตัวกรองเดิมใช้หน้าที่เลือก · ตัวกรองเปลี่ยนกลับหน้า 1 ทันที", () => {
  assert.equal(pageForKey({ key: "a", page: 4 }, "a"), 4);
  assert.equal(pageForKey({ key: "a", page: 4 }, "b"), 1);
  assert.equal(pageForKey({ key: "b", page: 1 }, "b"), 1);
});

test("nextPageState: สลับตัวกรอง A→B→A แล้วอยู่หน้า 1 (ไม่กลับไปหน้าเดิมของ A)", () => {
  let s: PageState = { key: "A", page: 4 };
  s = nextPageState(s, "B");
  assert.deepEqual(s, { key: "B", page: 1 });
  s = nextPageState(s, "A");
  assert.equal(pageForKey(s, "A"), 1);
  const same: PageState = { key: "A", page: 3 };
  assert.equal(nextPageState(same, "A"), same);
});
