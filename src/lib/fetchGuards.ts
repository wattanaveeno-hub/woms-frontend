/**
 * FE-02 (O-01): ตรวจสิทธิ์ก่อนเรียก API ที่หน้าเว็บเรียกเองตอนโหลด/poll
 *
 * เดิม Dashboard / Notifications / NotificationBell เรียกทุก endpoint แล้วกลืน 403 ด้วย safe()
 * → backend บันทึก ACCESS_DENIED ทุกครั้ง (acc ≈ 5 แถว/นาที ต่อแท็บที่เปิดค้าง)
 * ไฟล์นี้ mirror guard ของ backend เท่านั้น — ไม่ได้กำหนดสิทธิ์ใหม่ backend ยังตรวจสิทธิ์ทุกคำขอเหมือนเดิม
 * `has` มาจาก permissions ของ /api/auth/me (AuthContext) จึงตรงกับ ROLE_PERMISSIONS ของ backend
 *
 * ห้าม import React / alias "@/" ในไฟล์นี้ (เทสต์รันด้วย node --test ตรง ๆ)
 */

export type Has = (perm: string) => boolean;

/** GET /api/jobs · /api/dashboard/jobs · /api/notifications(/unread-count) · /api/chat/unread/summary · /api/submissions → jobs:view */
export const canViewJobs = (has: Has): boolean => has("jobs:view");

/** GET /api/contracts → contracts:view (backend routes/contracts.ts) */
export const canViewContracts = (has: Has): boolean => has("contracts:view");

/** GET /api/quotations → quotations:view (backend routes/quotations.ts) */
export const canViewQuotations = (has: Has): boolean => has("quotations:view");

/** GET /api/documents → documents:view (backend routes/documents.ts) */
export const canViewDocuments = (has: Has): boolean => has("documents:view");

/** GET /api/queue/bookings → queue:view (backend routes/queue.ts) */
export const canViewBookings = (has: Has): boolean => has("queue:view");

/**
 * GET /api/equipment/summary → inventory:view และต้องไม่ถูกจำกัดข้อมูล
 * (backend routes/equipment.ts BUG-V2-17 + lib/dataScope.ts isDataRestricted = ไม่มี jobs:view_all)
 * ช่างมี inventory:view แต่ไม่มี jobs:view_all → ได้ 403
 */
export const canViewCompanyInventorySummary = (has: Has): boolean => has("inventory:view") && has("jobs:view_all");

/** กระดิ่งแจ้งเตือนระบบ (D-FE-01 A): ซ่อนเมื่อไม่มี jobs:view — ทั้ง unread-count และหน้ารายการต้องใช้ jobs:view */
export const showNotificationBell = (has: Has): boolean => canViewJobs(has);

export interface DashboardFetchPlan {
  equipmentSummary: boolean;
  contracts: boolean;
  jobs: boolean;
  quotations: boolean;
  bookings: boolean;
  documents: boolean;
  equipmentDashboard: boolean;
  jobDashboard: boolean;
}

/**
 * Full QA 16 ธ.ค. 69 (QA-010): /api/dashboard/jobs · /api/dashboard/equipment ของ backend ตรวจ DASH-01 ตาม System Role
 *   (backend domain/permissionMatrix.ts dashboardSectionsFor) — sales = ส่วน "sales" เท่านั้น · store = "equipment" เท่านั้น
 * role ไม่ส่ง / บทบาทกำหนดเอง = ใช้กติกาเดิม (jobs:view / equipment:view) เหมือน backend กรณี custom role
 */
export function dashboardSectionAllowed(role: string | undefined, section: "jobs" | "equipment"): boolean {
  if (role === "sales") return false;
  if (role === "store") return section === "equipment";
  return true;
}

/** GET /api/chat/rooms/summary → jobs:view (backend routes/chat.ts) */
export const canChatRoomsSummary = (has: Has): boolean => has("jobs:view");
/** GET /api/push/vapid → jobs:view | notifications:view (backend routes/push.ts) */
export const canPushVapid = (has: Has): boolean => has("jobs:view") || has("notifications:view");
/** GET /api/users/avatars → AVATAR_PERMISSIONS (backend routes/users.ts) */
export const canUseAvatars = (has: Has): boolean =>
  ["chat:check_queue", "chat:tech_groups", "chat:own_tech_group", "chat:read_all", "users:view", "users:manage"].some((p) => has(p));
/** GET /api/users → users:manage | users:view (backend routes/users.ts) */
export const canListUsers = (has: Has): boolean => has("users:manage") || has("users:view");
/** GET /api/group-chat/teams → chat:check_queue | chat:tech_groups | chat:own_tech_group (backend routes/groupChat.ts requireChat) */
export const canListSalesTeams = (has: Has): boolean => has("chat:check_queue") || has("chat:tech_groups") || has("chat:own_tech_group");

/** หน้า Dashboard: endpoint ไหนเรียกได้ (techQueue = FEATURES.techQueue · role = บทบาทผู้ใช้ สำหรับ DASH-01) */
export function dashboardFetchPlan(has: Has, features: { techQueue: boolean }, role?: string): DashboardFetchPlan {
  return {
    equipmentSummary: canViewCompanyInventorySummary(has),
    contracts: canViewContracts(has),
    jobs: canViewJobs(has),
    quotations: canViewQuotations(has),
    bookings: features.techQueue && canViewBookings(has),
    documents: canViewDocuments(has),
    equipmentDashboard: has("equipment:view") && dashboardSectionAllowed(role, "equipment"),
    jobDashboard: canViewJobs(has) && dashboardSectionAllowed(role, "jobs"),
  };
}

export interface NotificationsFetchPlan {
  jobDashboard: boolean;
  overdueJobs: boolean;
  openJobs: boolean;
  contracts: boolean;
  equipmentSummary: boolean;
  submissions: boolean;
  unreadChats: boolean;
}

/** แผงงานค้าง (<Notifications />): endpoint ไหนเรียกได้ (chat = chatNotificationsEnabled(FEATURES)) */
export function notificationsFetchPlan(has: Has, features: { chat: boolean }, role?: string): NotificationsFetchPlan {
  const jobs = canViewJobs(has);
  return {
    jobDashboard: jobs && dashboardSectionAllowed(role, "jobs"),
    overdueJobs: jobs,
    openJobs: jobs,
    contracts: canViewContracts(has),
    equipmentSummary: canViewCompanyInventorySummary(has),
    submissions: features.chat && jobs,
    unreadChats: features.chat && jobs,
  };
}

/** มีอย่างน้อย 1 endpoint ให้เรียก — ถ้าไม่มีเลย ไม่ต้องตั้ง interval poll */
export function anyFetch(plan: object): boolean {
  return Object.values(plan).some(Boolean);
}
