// คิวช่าง + แชทกลุ่ม (Chat & Queue v1) — type และ API client
// แยกไฟล์จาก lib/api.ts (ใช้ request() ตัวเดียวกัน) เพื่อไม่ขยายไฟล์ใหญ่เดิม
import { request } from "./api";
import type { JobEquipmentLine } from "./types";
import type { RoundStatus, SqMode, SqStatus, TimePeriod } from "./serviceQueueRules";
import type { MessagesQuery, ServerCursor, TimelineEventView } from "./groupChatRules";

export interface SqRound {
  roundNo: number;
  techId: string;
  techName: string;
  status: RoundStatus;
  date: string;
  time: string;
  period: TimePeriod | "";
  proposedById: string;
  proposedByName: string;
  proposedAt: string;
  proposalNote: string;
  acceptedById?: string;
  acceptedByName?: string;
  acceptedAt?: string;
  confirmedById: string;
  confirmedByName: string;
  confirmedAt: string;
  rejectReason: string;
  openedReason: string;
  openedById: string;
  openedByName: string;
  createdAt: string;
  closedAt: string;
}

export interface SqItem {
  itemId: string;
  machineType: string;
  model: string;
  serial: string;
  equipmentId: string;
  internalCode?: string;
  note: string;
  jobEquipmentId: string;
  /** D-19: มุมมองช่าง — ลำดับ + ท้าย SN (SN เต็มไม่ถูกส่งให้ช่าง) */
  identLabel?: string;
  /** DATA-GAP-Q1: แถว Equipment Model Master ที่ผู้ใช้เลือก (เครื่องที่ยังไม่มีในคลัง · คิวเดิมไม่มี) */
  modelMasterId?: string;
  /** QA 3/12/69: สภาพที่ต้องการ · รายการความต้องการเดียวกัน */
  condition?: "" | "NEW" | "USED" | "DEMO";
  requestGroup?: string;
}

export interface ServiceQueue {
  /** PM-01 v2: "งานจากตาราง PM" หรือ "" */
  sourceLabel?: string;
  pmMonth?: string;
  pmDueDate?: string;
  pmSaleName?: string;
  /** D-12: รายการ PM ทุกตัวของคิว */
  pmItemIds?: string[];
  /** D-15: ตำบล/แขวงของสาขา (หน้ารายละเอียดเท่านั้น) */
  siteSubdistrict?: string;
  /** FB-15: ที่อยู่ย่อของสาขา (ต. อ. จ.) + ลิงก์แผนที่ — มากับรายการคิว */
  siteArea?: string;
  mapUrl?: string;
  /** D-05: เวลาส่งคิวจากร่าง */
  submittedAt?: string;
  id: string;
  /** สถานะใบงานปลายทาง (มีเฉพาะหน้ารายละเอียดคิว) — OPEN / HOLD / CLOSED / CANCELLED */
  jobStatus?: string;
  /** ADV4-01 (Q-R3-03): ใบงานของคิวถูกยกเลิก — ช่างได้เฉพาะประวัติย่อ (ไม่มีผู้ติดต่อ/ที่อยู่/เครื่อง) */
  restricted?: boolean;
  restrictedReason?: string;
  queueNo: string;
  mode: SqMode;
  status: SqStatus;
  statusLabel: string;
  version: number;
  jobType: string;
  jobSubType: string;
  customerType: string;
  jobName: string;
  customerId: string;
  siteId: string;
  branchNo: string;
  customerCode?: string;
  customerName?: string;
  storeName?: string;
  address: string;
  contactName: string;
  phone: string;
  mapLink: string;
  note: string;
  preferredDate: string;
  preferredTime: string;
  items: SqItem[];
  ownerSaleId: string;
  /** FB-21: ประวัติการตามคิวของเซลล์ + เวลาตามล่าสุด */
  followUps?: { at: string; byId: string; by: string; note: string; status: string }[];
  lastFollowUpAt?: string;
  ownerSaleName: string;
  createdById: string;
  createdByName: string;
  techId: string;
  techName: string;
  roundNo: number;
  rounds: SqRound[];
  apptDate: string;
  apptTime: string;
  period: TimePeriod | "";
  periodLabel: string;
  current: SqRound | null;
  pendingSerialCount: number;
  jobId: string;
  releasedAt: string;
  rescheduleReason: string;
  cancelReason: string;
  cancelledAt: string;
  cancelledByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface SqEvent {
  queueId: string;
  queueNo: string;
  jobId: string;
  action: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  at: string;
  fromStatus: SqStatus | "";
  toStatus: SqStatus | "";
  roundNo: number;
  changes: { field: string; before: unknown; after: unknown }[];
  reason: string;
}

export interface PeriodConflict {
  queueId: string;
  queueNo: string;
  jobId: string;
  jobName: string;
  date: string;
  time: string;
  period: TimePeriod | "";
  status: string;
  source: "QUEUE" | "JOB";
}

export interface QueueSummary {
  waitAssign: number;
  waitTech: number;
  techReplied: number;
  waitCustomer: number;
  readyToOpen: number;
  rescheduling: number;
  myResponse: number;
  myToConfirm: number;
  /** FB-27 คิวที่อาจซ้ำ */
  duplicates?: number;
  duplicateItems?: { id: string; queueNo: string; jobName: string; jobType: string; status: string; duplicateOf: string[] }[];
  /** FB-21: คิวที่เซลล์ตามแล้ว Admin ยังไม่ได้ดำเนินการต่อ */
  followUps?: number;
  followUpItems?: { id: string; queueNo: string; jobName: string; status: string; statusLabel: string; by: string; at: string; note: string }[];
  /** FB-18/19: งานที่เลื่อนกลับเข้าเช็คคิว (รอจัดช่าง) แยกตามผู้แจ้ง */
  salesPostponed?: number;
  techPostponed?: number;
}

export interface QueueItemInput {
  itemId?: string;
  machineType: string;
  model: string;
  serial: string;
  equipmentId?: string;
  /** FB-05 รหัสเครื่องภายในของเครื่องที่ยังไม่มี SN (แสดงผลเท่านั้น) */
  internalCode?: string;
  note: string;
  /** DATA-GAP-Q1: แถว master ที่เลือก (รุ่นชื่อซ้ำต่างหมวดหมู่) · ไม่ส่ง = backend คงค่าเดิม · "" = ล้าง */
  modelMasterId?: string;
  // QUE-01 / INST-02 v2: ข้อมูลรายเครื่องเท่ากับหน้าเปิดงาน — ส่งต่อแถวเครื่องของใบงานตอน Admin เปิด JN
  filterUnit?: string;
  warrantyMonths?: number;
  warrantyStart?: string;
  pmMode?: "" | "RENTAL" | "PACKAGE";
  pmRounds?: number;
  pmEveryMonths?: number;
  pmYears?: number;
  /** FB-29 ระยะสัญญาเช่า (เดือน) */
  pmMonths?: number;
  /** FB-14/19 หัว-ถังที่ขายคู่กัน (ค่าเดียวกัน = คู่กัน) */
  pairGroup?: string;
  /** QA 3/12/69: สภาพเครื่องที่ต้องการ ("" = ไม่ระบุ) · เฉพาะรายการที่ยังไม่ได้เลือกเครื่องจากคลัง */
  condition?: "" | "NEW" | "USED" | "DEMO";
  /** QA 3/12/69: รายการความต้องการเดียวกัน (จำนวน N = N รายการที่ค่านี้เดียวกัน) */
  requestGroup?: string;
}

export interface QueueFormValues {
  jobType: string;
  jobSubType: string;
  customerType: string;
  jobName: string;
  customerId: string;
  siteId: string;
  address: string;
  contactName: string;
  phone: string;
  mapLink: string;
  note: string;
  preferredDate: string;
  preferredTime: string;
  ownerSaleId: string;
  items: QueueItemInput[];
}

// ---- แชทกลุ่ม ----
export type GroupMessageKind = "TEXT" | "SYSTEM" | "CARD";

export interface MessageRef {
  queueId: string;
  queueNo: string;
  jobId: string;
}

export interface AttachmentMeta {
  fileId: string;
  name: string;
  mime: string;
  size: number;
}

export interface GroupMessage {
  /** CHAT-SR03: มีเฉพาะในผลค้นหา — ช่องในการ์ดคิวที่ตรงคำค้น */
  cardMatch?: { label: string; value: string };
  messageId: string;
  groupKey: string;
  kind: GroupMessageKind;
  text: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  createdAt: string;
  /** D-14: cancelled = ข้อความต้นทางถูกยกเลิก (excerpt ว่าง) */
  replyTo: { messageId: string; kind: GroupMessageKind; senderName: string; excerpt: string; ref: MessageRef | null; cancelled?: boolean } | null;
  ref: MessageRef | null;
  attachments: AttachmentMeta[];
  /** FB-12/13 การ์ดใบงาน: ปิดงานสำเร็จ / ข้อความอ้างอิงใบงาน */
  jobCard?: { type: "JOB_CLOSED" | "JOB_REF"; jobId: string; jobName: string; storeName: string; summary: string; at: string; byName: string } | null;
  /** Phase B: ลำดับต่อกลุ่ม (ข้อความเดิมไม่มี) */
  seq?: number;
  /** Phase B: เวลาที่เหตุการณ์เกิดจริง (ข้อความทั่วไป = createdAt) */
  occurredAt?: string;
  /** Phase B: snapshot ของเหตุการณ์สถานะ (Job Status Timeline) — ผู้ถูกจำกัดไม่ได้รับ detail */
  event?: (TimelineEventView & { eventKey: string; eventId: string }) | null;
  /** CHAT-02 v2: ผู้ถูกแท็ก (User ID จริง) */
  mentions?: { userId: string; name: string; role: string }[];
  // ---- D-14 ข้อความที่ถูกยกเลิก (placeholder — ไม่มีข้อความ/ไฟล์แนบ) ----
  cancelled?: boolean;
  cancelledAt?: string;
  cancelledByRole?: "SENDER" | "ADMIN";
  /** แสดงเฉพาะผู้มี chat:moderate / audit:view */
  cancelledBy?: string;
  cancelReason?: string;
}

export interface QueueCard {
  id: string;
  queueNo: string;
  jobId: string;
  transferred: boolean;
  /** ADV4-01 (Q-R3-03): ใบงานของคิวถูกยกเลิก — การ์ดของช่างไม่มีข้อมูลลูกค้า/เครื่อง */
  restricted?: boolean;
  restrictedReason?: string;
  jobStatus?: string;
  jobName?: string;
  jobType?: string;
  ownerSaleName?: string;
  ownerSaleId?: string;
  version?: number;
  techId?: string;
  techName?: string;
  date?: string;
  time?: string;
  periodLabel?: string;
  status?: SqStatus;
  statusLabel?: string;
  mode?: SqMode;
  roundNo?: number;
  itemCount?: number;
  pendingSerialCount?: number;
  // CHAT-06 v2
  sourceLabel?: string;
  /** CR-PM01 P2: กำหนด PM เดิมของรอบ (เฉพาะคิวจากตาราง PM) */
  pmDueDate?: string;
  pmSaleName?: string;
  pmMonth?: string;
  storeName?: string;
  branchNo?: string;
  models?: string[];
  /** D-19: รุ่น + ป้ายลำดับ/ท้าย SN ต่อเครื่อง */
  machines?: { model: string; identLabel: string }[];
  filterUnits?: string[];
  contactName?: string;
  phone?: string;
  address?: string;
  /** D-15 */
  subdistrict?: string;
  district?: string;
  province?: string;
  mapLink?: string;
  note?: string;
}

export interface AttachmentPolicy {
  mime: string[];
  maxFileBytes: number;
  maxFiles: number;
  maxTotalBytes: number;
}

export interface ChatGroupSummary {
  groupKey: string;
  name: string;
  /** CR-CH01: TEAM = กลุ่มเช็คคิวของทีมเซลล์ · USER = กลุ่มที่ Admin/Manager สร้าง */
  type: "CHECK_QUEUE" | "TECH" | "TEAM" | "USER";
  techId: string;
  archived?: boolean;
  lastMessage: GroupMessage | null;
  unread: number;
}

export interface QueueSitePhoto {
  id: string;
  queueId: string;
  name: string;
  mime: string;
  size: number;
  byName: string;
  createdAt: string;
}

const enc = encodeURIComponent;
const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });

export const sqApi = {
  list: (params: Record<string, string | undefined> = {}) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
    const s = q.toString();
    return request<{ items: ServiceQueue[]; count: number }>(`/api/service-queue${s ? `?${s}` : ""}`);
  },
  summary: () => request<QueueSummary>("/api/service-queue/summary"),
  /** FB-21: เซลล์เจ้าของคิวกด "ตามคิว" → แจ้งเตือน Admin คิว (ตามซ้ำได้ทุก 30 นาที) */
  followUp: (id: string, note = "") =>
    post<{ queue: ServiceQueue; followUp: { at: string; by: string; note: string }; notifiedAdmins: number }>(`/api/service-queue/${enc(id)}/follow-up`, { note }),
  get: (id: string) =>
    request<{ queue: ServiceQueue; events: SqEvent[]; messages: GroupMessage[]; jobEquipment: JobEquipmentLine[]; conflicts: PeriodConflict[]; techView?: boolean }>(
      `/api/service-queue/${enc(id)}`
    ),
  conflicts: (techId: string, date: string, time: string, excludeId = "") =>
    request<{ items: PeriodConflict[] }>(
      `/api/service-queue/conflicts?techId=${enc(techId)}&date=${enc(date)}&time=${enc(time)}&excludeId=${enc(excludeId)}`
    ),
  sales: () => request<{ items: { id: string; name: string }[] }>("/api/service-queue/sales"),
  // UAT2-08 / UAT2-15: รูปหน้างานของใบคิว
  sitePhotos: (id: string) => request<{ items: QueueSitePhoto[] }>(`/api/service-queue/${enc(id)}/site-photos`),
  sitePhoto: (id: string, photoId: string) => request<QueueSitePhoto & { dataUrl: string }>(`/api/service-queue/${enc(id)}/site-photos/${enc(photoId)}`),
  deleteSitePhoto: (id: string, photoId: string, reason = "") =>
    request<{ ok: true; photoId: string; deletedAt: string }>(`/api/service-queue/${enc(id)}/site-photos/${enc(photoId)}`, { method: "DELETE", body: JSON.stringify({ reason }) }),
  addSitePhotos: (id: string, items: { name: string; dataUrl: string }[]) => post<{ items: QueueSitePhoto[] }>(`/api/service-queue/${enc(id)}/site-photos`, { items }),
  forJob: (jobId: string) =>
    request<{ items: ServiceQueue[]; canReschedule: boolean; rescheduleBlocker: string | null }>(`/api/service-queue/jobs/${enc(jobId)}`),
  /** D-05: ส่งคิว (ต้องครบ) · draft = บันทึกร่าง */
  create: (values: QueueFormValues, opts: { draft?: boolean } = {}) =>
    post<ServiceQueue>("/api/service-queue", opts.draft ? { ...values, draft: true } : values),
  /** D-05: ผู้สร้างแก้ร่าง */
  saveDraft: (id: string, version: number, values: Partial<QueueFormValues>) =>
    request<ServiceQueue>(`/api/service-queue/${enc(id)}/draft`, { method: "PATCH", body: JSON.stringify({ ...values, version }) }),
  /** D-05: ส่งคิวจากร่าง → รอจัดช่าง */
  submitDraft: (id: string, version: number) => post<ServiceQueue>(`/api/service-queue/${enc(id)}/submit`, { version }),
  deleteDraft: (id: string) => request<{ ok: true }>(`/api/service-queue/${enc(id)}/draft`, { method: "DELETE" }),
  edit: (id: string, version: number, values: Partial<QueueFormValues> & { reason?: string }) =>
    request<ServiceQueue>(`/api/service-queue/${enc(id)}`, { method: "PATCH", body: JSON.stringify({ ...values, version }) }),
  assign: (id: string, version: number, techId: string, note = "") => post<ServiceQueue>(`/api/service-queue/${enc(id)}/assign`, { version, techId, note }),
  propose: (id: string, roundNo: number, date: string, time: string, note = "") =>
    post<{ queue: ServiceQueue; conflicts: PeriodConflict[] }>(`/api/service-queue/${enc(id)}/propose`, { roundNo, date, time, note }),
  reject: (id: string, roundNo: number, reason: string) => post<ServiceQueue>(`/api/service-queue/${enc(id)}/reject`, { roundNo, reason }),
  /** FB-09 Admin รับวันเวลาที่ช่างเสนอ */
  accept: (id: string, roundNo: number) => post<ServiceQueue>(`/api/service-queue/${enc(id)}/accept`, { roundNo }),
  /** WF-01 v2: คอนเฟิร์มลูกค้า → คิวรอ Admin ตรวจและเปิด JN (ไม่เปิดงานอัตโนมัติ) */
  confirm: (id: string, roundNo: number) =>
    post<ServiceQueue & { replayed?: boolean; autoOpenError?: string }>(`/api/service-queue/${enc(id)}/confirm`, { roundNo }),
  // MOM-20: ใส่วัน/เวลาที่ลูกค้าต้องการได้ (ไม่ส่ง = คงค่าเดิมของคิว)
  requestNewDate: (id: string, roundNo: number, note = "", want?: { preferredDate: string; preferredTime: string }) =>
    post<ServiceQueue>(`/api/service-queue/${enc(id)}/request-new-date`, { roundNo, note, ...(want ?? {}) }),
  release: (id: string, roundNo: number) => post<ServiceQueue>(`/api/service-queue/${enc(id)}/release`, { roundNo }),
  cancel: (id: string, version: number, reason: string) => post<ServiceQueue>(`/api/service-queue/${enc(id)}/cancel`, { version, reason }),
  // MOM-19/20: วัน/เวลาที่ลูกค้าต้องการ ใส่ในคิวเลื่อนงาน (ไม่บังคับ)
  rescheduleJob: (jobId: string, reason: string, techId = "", want?: { preferredDate: string; preferredTime: string }) =>
    post<ServiceQueue>(`/api/service-queue/jobs/${enc(jobId)}/reschedule`, { reason, techId, ...(want ?? {}) }),
};

export function messagesQueryString(q: MessagesQuery): string {
  const p: string[] = [];
  if (typeof q.afterSeq === "number") {
    p.push(`afterSeq=${q.afterSeq}`);
    if (q.changedSince) p.push(`changedSince=${enc(q.changedSince)}`);
    if (q.since) p.push(`since=${enc(q.since)}`);
  } else if (q.since) p.push(`since=${enc(q.since)}`);
  else if (q.before) p.push(`before=${enc(q.before)}`);
  return p.length ? `?${p.join("&")}` : "";
}

export const chatApi = {
  groups: () => request<{ items: ChatGroupSummary[]; attachmentPolicy: AttachmentPolicy }>("/api/group-chat/groups"),
  group: (key: string) =>
    request<{ groupKey: string; type: string; name: string; members: { id: string; name: string; role: string }[]; attachmentPolicy: AttachmentPolicy }>(
      `/api/group-chat/groups/${enc(key)}`
    ),
  // CHAT-01 / Phase B (TD-04): afterSeq + changedSince = ดึงข้อความใหม่ · before = โหลดข้อความก่อนหน้า (cursor ตรงตัว)
  //   since = ดึงข้อความใหม่แบบเดิม (backend รุ่นเดิมไม่มี cursor) · cursor ไม่มีใน backend รุ่นเดิม
  messages: (key: string, q: MessagesQuery = {}) =>
    request<{ messages: GroupMessage[]; cards: Record<string, QueueCard>; cursor?: ServerCursor }>(
      `/api/group-chat/groups/${enc(key)}/messages${messagesQueryString(q)}`
    ),
  // CR-CH01 / AC16: ค้นข้อความ เลขคิว JN และข้อความที่ Reply ในกลุ่มเดียว (backend ตรวจสมาชิก)
  //   CHAT-SR02: ค้นทั้งประวัติทีละหน้า — before = nextCursor ของหน้าก่อน · ค้นชื่อไฟล์แนบด้วย
  search: (key: string, q: string, before?: string | null) =>
    request<{
      items: { message: GroupMessage; aroundCursor: string; cardMatch?: { label: string; value: string } }[];
      count: number;
      hasMore?: boolean;
      nextCursor?: string | null;
    }>(
      `/api/group-chat/groups/${enc(key)}/search?q=${encodeURIComponent(q)}${before ? `&before=${encodeURIComponent(before)}` : ""}`
    ),
  // Q-R6-06: โหลดช่วงข้อความรอบผลค้นหา (until = cursor ข้อความเก่าสุดที่โหลดอยู่ → ช่วงต่อเนื่อง ถ้าไม่ไกลเกิน)
  around: (key: string, messageId: string, until?: string | null) =>
    request<{ messages: GroupMessage[]; cards: Record<string, QueueCard>; targetId: string; gap: boolean; cursor: { before: string | null; hasMore: boolean } }>(
      `/api/group-chat/groups/${enc(key)}/messages/around/${enc(messageId)}${until ? `?until=${encodeURIComponent(until)}` : ""}`
    ),
  // D-13: clientMessageId = คีย์กันส่งซ้ำ (ลองส่งใหม่ด้วยคีย์เดิมได้ข้อความเดิม)
  send: (
    key: string,
    body: { text: string; replyToId?: string; jobRef?: string; attachments?: { name: string; dataUrl: string }[]; mentions?: string[]; clientMessageId?: string }
  ) => post<{ message: GroupMessage; replayed?: boolean }>(`/api/group-chat/groups/${enc(key)}/messages`, body),
  // D-14: ยกเลิกข้อความ (ผู้ส่งภายใน 15 นาที · Admin ต้องใส่เหตุผล)
  cancel: (key: string, messageId: string, reason?: string) =>
    post<{ message: GroupMessage }>(`/api/group-chat/groups/${enc(key)}/messages/${enc(messageId)}/cancel`, reason ? { reason } : {}),
  read: (key: string) => post<{ ok: boolean }>(`/api/group-chat/groups/${enc(key)}/read`, {}),
  file: (fileId: string) => request<{ name: string; mime: string; size: number; dataUrl: string }>(`/api/group-chat/files/${enc(fileId)}`),
};
