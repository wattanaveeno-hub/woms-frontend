/**
 * Full QA 16 ธ.ค. 2569 — QA-010 (Low): หน้าเว็บเรียก API ที่บทบาทไม่มีสิทธิ์ → 403 ใน console
 * guard ต้อง mirror backend ปัจจุบัน (main 0af6073):
 *   /api/dashboard/jobs · /api/dashboard/equipment → dashboard:view + DASH-01 (sales = ส่วน sales เท่านั้น · store = equipment เท่านั้น)
 *   /api/chat/rooms/summary → jobs:view · /api/push/vapid → jobs:view | notifications:view
 *   /api/users/avatars → chat:* | users:view | users:manage · /api/users → users:view | users:manage
 *   /api/group-chat/teams (GET) → chat:check_queue | chat:tech_groups | chat:own_tech_group
 * สิทธิ์ต่อบทบาทด้านล่างคัดจาก roleHasPermission ของ backend 0af6073 (เฉพาะสิทธิ์ที่เกี่ยว)
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  canChatRoomsSummary,
  canListSalesTeams,
  canListUsers,
  canPushVapid,
  canUseAvatars,
  dashboardFetchPlan,
  notificationsFetchPlan,
} from "../src/lib/fetchGuards.ts";

const P: Record<string, string[]> = {
  sales: ["jobs:view", "dashboard:view", "equipment:view", "notifications:view", "chat:check_queue", "chat:tech_groups"],
  store: ["dashboard:view", "equipment:view", "inventory:view"],
  viewer: ["jobs:view", "dashboard:view", "equipment:view", "notifications:view"],
  ceo: ["jobs:view", "dashboard:view", "equipment:view", "notifications:view", "users:manage", "users:view", "chat:read_all"],
  admin: ["jobs:view", "dashboard:view", "equipment:view", "notifications:view", "chat:check_queue", "chat:tech_groups", "svcqueue:admin", "partners:edit"],
  manager: ["jobs:view", "dashboard:view", "equipment:view", "notifications:view", "users:manage", "users:view", "chat:check_queue"],
  tech: ["jobs:view", "dashboard:view", "notifications:view", "chat:own_tech_group"],
};
const hasOf = (r: string) => (p: string) => P[r].includes(p);

test("QA010-1 sales: Dashboard/Notifications ไม่เรียก /api/dashboard/jobs และ /api/dashboard/equipment (DASH-01)", () => {
  const d = dashboardFetchPlan(hasOf("sales"), { techQueue: true }, "sales");
  assert.equal(d.jobDashboard, false);
  assert.equal(d.equipmentDashboard, false);
  assert.equal(notificationsFetchPlan(hasOf("sales"), { chat: true }, "sales").jobDashboard, false);
});

test("QA010-2 store: เรียกได้เฉพาะ dashboard/equipment · ไม่เรียก chat rooms / push vapid / avatars", () => {
  const d = dashboardFetchPlan(hasOf("store"), { techQueue: true }, "store");
  assert.equal(d.jobDashboard, false);
  assert.equal(d.equipmentDashboard, true);
  assert.equal(canChatRoomsSummary(hasOf("store")), false);
  assert.equal(canPushVapid(hasOf("store")), false);
  assert.equal(canUseAvatars(hasOf("store")), false);
});

test("QA010-3 viewer ไม่เรียก avatars · ceo ไม่เรียก /api/group-chat/teams · admin ไม่เรียก /api/users", () => {
  assert.equal(canUseAvatars(hasOf("viewer")), false);
  assert.equal(canListSalesTeams(hasOf("ceo")), false);
  assert.equal(canListUsers(hasOf("admin")), false);
});

test("QA010-4 บทบาทที่มีสิทธิ์ยังเรียกได้ครบ (ไม่ทำให้การ์ด/รูป/ตัวนับหาย)", () => {
  for (const r of ["admin", "manager", "viewer", "ceo"]) {
    const d = dashboardFetchPlan(hasOf(r), { techQueue: true }, r);
    assert.equal(d.jobDashboard, true, r);
    assert.equal(d.equipmentDashboard, true, r);
  }
  assert.equal(canUseAvatars(hasOf("sales")), true);
  assert.equal(canUseAvatars(hasOf("ceo")), true);
  assert.equal(canListUsers(hasOf("manager")), true);
  assert.equal(canListSalesTeams(hasOf("admin")), true);
  assert.equal(canChatRoomsSummary(hasOf("tech")), true);
  assert.equal(canPushVapid(hasOf("tech")), true);
  // ไม่ส่ง role (โค้ดเดิม/บทบาทกำหนดเอง) = พฤติกรรมเดิม
  assert.equal(dashboardFetchPlan(hasOf("sales"), { techQueue: true }).jobDashboard, true);
});
