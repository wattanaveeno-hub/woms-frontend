"use client";

// แชทกลุ่ม (CHAT 01–04) — กลุ่มเช็คคิว + กลุ่มงานช่าง (หนึ่งกลุ่มต่อช่าง ใช้ร่วมหลายคิว/หลาย JN)
// ข้อความ รูปภาพ ไฟล์แนบ และ Reply ถึงข้อความหรือการ์ดคิว/JN · การ์ดแสดงสถานะล่าสุดเสมอ
// ข้อความธรรมดา/Reply ไม่เปลี่ยนสถานะคิว — การเปลี่ยนสถานะทำจากปุ่มในหน้ารายละเอียดคิวเท่านั้น
// D-13: แท็กสมาชิก + ส่งพร้อมคีย์กันส่งซ้ำ (clientMessageId) และลองใหม่อัตโนมัติเมื่อเครือข่ายหลุด
// D-14: ยกเลิกข้อความ — ผู้ส่งภายใน 15 นาที · Admin (chat:moderate) ทุกเวลาพร้อมเหตุผล · แสดง placeholder
// WS-01 (31 ต.ค. 69):
//   CHAT-01 แบบ LINE — หัวห้อง/ช่องพิมพ์อยู่กับที่ · เลื่อนเฉพาะรายการ · เปิดห้องที่ข้อความล่าสุด · เลื่อนตามเมื่ออยู่ล่าง
//           · ไม่บังคับเลื่อนเมื่ออ่านย้อน · ตัวแจ้งข้อความใหม่ · โหลดข้อความก่อนหน้าโดยคงตำแหน่ง · หน้าเว็บไม่ scroll ซ้อน
//   CHAT-02 append-only — การ์ดคิวทุกใบคงเป็นเหตุการณ์ ณ เวลานั้น · เฉพาะใบล่าสุดของคิวแสดงสถานะปัจจุบัน/ปุ่ม
//   CHAT-04 ดึงซ้อนย้อนหลัง + ตัดซ้ำด้วย messageId · ไม่รับผลของห้องเดิมหลังสลับห้อง
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Alert from "@mui/material/Alert";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import { applyMention, mentionOptions, mentionQueryOf, mentionsToSend } from "@/lib/mentions";
import {
  canCancel,
  cancelErrorMessage,
  cancelledLabel,
  EMPTY_POLL,
  advancePoll,
  appendedMessages,
  compareTimeline,
  eventChangedStatus,
  eventHeadline,
  eventLink,
  eventTransitionText,
  freshMessages,
  hasMoreOlder,
  isAtBottom,
  latestQueueCardIds,
  mergeMessages,
  newMessageCount,
  occurredAtOf,
  olderQuery,
  pollQuery,
  preservedScrollTop,
  type PollState,
  newClientMessageId,
  sendWithRetry,
  type CancelMode,
  chatPaneBottomOffset,
  chatPaneFit,
  chatPaneLayout,
  chatViewport,
  elementsAbove,
  programmaticScrollPending,
  stickAfterScroll,
  SCROLL_RESET_COOLDOWN_MS,
  anchorRestoreTop,
  firstVisibleIndex,
  type ReadAnchor,
} from "@/lib/groupChatRules";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import AddIcon from "@mui/icons-material/Add";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import BlockIcon from "@mui/icons-material/Block";
import CloseIcon from "@mui/icons-material/Close";
import GroupIcon from "@mui/icons-material/Group";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import HistoryIcon from "@mui/icons-material/History";
import ReplyIcon from "@mui/icons-material/Reply";
import SendIcon from "@mui/icons-material/Send";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/Toast";
import { WomsEmptyState, WomsLoadingState, WomsPageHeader, WomsPermissionGate } from "@/components/woms";
import { QueueCardView } from "@/components/serviceQueue/QueueBits";
import { TECH_NAV_HEIGHT, useTechBottomNavVisible } from "@/components/TechBottomNav";
// CHAT-SR02: ค้นหาแบบ LINE (แทน ChatSearchDialog) · CHAT-AV01: รูปโปรไฟล์ข้างข้อความ
import { ChatSearchBar, ChatSearchResults, Highlight, useChatSearch } from "@/components/ChatSearch";
import UserAvatar, { SystemAvatar, SystemSenderLabel } from "@/components/UserAvatar";
import { usePrefetchAvatars } from "@/lib/avatarStore";
import { applyAround, jumpErrorMessage, planJump } from "@/lib/chatJump";
import SearchIcon from "@mui/icons-material/Search";
import DownloadIcon from "@mui/icons-material/Download";
import {
  chatApi,
  type AttachmentMeta,
  type AttachmentPolicy,
  type ChatGroupSummary,
  type GroupMessage,
  type QueueCard,
} from "@/lib/serviceQueueApi";
import { CHECK_QUEUE_GROUP, SQ_STATUS_LABEL, bangkokTime, checkFiles, fileSizeLabel } from "@/lib/serviceQueueRules";
import { statusLabel } from "@/lib/options";

const POLL_MS = 5000;
const ROLE_LABEL: Record<string, string> = { admin: "Admin", manager: "Admin", sales: "เซลล์", tech: "ช่าง", system: "ระบบ" };

// ไฟล์แนบต้องดึงผ่าน API ที่แนบ token (img src ธรรมดาส่ง Bearer ไม่ได้) — แคชไว้ในหน่วยความจำของหน้า
const fileCache = new Map<string, Promise<{ name: string; mime: string; dataUrl: string }>>();
function loadFile(fileId: string) {
  let p = fileCache.get(fileId);
  if (!p) {
    p = chatApi.file(fileId);
    p.catch(() => fileCache.delete(fileId));
    fileCache.set(fileId, p);
  }
  return p;
}

function dataUrlToBlobUrl(dataUrl: string): string {
  const [head, b64] = dataUrl.split(",");
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? "application/octet-stream";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}

/** UAT2-07: ดาวน์โหลดไฟล์/รูปจากแชท — ใช้ชื่อไฟล์เดิม */
function downloadDataUrl(dataUrl: string, name: string) {
  const url = dataUrlToBlobUrl(dataUrl);
  const link = document.createElement("a");
  link.href = url;
  link.download = name || "image";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Attachment({ a, onPreview }: { a: AttachmentMeta; onPreview: (src: string, name: string) => void }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const isImage = a.mime.startsWith("image/");
  useEffect(() => {
    if (!isImage) return;
    let alive = true;
    loadFile(a.fileId)
      .then((f) => alive && setSrc(f.dataUrl))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [a.fileId, isImage]);
  if (isImage) {
    if (failed) return <Chip size="small" color="error" label={`เปิดรูปไม่ได้: ${a.name}`} />;
    if (!src) return <Box sx={{ width: 160, height: 100, bgcolor: "grey.100", borderRadius: 1 }} aria-label={`กำลังโหลด ${a.name}`} />;
    return (
      <Box sx={{ position: "relative", display: "inline-block" }}>
        <Box
          component="img"
          src={src}
          alt={a.name}
          onClick={() => onPreview(src, a.name)}
          sx={{ maxWidth: 220, maxHeight: 180, borderRadius: 1, cursor: "zoom-in", display: "block", border: 1, borderColor: "divider" }}
        />
        <IconButton
          size="small"
          aria-label={`ดาวน์โหลด ${a.name}`}
          data-testid="chat-image-download"
          onClick={() => downloadDataUrl(src, a.name)}
          sx={{ position: "absolute", right: 4, bottom: 4, bgcolor: "rgba(255,255,255,.9)", "&:hover": { bgcolor: "#fff" } }}
        >
          <DownloadIcon fontSize="small" />
        </IconButton>
      </Box>
    );
  }
  return (
    <Button
      size="small"
      variant="outlined"
      startIcon={<InsertDriveFileOutlinedIcon />}
      onClick={async () => {
        try {
          const f = await loadFile(a.fileId);
          downloadDataUrl(f.dataUrl, f.name);
        } catch (e) {
          setFailed(true);
        }
      }}
      color={failed ? "error" : "primary"}
    >
      {a.name} ({fileSizeLabel(a.size)})
    </Button>
  );
}

/** FB-12/13 การ์ดใบงานในแชท — ปิดงานสำเร็จ / ข้อความอ้างอิงใบงาน · กดเข้าใบงานได้ */
function JobCardView({ card }: { card: NonNullable<GroupMessage["jobCard"]> }) {
  const { user } = useAuth();
  const href = user?.role === "tech" ? `/m/job/${encodeURIComponent(card.jobId)}` : `/jobs/${encodeURIComponent(card.jobId)}`;
  const closed = card.type === "JOB_CLOSED";
  return (
    <Paper variant="outlined" sx={{ p: 1.25, mb: 0.75, borderLeft: 4, borderLeftColor: closed ? "success.main" : "info.main", maxWidth: 420 }} data-testid={closed ? "job-closed-card" : "job-ref-card"}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
        {closed ? "ปิดงานแล้ว" : "อ้างอิงใบงาน"} · <Link href={href}>{card.jobId}</Link>
      </Typography>
      <Typography variant="body2">{[card.jobName, card.storeName].filter(Boolean).join(" · ") || "—"}</Typography>
      {closed ? (
        <Typography variant="body2" color="text.secondary">
          {card.summary} · โดย {card.byName} · {bangkokTime(card.at)}
        </Typography>
      ) : (
        <Typography variant="caption" color="text.secondary">
          สถานะใบงาน: {card.summary}
        </Typography>
      )}
      <Button size="small" component={Link} href={href} sx={{ mt: 0.5, px: 0 }}>
        เปิดใบงาน
      </Button>
    </Paper>
  );
}

/**
 * CHAT-02: การ์ดเหตุการณ์คิว (ประวัติ อ่านอย่างเดียว) — ข้อมูลทั้งหมดมาจากข้อความที่ระบบบันทึก ณ เวลานั้น
 * (ข้อความระบบระบุเหตุการณ์ ผู้ดำเนินการ และเวลาเสมอ — serviceQueueNotify.systemText) · ไม่อ่านสถานะปัจจุบันของคิว
 */
function QueueEventCard({ m }: { m: GroupMessage }) {
  const ref = m.ref;
  const no = ref ? (ref.jobId ? `${ref.queueNo} / ${ref.jobId}` : ref.queueNo) : "";
  return (
    <Paper
      variant="outlined"
      data-testid="queue-event-card"
      data-queue-id={ref?.queueId ?? ""}
      sx={{ p: 1.25, maxWidth: 440, bgcolor: "grey.50", borderLeft: 4, borderLeftColor: "grey.400" }}
    >
      <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.25 }}>
        <HistoryIcon fontSize="small" color="disabled" />
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          การ์ดคิว {no}
        </Typography>
        <Chip size="small" variant="outlined" label="ประวัติ" />
      </Stack>
      {m.event ? <EventStatusRow e={m.event} /> : null}
      <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
        {m.text || "—"}
      </Typography>
      {ref?.queueId ? (
        <Button size="small" component={Link} href={`/service-queue/${ref.queueId}`} sx={{ mt: 0.25, px: 0 }}>
          เปิดคิว (สถานะล่าสุด)
        </Button>
      ) : null}
    </Paper>
  );
}

/** Phase B: แถวสถานะของเหตุการณ์ — "จาก → เป็น" + ผู้ทำ + เวลาเกิดจริง (snapshot ณ เวลานั้น ไม่เปลี่ยนตามสถานะปัจจุบัน) */
function EventStatusRow({ e }: { e: NonNullable<GroupMessage["event"]> }) {
  return (
    <Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 0.25 }} data-testid="event-status">
      {eventChangedStatus(e) ? (
        <Typography variant="caption" color="text.secondary" data-testid="event-transition">
          {eventTransitionText(e, { job: statusLabel as Record<string, string>, queue: SQ_STATUS_LABEL as Record<string, string> })}
        </Typography>
      ) : null}
      <Chip size="small" color="primary" variant="outlined" label={e.statusLabel || e.toStatus} />
      <Typography variant="caption" color="text.secondary">
        โดย {e.actorName || "ระบบ"} · {bangkokTime(e.at)}
      </Typography>
    </Stack>
  );
}

/** Phase B: เหตุการณ์ใบงาน (ยกเลิก/พัก/กลับมาทำ/อนุมัติเลื่อน) ใน Job Status Timeline — อ่านอย่างเดียว */
function TimelineEventLine({ m, highlight }: { m: GroupMessage; highlight: boolean }) {
  const e = m.event!;
  const href = eventLink(e, m.ref);
  return (
    // CHAT-SYS01: ชิดซ้ายพร้อมรูป "ระบบ WOMS" แบบเดียวกับการ์ดคิว (เดิมวางกลางจอ — แยกไม่ออกว่าใครส่ง)
    <Box id={`msg-${m.messageId}`} sx={{ display: "flex", justifyContent: "flex-start", my: 1 }}>
      <SystemAvatar size={36} sx={{ mr: 1, mt: 2.25, flexShrink: 0 }} />
      <Box sx={{ maxWidth: { xs: "calc(92% - 44px)", md: 520 }, minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" component="div">
        <SystemSenderLabel time={bangkokTime(occurredAtOf(m))} />
      </Typography>
      <Paper
        variant="outlined"
        data-testid="timeline-event"
        data-action={e.action}
        data-job-id={e.jobId ?? ""}
        sx={{ px: 1.5, py: 0.75, bgcolor: highlight ? "warning.light" : "grey.50", borderLeft: 4, borderLeftColor: "primary.light" }}
      >
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {eventHeadline(e)}
        </Typography>
        <EventStatusRow e={e} />
        <Typography variant="caption" component="div" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
          {m.text}
        </Typography>
        {href ? (
          <Button size="small" component={Link} href={href} sx={{ px: 0 }}>
            {e.entity === "JOB" ? "เปิดใบงาน" : "เปิดคิว"}
          </Button>
        ) : null}
      </Paper>
      </Box>
    </Box>
  );
}

function fileToDataUrl(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });
}

function GroupChatInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, has } = useAuth();
  // RBAC Matrix CHAT-01 CEO/MASTER = View_only: อ่านได้ ส่งไม่ได้ (Backend ปฏิเสธการส่งอยู่แล้ว · หน้าเว็บซ่อนช่องพิมพ์)
  const readOnlyChat = has("chat:read_all") && !has("chat:check_queue") && !has("chat:tech_groups") && !has("chat:own_tech_group");
  const toast = useToast();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("md"));

  const [groups, setGroups] = useState<ChatGroupSummary[] | null>(null);
  const [policy, setPolicy] = useState<AttachmentPolicy | null>(null);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const active = params.get("g") ?? "";
  const focusMsg = params.get("m") ?? "";
  // FB-13: เปิดจากปุ่ม "แจ้ง Admin" ของใบงาน → แนบอ้างอิง JN ไว้ในช่องพิมพ์ (ยังไม่ส่งแทนช่าง)
  const jobParam = params.get("job") ?? "";
  const [jobRef, setJobRef] = useState("");
  useEffect(() => {
    setJobRef(jobParam);
  }, [jobParam, active]);

  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const messagesRef = useRef<GroupMessage[]>([]);
  messagesRef.current = messages;
  const [cards, setCards] = useState<Record<string, QueueCard>>({});
  const [members, setMembers] = useState<{ id: string; name: string; role: string }[]>([]);
  const [showMembers, setShowMembers] = useState(false);
  const search = useChatSearch(active);
  const searchTerm = search.open ? search.term : "";
  const [msgError, setMsgError] = useState<string | null>(null);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  // CHAT-AV01: โหลดรูปของผู้ส่งในห้อง + สมาชิกเป็นชุดเดียว
  usePrefetchAvatars([...messages.filter((m) => m.kind === "TEXT").map((m) => m.senderId), ...members.map((m) => m.id)]);

  const [text, setText] = useState("");
  // CHAT-02 v2: ผู้ถูกแท็กอ้างอิงด้วย User ID ที่เลือกจากรายชื่อสมาชิก (ชื่อซ้ำ/คล้ายกันก็แยกได้)
  const [mentionIds, setMentionIds] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [replyTo, setReplyTo] = useState<GroupMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [preview, setPreview] = useState<{ src: string; name: string } | null>(null);
  // D-14: ยกเลิกข้อความ
  const [cancelTarget, setCancelTarget] = useState<{ m: GroupMessage; mode: CancelMode } | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  // เวลาปัจจุบัน (เดินทุก 30 วินาที) — ซ่อนปุ่มยกเลิกเมื่อพ้น 15 นาที (backend ตรวจซ้ำด้วยเวลา server)
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const viewer = useMemo(() => (user ? { id: user.id, canModerate: has("chat:moderate") } : null), [user, has]);

  const listRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const paneRef = useRef<HTMLDivElement | null>(null);
  // Phase B (TD-04): จุดดึงต่อ (afterSeq/changedSince จาก backend · backend รุ่นเดิม = เวลาล่าสุดแบบ Phase A)
  const pollRef = useRef<PollState>(EMPTY_POLL);
  // Phase B: cursor ตรงตัวของหน้าที่เก่าที่สุดที่โหลดแล้ว ("createdAt|messageId") — null = backend รุ่นเดิม
  const olderRef = useRef<string | null>(null);
  // CHAT-01: ผู้ใช้อยู่ล่างสุดหรือไม่ (true = เลื่อนตามข้อความใหม่/รูปที่โหลดเสร็จ)
  const stickRef = useRef(true);
  // CHAT-04: ห้องที่เปิดอยู่ — ผลตอบกลับของห้องเดิมหลังสลับห้องต้องไม่ปนเข้าห้องใหม่
  const activeRef = useRef(active);
  activeRef.current = active;
  const [newCount, setNewCount] = useState(0);
  // Q-R6-06: โหมดดูประวัติ — รายการเป็นช่วงข้อความเก่าที่ไม่ต่อกับข้อความล่าสุด (ไม่ต่อข้อความใหม่ท้ายช่วง) · reloadKey = กลับไปล่าสุด
  const [historyMode, setHistoryMode] = useState(false);
  const historyModeRef = useRef(false);
  historyModeRef.current = historyMode;
  const [reloadKey, setReloadKey] = useState(0);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const olderAnchor = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
  // เปิดจากแจ้งเตือน (?m=) — เลื่อนไปข้อความนั้นเมื่อรายการพร้อม (รายการกลุ่มอาจโหลดเสร็จทีหลังข้อความ)
  const pendingFocus = useRef<string>("");
  const loadingRef = useRef(false);
  loadingRef.current = loadingMsgs;
  const techNav = useTechBottomNavVisible();
  const [paneFit, setPaneFit] = useState<{ height: number; pullUp: number } | null>(null);
  const paneHeight = paneFit ? paneFit.height : null;
  const groupsLoaded = groups !== null;
  const fileInput = useRef<HTMLInputElement | null>(null);

  const loadGroups = useCallback(() => {
    chatApi
      .groups()
      .then((r) => {
        setGroups(r.items);
        setPolicy(r.attachmentPolicy);
        setGroupsError(null);
      })
      .catch((e) => setGroupsError(e instanceof ApiError ? e.message : "โหลดกลุ่มแชทไม่สำเร็จ"));
  }, []);
  useEffect(loadGroups, [loadGroups]);

  // จอใหญ่: เปิดกลุ่มแรกอัตโนมัติ
  useEffect(() => {
    if (wide && !active && groups?.length) router.replace(`/group-chat?g=${encodeURIComponent(groups[0].groupKey)}`);
  }, [wide, active, groups, router]);

  // N-01: เวลาที่หน้าเว็บตั้ง scrollTop ของรายการเองล่าสุด (0 = ไม่มีค้าง) — scroll event แรกหลังจากนี้เป็นของหน้าเว็บ
  const programmaticScrollAtRef = useRef(0);
  // N-01: scrollHeight ตอน scroll event ครั้งก่อน
  const listScrollHeightRef = useRef(0);
  // N-02: เวลาที่หน้าเว็บคืนตำแหน่งอ่าน (anchor) ล่าสุด — scroll event ที่ตามมาไม่เปลี่ยนสถานะ "อยู่ล่างสุด"
  const layoutRestoreAtRef = useRef(0);
  const setListScrollTop = useCallback((el: HTMLElement, top: number, layoutRestore = false) => {
    const before = el.scrollTop;
    el.scrollTop = top;
    // ค่าไม่เปลี่ยน = ไม่มี scroll event ตามมา → ไม่ทำเครื่องหมาย (ไม่งั้นจะกลืน scroll ของผู้ใช้ครั้งถัดไป)
    if (el.scrollTop !== before) {
      programmaticScrollAtRef.current = performance.now();
      if (layoutRestore) layoutRestoreAtRef.current = programmaticScrollAtRef.current;
    }
  }, []);
  // N-02: ตำแหน่งที่ผู้ใช้กำลังอ่าน (เก็บจาก scroll ของผู้ใช้ขณะไม่อยู่ล่างสุด) · null = อยู่ล่างสุด / ยังไม่เลื่อน
  const readAnchorRef = useRef<ReadAnchor | null>(null);
  // N-02: รายการ + ขนาด ตอน ResizeObserver callback ครั้งก่อน
  const listSizeRef = useRef<{ el: HTMLElement | null; w: number; h: number }>({ el: null, w: 0, h: 0 });
  const captureReadAnchor = useCallback((el: HTMLElement) => {
    const room = activeRef.current;
    const nodes = contentRef.current?.querySelectorAll<HTMLElement>('[id^="msg-"]');
    if (!room || !nodes?.length) return;
    const list = el.getBoundingClientRect();
    let i = firstVisibleIndex(nodes.length, (k) => nodes[k].getBoundingClientRect().bottom, list.top);
    if (i < 0) return;
    // ข้อความแรกถูกตัดขอบบน → ใช้ข้อความถัดไปที่เริ่มในจอ (ข้อความที่ถูกตัดเตี้ยลงเมื่อรายการกว้างขึ้น จะหลุดจอทั้งที่ขอบบนอยู่ที่เดิม)
    if (nodes[i].getBoundingClientRect().top < list.top && i + 1 < nodes.length && nodes[i + 1].getBoundingClientRect().top < list.bottom) i += 1;
    readAnchorRef.current = { room, id: nodes[i].id, offset: nodes[i].getBoundingClientRect().top - list.top };
  }, []);
  const scrollToBottom = useCallback(() => {
    const el = listRef.current;
    if (el) setListScrollTop(el, el.scrollHeight);
    stickRef.current = true;
    readAnchorRef.current = null;
    setNewCount(0);
  }, [setListScrollTop]);
  // FE-01: ความสูงรายการตอน scroll event ครั้งก่อน — แยก scroll ที่เกิดจากการเปลี่ยนขนาดออกจากการเลื่อนของผู้ใช้
  const listClientRef = useRef(0);
  // N-02: ความกว้างรายการตอน scroll event ครั้งก่อน (หมุนจอ = ความกว้างเปลี่ยนก่อนความสูง)
  const listWidthRef = useRef(0);
  // D-03: เวลาที่คืนตำแหน่งหน้าล่าสุด
  const lastScrollResetRef = useRef(0);
  const onListScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const resized =
      (listClientRef.current !== 0 && el.clientHeight !== listClientRef.current) ||
      (listWidthRef.current !== 0 && el.clientWidth !== listWidthRef.current);
    listClientRef.current = el.clientHeight;
    listWidthRef.current = el.clientWidth;
    // N-01: เนื้อหาเปลี่ยนขนาดตั้งแต่ event ก่อน = เบราว์เซอร์ปรับ scrollTop เอง (เช่น ตัวโหลด → ข้อความ)
    const contentResized = listScrollHeightRef.current !== 0 && el.scrollHeight !== listScrollHeightRef.current;
    listScrollHeightRef.current = el.scrollHeight;
    const atBottom = isAtBottom(el);
    // N-01: event ที่ไม่ได้มาจากผู้ใช้ (หน้าเว็บตั้งค่าเอง / layout เปลี่ยน) ไม่ทำให้หลุดจากล่างสุด · scroll อื่นใช้กติกาเดิม
    const now = performance.now();
    const programmatic = programmaticScrollPending(now, programmaticScrollAtRef.current);
    const layoutRestore = programmaticScrollPending(now, layoutRestoreAtRef.current);
    programmaticScrollAtRef.current = 0;
    layoutRestoreAtRef.current = 0;
    stickRef.current = stickAfterScroll(stickRef.current, atBottom, { listResized: resized, contentResized, programmatic, layoutRestore });
    if (stickRef.current && !atBottom) setListScrollTop(el, el.scrollHeight);
    if (stickRef.current) {
      readAnchorRef.current = null;
      setNewCount(0);
    } else if (!resized && !contentResized && !layoutRestore) {
      // N-02: เก็บตำแหน่งอ่านจาก scroll ที่ไม่ได้เกิดจาก layout (ผู้ใช้เลื่อน / โฟกัสข้อความจากแจ้งเตือน)
      captureReadAnchor(el);
    }
  }, [setListScrollTop, captureReadAnchor]);

  // CHAT-01 / FE-01: ความสูงพื้นที่แชท = ขอบล่างของจอที่มองเห็นจริง (visualViewport — รวมกรณีคีย์บอร์ดมือถือ)
  //   ลบตำแหน่งบนของพื้นที่ และแถบเมนูล่างของช่าง · หน้าเว็บไม่ scroll ซ้อนกับรายการข้อความ
  //   FE-01: ไม่อ้าง scrollHeight / ความสูงเดิมของพื้นที่แชท (สูตรเดิมคงค่าเดิมไว้ — ย่อได้แต่ไม่ขยายกลับ)
  //   สูตรอยู่ใน chatPaneHeight() / chatPaneFit() (lib/groupChatRules.ts) พร้อม unit test
  useLayoutEffect(() => {
    let frame = 0;
    const pane = paneRef.current;
    const measure = () => {
      const el = paneRef.current;
      if (!el) return;
      // padding ล่างของ .shell / main (ค่าคงที่จาก CSS) — หักด้วย margin ติดลบ เอกสารจึงไม่สูงเกินจอ
      const ancestors: CSSStyleDeclaration[] = [];
      for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) ancestors.push(getComputedStyle(n));
      const offset = chatPaneBottomOffset(ancestors);
      el.style.marginBottom = offset ? `-${offset}px` : "";
      const vv = window.visualViewport;
      // D-01: ซูมอยู่ (scale > 1) = ไม่ใช่คีย์บอร์ด → ใช้ layout viewport
      // D-03: iOS เลื่อนหน้าเอง (pageTop > 0 ขณะไม่ซูม) → คืนตำแหน่งบนสุด (มี cooldown กันแย่งกันเลื่อน)
      const now = Date.now();
      const view = chatViewport(
        {
          vv: vv ? { height: vv.height, pageTop: vv.pageTop, scale: vv.scale } : null,
          innerHeight: window.innerHeight,
          scrollY: window.scrollY,
        },
        now - lastScrollResetRef.current >= SCROLL_RESET_COOLDOWN_MS
      );
      if (view.resetScroll) {
        lastScrollResetRef.current = now;
        window.scrollTo(0, 0);
      }
      // D-02: ตำแหน่งบนตามปกติ = ตำแหน่งจริง + ระยะที่เลื่อนขึ้นอยู่ (margin-top ติดลบ) — ไม่อ้างผลของตัวเอง
      const pulled = -Math.min(0, parseFloat(getComputedStyle(el).marginTop) || 0);
      const next = chatPaneFit({
        visibleTop: view.visibleBottom - view.visualHeight,
        visibleBottom: view.visibleBottom,
        paneTop: el.getBoundingClientRect().top + window.scrollY + pulled,
        visualHeight: view.visualHeight,
        layoutHeight: window.innerHeight,
        techNav,
        techNavHeight: TECH_NAV_HEIGHT,
      });
      setPaneFit((prev) => (prev && prev.height === next.height && prev.pullUp === next.pullUp ? prev : next));
    };
    // รอ layout ของเฟรมถัดไป (เช่น หัวหน้าถูกซ่อน/แสดง หมุนจอ) แล้ววัดซ้ำ — สูตรไม่ขึ้นกับค่าเดิม จึงวัดซ้ำได้ไม่สะสม
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = "hidden";
    window.scrollTo(0, 0);
    measure();
    schedule();
    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    // D-04: ความสูงของส่วนที่อยู่เหนือพื้นที่แชท (AppBar · หัวหน้า) เปลี่ยน → วัดใหม่
    //   (ฟอนต์ Sarabun โหลดเสร็จทีหลัง · ข้อความตัดบรรทัด) — สูตรไม่อ้างความสูงของพื้นที่แชทเอง จึงไม่เกิด loop
    const aboveRo = pane && typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    //   box: border-box — รวม padding/border (ค่าเริ่มต้น content-box ไม่แจ้งเมื่อ padding เปลี่ยน)
    if (pane && aboveRo) for (const n of elementsAbove<Element>(pane, document.body)) aboveRo.observe(n, { box: "border-box" });
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    fonts?.ready.then(schedule).catch(() => {});
    fonts?.addEventListener?.("loadingdone", schedule);
    return () => {
      cancelAnimationFrame(frame);
      aboveRo?.disconnect();
      fonts?.removeEventListener?.("loadingdone", schedule);
      if (pane) pane.style.marginBottom = "";
      html.style.overflow = prevOverflow;
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
    };
  }, [techNav, wide, active, groupsLoaded]);

  // CHAT-01: เนื้อหาเปลี่ยนขนาด (รูป/การ์ดโหลดเสร็จ ข้อความใหม่) ขณะอยู่ล่างสุด → คงอยู่ล่างสุด
  //   หลังโหลดข้อความก่อนหน้า → คงข้อความที่กำลังอ่านไว้ที่เดิม
  useEffect(() => {
    const content = contentRef.current;
    const el = listRef.current;
    if (!content || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      // N-02: รายการเปลี่ยนขนาด (หมุนจอ/คีย์บอร์ด/ย่อหน้าต่าง) หรือถูกสร้างใหม่ (ข้าม md) ตั้งแต่ callback ก่อน
      const size = listSizeRef.current;
      const listResized = size.el !== el || size.w !== el.clientWidth || size.h !== el.clientHeight;
      listSizeRef.current = { el, w: el.clientWidth, h: el.clientHeight };
      if (pendingFocus.current && !loadingRef.current) {
        const target = document.getElementById(`msg-${pendingFocus.current}`);
        pendingFocus.current = "";
        if (target) {
          stickRef.current = false;
          target.scrollIntoView({ block: "center" });
          return;
        }
        // ข้อความเป้าหมายเก่ากว่าช่วงที่โหลด — เปิดที่ข้อความล่าสุดแทน
        stickRef.current = true;
      }
      if (olderAnchor.current) {
        setListScrollTop(el, preservedScrollTop(olderAnchor.current, el.scrollHeight));
        olderAnchor.current = null;
        return;
      }
      if (stickRef.current) setListScrollTop(el, el.scrollHeight);
      else if (listResized) {
        // N-02: อ่านย้อนหลังอยู่ — คืนข้อความที่อ่านไว้ที่ระยะเดิมจากขอบบน (ไม่เปลี่ยนสถานะ "อยู่ล่างสุด")
        //   เนื้อหาเปลี่ยนอย่างเดียว (ข้อความใหม่/รูปโหลด) ไม่คืนตำแหน่ง · ไม่พบ anchor / anchor ของห้องอื่น = ไม่ทำอะไร
        const a = readAnchorRef.current;
        const node = a ? document.getElementById(a.id) : null;
        const top = anchorRestoreTop(
          a,
          activeRef.current,
          node && el.contains(node) ? node.getBoundingClientRect().top : null,
          el.getBoundingClientRect().top,
          el.scrollTop,
          el.scrollHeight - el.clientHeight
        );
        if (top !== null) setListScrollTop(el, top, true);
      }
    });
    // observe() เรียก callback ครั้งแรกทันที → เปิดห้องแล้วไปล่างสุด แม้รายการเพิ่ง render หลังข้อความโหลดเสร็จ
    ro.observe(content);
    // FE-01: พื้นที่แชทเปลี่ยนความสูง (คีย์บอร์ดเปิด/ปิด หมุนจอ ย่อหน้าต่าง) ขณะอยู่ล่างสุด → คงข้อความล่าสุดไว้ในจอ
    ro.observe(el);
    return () => ro.disconnect();
    // FE-01: wide เปลี่ยน (หมุนแท็บเล็ต/ย่อขยายข้าม md) = สร้างรายการข้อความใหม่ → ผูก observer ใหม่
  }, [active, loadingMsgs, groupsLoaded, wide, setListScrollTop]);

  const markRead = useCallback((key: string) => {
    chatApi
      .read(key)
      .then(() => {
        setGroups((g) => g?.map((x) => (x.groupKey === key ? { ...x, unread: 0 } : x)) ?? g);
        window.dispatchEvent(new Event("woms:group-chat-read"));
      })
      .catch(() => {});
  }, []);

  // โหลดข้อความเมื่อเปลี่ยนกลุ่ม
  useEffect(() => {
    if (!active) return;
    let alive = true;
    setLoadingMsgs(true);
    setMessages([]);
    setCards({});
    setReplyTo(null);
    setMsgError(null);
    setNewCount(0);
    setHasOlder(false);
    setHistoryMode(false);
    olderAnchor.current = null;
    // N-02: ตำแหน่งอ่านของห้องก่อนหน้าไม่ใช้กับห้องนี้
    readAnchorRef.current = null;
    stickRef.current = !focusMsg;
    pendingFocus.current = focusMsg;
    pollRef.current = EMPTY_POLL;
    olderRef.current = null;
    Promise.all([chatApi.messages(active), chatApi.group(active)])
      .then(([m, g]) => {
        if (!alive) return;
        const sorted = [...m.messages].sort(compareTimeline);
        setMessages(sorted);
        setCards(m.cards);
        setMembers(g.members);
        setHasOlder(hasMoreOlder(m.messages.length, m.cursor));
        pollRef.current = advancePoll(EMPTY_POLL, sorted, m.cursor);
        olderRef.current = m.cursor?.before ?? null;
        markRead(active);
        requestAnimationFrame(() => {
          const target = focusMsg ? document.getElementById(`msg-${focusMsg}`) : null;
          if (target) {
            pendingFocus.current = "";
            stickRef.current = false;
            target.scrollIntoView({ block: "center" });
          } else if (!focusMsg) scrollToBottom();
        });
      })
      .catch((e) => alive && setMsgError(e instanceof ApiError ? e.message : "โหลดข้อความไม่สำเร็จ"))
      .finally(() => alive && setLoadingMsgs(false));
    return () => {
      alive = false;
    };
  }, [active, focusMsg, markRead, scrollToBottom, reloadKey]);

  // ดึงข้อความใหม่เป็นระยะ (การ์ดได้สถานะล่าสุดทุกครั้งที่มีข้อความใหม่)
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const key = active;
      chatApi
        // Phase B: afterSeq + changedSince (ไม่ตกหล่นแม้ข้อความ commit ช้า) · backend รุ่นเดิม = since + overlap (CHAT-04)
        .messages(key, pollQuery(pollRef.current))
        .then((m) => {
          if (activeRef.current !== key) return;
          pollRef.current = advancePoll(pollRef.current, m.messages, m.cursor);
          if (!m.messages.length) return;
          // Q-R6-06: โหมดดูประวัติ — นับข้อความใหม่ไว้ แต่ไม่ต่อท้ายช่วงเก่า (กันรายการมีรู) · กด "กลับไปล่าสุด" เพื่อโหลดใหม่
          if (historyModeRef.current) {
            setNewCount((c) => c + m.messages.filter((x) => x.senderId !== user?.id).length);
            return;
          }
          const stick = stickRef.current;
          // เหตุการณ์ที่ส่งเข้าห้องช้า แทรกตามเวลาจริงด้านบน — ไม่นับเป็น "ข้อความใหม่ด้านล่าง"
          const n = newMessageCount(appendedMessages(messagesRef.current, freshMessages(messagesRef.current, m.messages)), user?.id, stick);
          if (n) setNewCount((c) => c + n);
          // D-14: รอบดึงอาจมีข้อความเดิมที่เพิ่งถูกยกเลิก — แทนที่ของเดิมด้วย placeholder
          setMessages((prev) => mergeMessages(prev, m.messages));
          setCards((c) => ({ ...c, ...m.cards }));
          markRead(key);
          if (stick) requestAnimationFrame(scrollToBottom);
        })
        .catch(() => {});
      loadGroups();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [active, markRead, loadGroups, user?.id, scrollToBottom]);

  // CHAT-01: โหลดข้อความก่อนหน้า (ทีละหน้า) โดยคงตำแหน่งที่กำลังอ่าน
  const loadOlder = useCallback(() => {
    const key = active;
    const before = olderQuery(olderRef.current, messages);
    if (!key || !before || loadingOlder) return;
    setLoadingOlder(true);
    chatApi
      .messages(key, { before })
      .then((m) => {
        if (activeRef.current !== key) return;
        const el = listRef.current;
        const fresh = freshMessages(messages, m.messages);
        if (m.cursor?.before) olderRef.current = m.cursor.before;
        // backend รุ่นเดิม: หน้าที่ไม่มีข้อความใหม่ = หมดแล้ว · Phase B: ใช้ hasMore (cursor ตรงตัว เดินหน้าเสมอ)
        if (!fresh.length) {
          setHasOlder(m.cursor ? hasMoreOlder(m.messages.length, m.cursor) && !!m.messages.length : false);
          return;
        }
        if (el) olderAnchor.current = { scrollHeight: el.scrollHeight, scrollTop: el.scrollTop };
        stickRef.current = false;
        setMessages((prev) => mergeMessages(prev, m.messages));
        setCards((c) => ({ ...m.cards, ...c }));
        setHasOlder(hasMoreOlder(m.messages.length, m.cursor));
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : "โหลดข้อความก่อนหน้าไม่สำเร็จ"))
      .finally(() => setLoadingOlder(false));
  }, [active, messages, loadingOlder, toast]);

  const byId = useMemo(() => new Map(messages.map((m) => [m.messageId, m])), [messages]);
  // CHAT-02: การ์ดคิวใบล่าสุดของแต่ละคิว (ใบอื่นเป็นประวัติเหตุการณ์)
  const liveCardIds = useMemo(() => latestQueueCardIds(messages), [messages]);
  // หลังกดปุ่มบนการ์ด — โหลดสถานะการ์ดล่าสุดของทั้งห้อง (ข้อความระบบใหม่มาตามรอบ poll)
  const refreshCards = useCallback(() => {
    if (!active) return;
    const key = active;
    chatApi
      .messages(key, pollQuery(pollRef.current))
      .then((m) => {
        if (activeRef.current !== key) return;
        setCards((c) => ({ ...c, ...m.cards }));
        setMessages((prev) => mergeMessages(prev, m.messages));
        pollRef.current = advancePoll(pollRef.current, m.messages, m.cursor);
      })
      .catch(() => {});
  }, [active]);
  const current = groups?.find((g) => g.groupKey === active) ?? null;

  const send = async () => {
    if (!active || sending) return;
    const body = text.trim();
    if (!body && !files.length) return;
    if (policy) {
      const problem = checkFiles(files, policy);
      if (problem) return toast.error(problem);
    }
    setSending(true);
    try {
      const attachments = await Promise.all(files.map(async (f) => ({ name: f.name, dataUrl: await fileToDataUrl(f) })));
      // ส่งเฉพาะผู้ที่ยังมี "@ชื่อ" อยู่ในข้อความ (ผู้ใช้ลบชื่อออกแล้ว = ไม่แท็ก)
      const mentions = mentionsToSend(mentionIds, members, body);
      // D-13: คีย์เดียวต่อการกดส่งหนึ่งครั้ง — ลองใหม่ (เครือข่ายหลุด/5xx) ด้วยคีย์เดิม จึงไม่ได้ข้อความหรือแจ้งเตือนซ้ำ
      const clientMessageId = newClientMessageId();
      const payload = { text: body, replyToId: replyTo?.messageId, attachments, jobRef: jobRef || undefined, mentions: mentions.length ? mentions : undefined, clientMessageId };
      const key = active;
      const r = await sendWithRetry(() => chatApi.send(key, payload), (e) => (e instanceof ApiError ? e.status : null));
      if (activeRef.current !== key) return;
      setMessages((prev) => mergeMessages(prev, [r.message]));
      // ข้อความของตนเองไม่เลื่อน afterSeq (ข้อความผู้อื่นที่ seq น้อยกว่าอาจยังไม่ถูกดึง) — มาซ้ำในรอบถัดไปแล้วตัดซ้ำด้วย messageId
      pollRef.current = advancePoll(pollRef.current, [r.message], null);
      setText("");
      setMentionIds([]);
      setFiles([]);
      setReplyTo(null);
      setJobRef("");
      requestAnimationFrame(scrollToBottom);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "ส่งข้อความไม่สำเร็จ");
    } finally {
      setSending(false);
    }
  };

  // "@คำ" ท้ายข้อความ → แสดงรายชื่อสมาชิกที่ขึ้นต้นด้วยคำนั้น
  const mentionQuery = mentionQueryOf(text);
  const mentionList = mentionOptions(members, mentionQuery, user?.id);
  const pickMention = (mm: { id: string; name: string }) => {
    setText((t) => applyMention(t, mm.name));
    setMentionIds((ids) => (ids.includes(mm.id) ? ids : [...ids, mm.id]));
  };

  const openCancel = (m: GroupMessage) => {
    const mode = canCancel(m, Date.now(), viewer);
    if (!mode) return toast.error(cancelErrorMessage(403));
    setCancelReason("");
    setCancelTarget({ m, mode });
  };
  const confirmCancel = async () => {
    if (!cancelTarget || !active || cancelling) return;
    const reason = cancelReason.trim();
    if (cancelTarget.mode === "ADMIN" && !reason) return toast.error("กรุณาระบุเหตุผลในการยกเลิกข้อความ");
    setCancelling(true);
    try {
      const r = await chatApi.cancel(active, cancelTarget.m.messageId, reason || undefined);
      setMessages((prev) => mergeMessages(prev, [r.message]));
      setReplyTo((cur) => (cur?.messageId === r.message.messageId ? null : cur));
      setCancelTarget(null);
      toast.success("ยกเลิกข้อความแล้ว");
      loadGroups();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      toast.error(cancelErrorMessage(status, e instanceof ApiError ? e.message : undefined));
      if (status === 409 || status === 403) {
        setCancelTarget(null);
        refreshCards();
      }
    } finally {
      setCancelling(false);
    }
  };

  const highlight = (id: string, tries = 0) => {
    const el = document.getElementById(`msg-${id}`);
    if (el) {
      stickRef.current = false;
      // DEF-R8-02 (พบจาก Browser E2E): smooth scroll ถูกการจัดตำแหน่งหลังรวมรายการตัดกลางทาง → ใช้ instant และยืนยันซ้ำหลัง layout นิ่ง
      el.scrollIntoView({ behavior: "auto", block: "center" });
      if (tries < 3) requestAnimationFrame(() => document.getElementById(`msg-${id}`)?.scrollIntoView({ behavior: "auto", block: "center" }));
      el.animate?.([{ backgroundColor: "rgba(25,118,210,0.18)" }, { backgroundColor: "transparent" }], { duration: 1600 });
      return;
    }
    if (tries < 10) requestAnimationFrame(() => highlight(id, tries + 1));
  };
  // Q-R6-06: ข้อความที่ยังไม่โหลด → โหลดช่วงรอบข้อความนั้นจาก backend (ตรวจสมาชิก/ข้อความยกเลิกที่ backend) แล้วเลื่อนไป
  const jumpTo = (id: string) => {
    if (planJump(messagesRef.current.map((m) => m.messageId), id) === "SCROLL") return highlight(id);
    const key = active;
    if (!key) return;
    chatApi
      .around(key, id, historyModeRef.current ? null : olderRef.current)
      .then((r) => {
        if (activeRef.current !== key) return;
        const next = applyAround(messagesRef.current, r, compareTimeline);
        olderAnchor.current = null;
        // ให้ ResizeObserver เดิม (กลไก focus ข้อความ) จัดตำแหน่งเมื่อรายการขยาย — ไม่ใช่เลื่อนไปท้าย
        pendingFocus.current = id;
        stickRef.current = false;
        setMessages(next.messages);
        setCards((c) => ({ ...c, ...r.cards }));
        olderRef.current = next.olderCursor;
        setHasOlder(next.hasOlder);
        if (next.historyMode) setHistoryMode(true);
        requestAnimationFrame(() => highlight(id));
      })
      .catch((e) => toast.error(jumpErrorMessage(e instanceof ApiError ? e.status : undefined)));
  };
  // CHAT-SR02: ไปผลค้นหาในห้อง — ปิดคีย์บอร์ดมือถือก่อน ให้เห็นข้อความ
  const goSearchResult = (id: string) => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    jumpTo(id);
  };

  if (groupsError && !groups) return <Alert severity="error">{groupsError}</Alert>;
  if (!groups) return <WomsLoadingState />;
  if (!groups.length) return <WomsEmptyState title="คุณยังไม่ได้เป็นสมาชิกกลุ่มใด" />;

  const groupList = (
    <Paper variant="outlined" sx={{ height: "100%", overflowY: "auto" }}>
      <List dense disablePadding>
        {/* Full QA 16 ธ.ค. 69 (QA-006 · axe list): ลูกของ <ul> ต้องเป็น <li> — ห่อลิงก์ด้วย ListItem */}
        {groups.map((g) => (
          <ListItem key={g.groupKey} disablePadding>
          <ListItemButton
            selected={g.groupKey === active}
            component={Link}
            href={`/group-chat?g=${encodeURIComponent(g.groupKey)}`}
            sx={{ borderBottom: 1, borderColor: "divider", py: 1.25 }}
          >
            <ListItemText
              primary={
                <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                  <Typography fontWeight={g.unread ? 700 : 500} noWrap>
                    {g.name}
                  </Typography>
                  {g.unread ? <Badge color="error" badgeContent={g.unread > 99 ? "99+" : g.unread} sx={{ mr: 1.5 }} /> : null}
                </Stack>
              }
              secondary={
                g.lastMessage
                  ? g.lastMessage.cancelled
                    ? `${g.lastMessage.senderName}: ${cancelledLabel(g.lastMessage)}`
                    : `${g.lastMessage.kind === "TEXT" ? g.lastMessage.senderName + ": " : ""}${(g.lastMessage.text || "ไฟล์แนบ").slice(0, 50)}`
                  : g.type === "CHECK_QUEUE"
                  ? "Sale ทุกคน + Admin"
                  : g.type === "TEAM"
                  ? "Sale ในทีม + Admin"
                  : "ยังไม่มีข้อความ"
              }
              secondaryTypographyProps={{ noWrap: true }}
            />
          </ListItemButton>
          </ListItem>
        ))}
      </List>
    </Paper>
  );

  // D-02: จัดสรรพื้นที่ตามความสูงจริง — ช่องพิมพ์/ปุ่มส่งต้องอยู่ในจอก่อน (ก่อนวัดครั้งแรก = แบบเต็ม)
  const paneLayout = chatPaneLayout(paneHeight ?? Number.MAX_SAFE_INTEGER);
  const compactHeader = paneLayout.header === "compact";
  const conversation = active ? (
    <Paper variant="outlined" sx={{ height: "100%", display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, overflow: "hidden" }}>
      {paneLayout.header === "hidden" && !search.open ? null : (
      <Stack
        direction="row"
        alignItems="center"
        spacing={1}
        sx={{ px: compactHeader ? 1 : 1.5, py: compactHeader ? 0.25 : 1, borderBottom: 1, borderColor: "divider", flexShrink: 0 }}
        data-testid="chat-header"
        data-mode={paneLayout.header}
      >
        {search.open ? (
          <ChatSearchBar s={search} onGo={goSearchResult} compact={compactHeader} />
        ) : (
        <>
        {!wide ? (
          <IconButton aria-label="กลับไปรายการกลุ่ม" onClick={() => router.push("/group-chat")} size={compactHeader ? "small" : "medium"}>
            <ArrowBackIcon />
          </IconButton>
        ) : null}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography fontWeight={700} noWrap>
            {current?.name ?? ""}
          </Typography>
          {compactHeader ? null : (
            <Typography variant="caption" color="text.secondary">
              สมาชิก {members.length} คน
            </Typography>
          )}
        </Box>
        <Tooltip title="ค้นหาในกลุ่ม">
          <IconButton aria-label="ค้นหาข้อความในกลุ่ม" onClick={search.openSearch} size={compactHeader ? "small" : "medium"} data-testid="chat-search-open">
            <SearchIcon />
          </IconButton>
        </Tooltip>
        <Tooltip title="สมาชิก">
          <IconButton aria-label="ดูสมาชิก" onClick={() => setShowMembers(true)} size={compactHeader ? "small" : "medium"}>
            <GroupIcon />
          </IconButton>
        </Tooltip>
        {!compactHeader && (active === CHECK_QUEUE_GROUP || active.startsWith("TEAM-")) && (has("svcqueue:request") || has("svcqueue:admin")) ? (
          <Button component={Link} href="/service-queue/new" variant="contained" size="small" startIcon={<AddIcon />}>
            เปิดคิว
          </Button>
        ) : null}
        </>
        )}
      </Stack>
      )}

      <Box sx={{ flex: 1, minHeight: 0, position: "relative", display: "flex", flexDirection: "column" }}>
      <Box
        ref={listRef}
        onScroll={onListScroll}
        data-testid="chat-scroll"
        sx={{ flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", px: 1.5, py: 1, bgcolor: "grey.50" }}
        aria-live="polite"
      >
       <Box ref={contentRef} data-testid="chat-messages">
        {historyMode ? (
          <Alert
            severity="info"
            sx={{ mb: 1, position: "sticky", top: 0, zIndex: 1 }}
            data-testid="chat-history-mode"
            action={
              <Button size="small" onClick={() => setReloadKey((k) => k + 1)}>
                กลับไปข้อความล่าสุด
              </Button>
            }
          >
            กำลังดูข้อความเก่า{newCount ? ` · มีข้อความใหม่ ${newCount > 99 ? "99+" : newCount}` : ""}
          </Alert>
        ) : null}
        {!loadingMsgs && hasOlder ? (
          <Box sx={{ textAlign: "center", mb: 1 }}>
            <Button size="small" variant="outlined" onClick={loadOlder} disabled={loadingOlder} data-testid="load-older">
              {loadingOlder ? "กำลังโหลด…" : "โหลดข้อความก่อนหน้า"}
            </Button>
          </Box>
        ) : null}
        {loadingMsgs ? <WomsLoadingState rows={3} /> : null}
        {msgError ? <Alert severity="error">{msgError}</Alert> : null}
        {!loadingMsgs && !messages.length && !msgError ? (
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center", mt: 4 }}>
            ยังไม่มีข้อความในกลุ่มนี้
          </Typography>
        ) : null}
        {messages.map((m) => {
          const mine = m.senderId === user?.id;
          const highlight = m.messageId === focusMsg;
          if (m.cancelled) {
            // D-14: placeholder — ไม่มีข้อความ ไฟล์แนบ หรือผู้ถูกแท็ก (backend ไม่ส่งมาอยู่แล้ว)
            return (
              <Stack
                id={`msg-${m.messageId}`}
                key={m.messageId}
                direction="row"
                justifyContent={mine ? "flex-end" : "flex-start"}
                sx={{ my: 1, borderRadius: 1, outline: highlight ? "2px solid" : "none", outlineColor: "warning.main" }}
                data-testid="cancelled-message"
              >
                {mine ? null : <UserAvatar userId={m.senderId} name={m.senderName} size={36} sx={{ mr: 1, mt: 2.25, flexShrink: 0 }} />}
                <Box sx={{ maxWidth: { xs: "calc(92% - 44px)", md: "75%" } }}>
                  <Typography variant="caption" color="text.secondary" component="div" sx={{ textAlign: mine ? "right" : "left" }}>
                    {`${m.senderName} · ${ROLE_LABEL[m.senderRole] ?? m.senderRole}`} · {bangkokTime(m.createdAt)}
                  </Typography>
                  <Paper elevation={0} sx={{ p: 1.25, bgcolor: "grey.100", border: 1, borderStyle: "dashed", borderColor: "divider" }}>
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <BlockIcon fontSize="small" color="disabled" />
                      <Typography variant="body2" color="text.secondary" sx={{ fontStyle: "italic" }}>
                        {cancelledLabel(m)}
                      </Typography>
                    </Stack>
                    {m.cancelReason || m.cancelledBy ? (
                      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
                        {m.cancelledBy ? `ยกเลิกโดย ${m.cancelledBy}` : ""}
                        {m.cancelledAt ? ` · ${bangkokTime(m.cancelledAt)}` : ""}
                        {m.cancelReason ? ` · เหตุผล: ${m.cancelReason}` : ""}
                      </Typography>
                    ) : null}
                  </Paper>
                </Box>
              </Stack>
            );
          }
          const cancelMode = canCancel(m, nowMs, viewer);
          if (m.kind === "SYSTEM" && m.event) {
            return <TimelineEventLine key={m.messageId} m={m} highlight={highlight} />;
          }
          if (m.kind === "SYSTEM") {
            return (
              <Box id={`msg-${m.messageId}`} key={m.messageId} sx={{ textAlign: "center", my: 1 }}>
                <Typography
                  variant="caption"
                  sx={{ display: "inline-block", bgcolor: highlight ? "warning.light" : "grey.200", px: 1.5, py: 0.5, borderRadius: 2, maxWidth: "90%" }}
                >
                  {m.text}
                </Typography>
                {m.ref ? (
                  <Button size="small" component={Link} href={`/service-queue/${m.ref.queueId}`} sx={{ ml: 0.5 }}>
                    เปิดคิว
                  </Button>
                ) : null}
              </Box>
            );
          }
          return (
            <Stack
              id={`msg-${m.messageId}`}
              key={m.messageId}
              direction="row"
              justifyContent={mine && m.kind !== "CARD" ? "flex-end" : "flex-start"}
              sx={{ my: 1, borderRadius: 1, outline: highlight ? "2px solid" : "none", outlineColor: "warning.main" }}
            >
              {/* CHAT-AV01: รูปโปรไฟล์ผู้ส่งแบบ LINE — ข้อความของคนอื่น · CHAT-SYS01: การ์ดระบบใช้รูป "ระบบ WOMS" ชิดซ้ายเสมอ */}
              {m.kind === "CARD" ? (
                <SystemAvatar size={36} sx={{ mr: 1, mt: 2.25, flexShrink: 0 }} />
              ) : mine ? null : (
                <UserAvatar userId={m.senderId} name={m.senderName} size={36} sx={{ mr: 1, mt: 2.25, flexShrink: 0 }} />
              )}
              <Box sx={{ maxWidth: { xs: mine && m.kind !== "CARD" ? "92%" : "calc(92% - 44px)", md: "75%" }, minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" component="div" sx={{ textAlign: mine && m.kind !== "CARD" ? "right" : "left" }}>
                  {m.kind === "CARD" ? (
                    <SystemSenderLabel time={bangkokTime(occurredAtOf(m))} />
                  ) : (
                    `${m.senderName} · ${ROLE_LABEL[m.senderRole] ?? m.senderRole} · ${bangkokTime(occurredAtOf(m))}`
                  )}
                </Typography>
                {m.jobCard ? (
                  <JobCardView card={m.jobCard} />
                ) : null}
                {m.jobCard?.type === "JOB_CLOSED" ? (
                  m.attachments?.length ? (
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                      {m.attachments.map((a) => (
                        <Attachment key={a.fileId} a={a} onPreview={(src, name) => setPreview({ src, name })} />
                      ))}
                    </Stack>
                  ) : null
                ) : m.kind === "CARD" && m.ref ? (
                  liveCardIds.has(m.messageId) ? (
                    // CHAT-02: ใบล่าสุดของคิว — เหตุการณ์นี้ + สถานะปัจจุบันและปุ่ม (backend ตรวจ version ทุกปุ่ม)
                    <Box data-testid="queue-live-card" data-queue-id={m.ref.queueId}>
                      {m.text ? (
                        <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5, maxWidth: 440, whiteSpace: "pre-wrap" }}>
                          {m.text}
                        </Typography>
                      ) : null}
                      <QueueCardView card={cards[m.ref.queueId]} fallback={m.ref} onChanged={refreshCards} />
                    </Box>
                  ) : (
                    <QueueEventCard m={m} />
                  )
                ) : (
                  <Paper elevation={0} sx={{ p: 1.25, bgcolor: mine ? "primary.light" : "background.paper", border: 1, borderColor: "divider" }}>
                    {m.replyTo ? (
                      <Box
                        role="button"
                        tabIndex={0}
                        onClick={() => jumpTo(m.replyTo!.messageId)}
                        onKeyDown={(e) => (e.key === "Enter" ? jumpTo(m.replyTo!.messageId) : undefined)}
                        sx={{ borderLeft: 3, borderColor: "primary.main", pl: 1, mb: 0.75, cursor: "pointer", bgcolor: "rgba(0,0,0,0.04)", borderRadius: 0.5 }}
                      >
                        <Typography variant="caption" fontWeight={700} component="div">
                          ตอบกลับ {m.replyTo.kind === "CARD" ? "การ์ดคิว" : m.replyTo.senderName}
                        </Typography>
                        <Typography variant="caption" component="div" color="text.secondary" sx={m.replyTo.cancelled ? { fontStyle: "italic" } : undefined}>
                          {m.replyTo.cancelled ? "ข้อความนี้ถูกยกเลิก" : <Highlight text={m.replyTo.excerpt} term={searchTerm} />}
                        </Typography>
                        {m.replyTo.ref ? (
                          <Typography variant="caption" component={Link} href={`/service-queue/${m.replyTo.ref.queueId}`} onClick={(e) => e.stopPropagation()}>
                            {m.replyTo.ref.queueNo}
                            {m.replyTo.ref.jobId ? ` / ${m.replyTo.ref.jobId}` : ""}
                          </Typography>
                        ) : null}
                      </Box>
                    ) : null}
                    {m.text ? (
                      <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                        <Highlight text={m.text} term={searchTerm} />
                      </Typography>
                    ) : null}
                    {m.mentions?.length ? (
                      <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }} aria-label="ผู้ถูกแท็ก">
                        {m.mentions.map((mm) => (
                          <Chip
                            key={mm.userId}
                            size="small"
                            color={mm.userId === user?.id ? "warning" : "default"}
                            label={`@${mm.name} · ${ROLE_LABEL[mm.role] ?? mm.role}`}
                            data-user-id={mm.userId}
                          />
                        ))}
                      </Stack>
                    ) : null}
                    {m.attachments?.length ? (
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: m.text ? 1 : 0 }}>
                        {m.attachments.map((a) => (
                          <Attachment key={a.fileId} a={a} onPreview={(src, name) => setPreview({ src, name })} />
                        ))}
                      </Stack>
                    ) : null}
                  </Paper>
                )}
                <Box sx={{ textAlign: mine && m.kind !== "CARD" ? "right" : "left" }}>
                  <Button size="small" startIcon={<ReplyIcon fontSize="small" />} onClick={() => setReplyTo(m)} sx={{ minWidth: 0, fontSize: 12 }}>
                    ตอบกลับ
                  </Button>
                  {cancelMode ? (
                    <Button
                      size="small"
                      color="error"
                      startIcon={<BlockIcon fontSize="small" />}
                      onClick={() => openCancel(m)}
                      sx={{ minWidth: 0, fontSize: 12, ml: 0.5 }}
                      data-testid="cancel-message"
                    >
                      ยกเลิกข้อความ
                    </Button>
                  ) : null}
                </Box>
              </Box>
            </Stack>
          );
        })}
       </Box>
      </Box>
      <ChatSearchResults s={search} members={members} roleLabel={(r) => ROLE_LABEL[r] ?? r} onGo={goSearchResult} />
      {newCount > 0 ? (
        <Button
          variant="contained"
          size="small"
          // กระโดดไปล่างสุดทันที (smooth scroll ระยะไกลถูก scroll event ระหว่างทางตัดสถานะ "อยู่ล่าง" จนหยุดก่อนถึง)
          onClick={scrollToBottom}
          endIcon={<KeyboardArrowDownIcon />}
          data-testid="new-message-indicator"
          sx={{ position: "absolute", bottom: 12, left: "50%", transform: "translateX(-50%)", borderRadius: 4, boxShadow: 3, zIndex: 1 }}
        >
          ข้อความใหม่ {newCount > 99 ? "99+" : newCount}
        </Button>
      ) : null}
      </Box>

      {/* CHAT-SR02: ระหว่างค้นหาซ่อนช่องพิมพ์แบบ LINE (ปิดการค้นหาแล้วกลับมา) */}
      {search.open ? null : readOnlyChat ? (
        <Box sx={{ borderTop: 1, borderColor: "divider", p: 1, flexShrink: 0 }} data-testid="chat-readonly">
          <Typography variant="body2" color="text.secondary">สิทธิ์ของคุณดูแชทได้อย่างเดียว (RBAC Matrix CHAT-01) — ส่ง/ตอบกลับ/แท็กไม่ได้</Typography>
        </Box>
      ) : (
      <Box
        sx={{ borderTop: 1, borderColor: "divider", p: paneLayout.header === "full" ? 1 : 0.5, flexShrink: 0, display: "flex", flexDirection: "column", maxHeight: paneLayout.composerMaxPx }}
        data-testid="chat-composer"
      >
        {/* D-02: ส่วนเสริมเหนือแถวพิมพ์ — จำกัดความสูงและเลื่อนในตัวเอง แถวพิมพ์ + ปุ่มส่งจึงอยู่ในจอเสมอ */}
        <Box sx={{ maxHeight: paneLayout.extrasMaxPx, overflowY: "auto", minHeight: 0, flexShrink: 1 }} data-testid="chat-composer-extras">
        {replyTo ? (
          <Stack direction="row" alignItems="center" sx={{ bgcolor: "grey.100", borderRadius: 1, px: 1, py: 0.5, mb: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="caption" fontWeight={700}>
                ตอบกลับ {replyTo.kind === "CARD" ? `การ์ดคิว ${replyTo.ref?.queueNo ?? ""}` : replyTo.senderName}
              </Typography>
              {paneLayout.compactReply ? null : (
                <Typography variant="caption" component="div" noWrap color="text.secondary">
                  {replyTo.kind === "CARD" ? replyTo.ref?.jobId ?? "" : replyTo.text || "ไฟล์แนบ"}
                </Typography>
              )}
            </Box>
            <IconButton size="small" aria-label="ยกเลิกการตอบกลับ" onClick={() => setReplyTo(null)}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        ) : null}
        {jobRef ? (
          <Stack direction="row" alignItems="center" sx={{ bgcolor: "info.light", borderRadius: 1, px: 1, py: 0.5, mb: 1 }} data-testid="job-ref-chip">
            <Typography variant="caption" sx={{ flex: 1 }}>
              อ้างอิงใบงาน <strong>{jobRef}</strong> — พิมพ์ข้อความถึง Admin แล้วกดส่ง (ระบบยังไม่ส่งแทนคุณ)
            </Typography>
            <IconButton size="small" aria-label="เอาอ้างอิงใบงานออก" onClick={() => setJobRef("")}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        ) : null}
        {files.length ? (
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
            {files.map((f, i) => (
              <Chip key={`${f.name}-${i}`} size="small" label={`${f.name} (${fileSizeLabel(f.size)})`} onDelete={() => setFiles(files.filter((_, j) => j !== i))} />
            ))}
          </Stack>
        ) : null}
        {mentionQuery !== null && mentionList.length ? (
          <Paper variant="outlined" sx={{ mb: 1, maxHeight: paneLayout.mentionMaxPx, overflowY: "auto" }} role="listbox" aria-label="เลือกผู้ใช้ที่จะแท็ก">
            {mentionList.map((mm) => (
              <Box
                key={mm.id}
                role="option"
                aria-selected={false}
                tabIndex={0}
                onClick={() => pickMention(mm)}
                onKeyDown={(e) => (e.key === "Enter" ? pickMention(mm) : undefined)}
                sx={{ px: 1.5, py: 0.75, cursor: "pointer", "&:hover": { bgcolor: "action.hover" } }}
              >
                <Typography variant="body2">
                  @{mm.name} <Typography component="span" variant="caption" color="text.secondary">· {ROLE_LABEL[mm.role] ?? mm.role}</Typography>
                </Typography>
              </Box>
            ))}
          </Paper>
        ) : null}
        </Box>
        <Stack direction="row" spacing={1} alignItems="flex-end" sx={{ flexShrink: 0 }} data-testid="chat-input-row">
          <input
            ref={fileInput}
            type="file"
            hidden
            multiple
            accept={(policy?.mime ?? []).join(",")}
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              e.target.value = "";
              const next = [...files, ...picked];
              const problem = policy ? checkFiles(next, policy) : null;
              if (problem) toast.error(problem);
              else setFiles(next);
            }}
          />
          <Tooltip title="แนบรูปหรือไฟล์ (JPG/PNG/WEBP/GIF/PDF)">
            <IconButton aria-label="แนบไฟล์" onClick={() => fileInput.current?.click()} disabled={sending}>
              <AttachFileIcon />
            </IconButton>
          </Tooltip>
          <TextField
            fullWidth
            multiline
            maxRows={paneLayout.inputMaxRows}
            size="small"
            placeholder="พิมพ์ข้อความ… (Enter ส่ง · Shift+Enter ขึ้นบรรทัด)"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
            inputProps={{ "aria-label": "ข้อความ", maxLength: 4000 }}
          />
          <IconButton color="primary" aria-label="ส่งข้อความ" onClick={() => void send()} disabled={sending || (!text.trim() && !files.length)}>
            <SendIcon />
          </IconButton>
        </Stack>
      </Box>
      )}
    </Paper>
  ) : (
    <Paper variant="outlined" sx={{ height: "100%", display: "grid", placeItems: "center" }}>
      <Typography color="text.secondary">เลือกกลุ่มทางซ้ายเพื่อเริ่มแชท</Typography>
    </Paper>
  );

  return (
    <>
      {/* มือถือขณะเปิดห้อง: ซ่อนหัวหน้า ให้พื้นที่แชทเต็มจอ (หัวห้องมีปุ่มย้อนกลับ) */}
      {wide || !active ? (
        <WomsPageHeader title="แชทกลุ่ม" subtitle="กลุ่มเช็คคิว และกลุ่มงานช่าง (หนึ่งกลุ่มต่อช่าง ใช้ร่วมหลายคิว/หลาย JN)" />
      ) : null}
      <Box
        ref={paneRef}
        data-testid="chat-pane"
        // ก่อนวัดครั้งแรก (render แรก) ใช้ค่าประมาณจาก CSS · หลังวัดใช้ค่าจริง
        //   D-02: ไม่มี minHeight — พื้นที่แชทสูงไม่เกินส่วนที่มองเห็น ไม่งั้นช่องพิมพ์/ปุ่มส่งถูกดันออกนอกจอ
        //   พื้นที่เหลือน้อยกว่าแถวพิมพ์ → เลื่อนขึ้นทับ AppBar/หัวหน้าเท่าที่จำเป็น (pullUp) ให้ปุ่มส่งอยู่ในจอ
        sx={
          paneFit === null
            ? { height: { xs: "calc(100dvh - 170px)", md: "calc(100dvh - 190px)" } }
            : paneFit.pullUp
              ? { height: paneFit.height, mt: `-${paneFit.pullUp}px`, position: "relative", zIndex: theme.zIndex.appBar + 1 }
              : { height: paneFit.height }
        }
      >
        {wide ? (
          // D-FE-02 A: Tablet landscape (md 900–1199) รายการกลุ่ม 240px ให้ช่องสนทนากว้างขึ้น · จอใหญ่ (lg ≥ 1200) 300px เท่าเดิม
          <Box sx={{ display: "grid", gridTemplateColumns: { md: "240px 1fr", lg: "300px 1fr" }, gap: 2, height: "100%" }}>
            {groupList}
            {conversation}
          </Box>
        ) : active ? (
          conversation
        ) : (
          groupList
        )}
      </Box>

      <Dialog open={showMembers} onClose={() => setShowMembers(false)} fullWidth maxWidth="xs">
        <DialogTitle>สมาชิก — {current?.name}</DialogTitle>
        <DialogContent>
          <List dense>
            {members.map((m) => (
              <Stack key={m.id} component="li" direction="row" spacing={1.5} alignItems="center" sx={{ py: 0.5 }}>
                <UserAvatar userId={m.id} name={m.name} size={36} />
                <ListItemText primary={m.name} secondary={ROLE_LABEL[m.role] ?? m.role} />
              </Stack>
            ))}
          </List>
        </DialogContent>
      </Dialog>

      <Dialog open={!!cancelTarget} onClose={() => (cancelling ? undefined : setCancelTarget(null))} fullWidth maxWidth="xs">
        <DialogTitle>ยกเลิกข้อความ</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            {cancelTarget?.mode === "ADMIN"
              ? `ยกเลิกข้อความของ ${cancelTarget.m.senderName} ในฐานะผู้ดูแลระบบ — สมาชิกจะเห็นว่า "ข้อความนี้ถูกยกเลิกโดยผู้ดูแลระบบ" และเนื้อหาเดิมเก็บไว้ในประวัติที่ผู้มีสิทธิ์ตรวจสอบเท่านั้น`
              : `ยกเลิกข้อความนี้? สมาชิกจะเห็นว่า "ข้อความนี้ถูกยกเลิก" (ยกเลิกได้ภายใน 15 นาทีหลังส่ง)`}
          </Typography>
          {cancelTarget?.mode === "ADMIN" ? (
            <TextField
              autoFocus
              fullWidth
              required
              multiline
              minRows={2}
              size="small"
              label="เหตุผลในการยกเลิก"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              error={!cancelReason.trim()}
              helperText={!cancelReason.trim() ? "ต้องระบุเหตุผล" : " "}
              inputProps={{ maxLength: 500 }}
            />
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCancelTarget(null)} disabled={cancelling}>
            ไม่ยกเลิก
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => void confirmCancel()}
            disabled={cancelling || (cancelTarget?.mode === "ADMIN" && !cancelReason.trim())}
          >
            ยกเลิกข้อความ
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!preview} onClose={() => setPreview(null)} maxWidth="lg">
        <DialogTitle>{preview?.name}</DialogTitle>
        <DialogContent>{preview ? <Box component="img" src={preview.src} alt={preview.name} sx={{ maxWidth: "100%", maxHeight: "75vh" }} /> : null}</DialogContent>
        <DialogActions>
          <Button variant="outlined" onClick={() => setPreview(null)}>
            ปิด
          </Button>
          <Button variant="contained" startIcon={<DownloadIcon />} data-testid="chat-preview-download" onClick={() => preview && downloadDataUrl(preview.src, preview.name)}>
            ดาวน์โหลด
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export default function GroupChatPage() {
  return (
    <WomsPermissionGate anyOf={["chat:check_queue", "chat:tech_groups", "chat:own_tech_group", "chat:read_all"]}>
      <Suspense fallback={<WomsLoadingState />}>
        <GroupChatInner />
      </Suspense>
    </WomsPermissionGate>
  );
}
