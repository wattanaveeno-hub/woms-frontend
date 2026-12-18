"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useServerPage } from "@/lib/useServerPage";
import { bangkokDateTime } from "@/lib/date";
import Link from "next/link";
import { apptRelative } from "@/lib/apptRelative";
import { useRouter } from "next/navigation";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import { api, type JobCounts, ApiError } from "@/lib/api";
import { JOB_STAGE_LABEL, type JobDateScope, type JobListItem, type JobStage, type JobStatus, type Options } from "@/lib/types";
import { bangkokToday } from "@/lib/date";
import { jobTypeLabel, subTypeLabel, fmtDateTime } from "@/lib/options";
import { useUrlFilters } from "@/lib/urlFilters";
import { FEATURES } from "@/lib/features";
import {
  JobStatusChip,
  WomsDataTable,
  WomsFilterPanel,
  WomsPageHeader,
  WomsSearchBar,
  type WomsColumn,
} from "@/components/woms";
import JobDraftsCard from "@/components/JobDraftsCard";
import { useAuth } from "@/lib/AuthContext";


/**
 * Redesign: แท็บตามสิ่งที่ผู้ใช้ต้องทำ แทน dropdown สถานะ — แต่ละแท็บคือชุดตัวกรองเดิม (status / dateScope / stage)
 * จำนวนต่อแท็บนับที่เซิร์ฟเวอร์ (GET /api/jobs/counts) ให้เห็นทันทีว่าค้างตรงไหน
 */
type TabKey = "todo" | "today" | "late" | "review" | "allocate" | "hold" | "closed" | "cancelled" | "all";
const TABS: { key: TabKey; label: string; set: { status: string; dateScope: string; stage: string } }[] = [
  // FB-15: ใบงานติดตั้ง/ส่งเครื่องที่ยังไม่ได้จัดเครื่องจริง (เครื่องยังเป็นเลขชั่วคราว)
  // QA 3/12/69: ย้ายมาไว้หน้าสุด (มีแจ้งเตือน "ใบงานรอจัดเครื่อง" ถึง Admin ด้วย)
  { key: "allocate", label: "รอจัดเครื่อง", set: { status: "OPEN", dateScope: "", stage: "ALLOCATE" } },
  { key: "todo", label: "ต้องทำ", set: { status: "OPEN", dateScope: "", stage: "" } },
  { key: "today", label: "วันนี้", set: { status: "OPEN", dateScope: "TODAY", stage: "" } },
  { key: "late", label: "เลยนัด", set: { status: "OPEN", dateScope: "OVERDUE", stage: "" } },
  // FB-24: รอตรวจปิด = ส่งงานรอตรวจ (ใบงานเปิด) + ช่างปิดงานแล้วรอ Admin ตรวจ (ใบงานปิด)
  { key: "review", label: "รอตรวจปิด", set: { status: "ALL", dateScope: "", stage: "REVIEW" } },
  { key: "hold", label: "พักงาน", set: { status: "HOLD", dateScope: "", stage: "" } },
  { key: "closed", label: "ปิดแล้ว", set: { status: "CLOSED", dateScope: "", stage: "" } },
  { key: "cancelled", label: "ยกเลิก", set: { status: "CANCELLED", dateScope: "", stage: "" } },
  // "ALL" แทนค่าว่าง — ค่าว่างถูกตีความเป็นค่าตั้งต้น (ต้องทำ) เมื่อเปิดลิงก์/รีเฟรช
  { key: "all", label: "ทั้งหมด", set: { status: "ALL", dateScope: "", stage: "" } },
];
function tabOf(f: { status: string; dateScope: string; stage: string }): TabKey {
  const t = TABS.find((x) => x.set.status === f.status && x.set.dateScope === f.dateScope && x.set.stage === (f.stage || ""));
  return t?.key ?? "all";
}
/** FB-24 */
function needsReview(j: JobListItem): boolean {
  return (j.status === "OPEN" && (j as any).stage === "SUBMITTED") || (j.status === "CLOSED" && (j as any).closeReview?.status === "PENDING");
}
function typeText(j: JobListItem) {
  return `${jobTypeLabel[j.jobType]}${
    j.jobSubType ? ` · ${subTypeLabel[j.jobSubType as "PICKUP_REPAIR" | "RETURN"]}` : ""
  }`;
}

/** เวลาเปิดใบงาน (ISO) → "12 พ.ย. 14:20" ตามเวลาไทย */
function fmtOpened(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return bangkokDateTime(d); // FB-10
}

export default function JobsPage() {
  // DN-07: ปุ่มเปิดงานเฉพาะผู้มี jobs:create (ช่างไม่เปิดใบงานเอง — Handoff p2/p12)
  const { has } = useAuth();
  const canCreate = has("jobs:create");
  // DEF-P5-01: ปุ่ม "ตรวจปิด" = ขั้นยืนยัน/ตีกลับรายการส่งงาน — backend ใช้สิทธิ์ jobs:edit (POST /api/submissions/:id/confirm|reject)
  // ช่างมี jobs:close (ปิดงานของตัวเอง) แต่ไม่มี jobs:edit จึงต้องไม่เห็นปุ่ม "ตรวจปิด"
  const canReview = has("jobs:edit");
  const router = useRouter();
  const [jobs, setJobs] = useState<JobListItem[]>([]); // รายการไม่มีรูป/ลายเซ็น (Phase 9.1)
  const [options, setOptions] = useState<Options | null>(null);
  /*
   * QA BUG-009 — ตัวกรองสะท้อนลง URL แล้ว ทำให้ส่งลิงก์/bookmark/F5/ปุ่ม Back ใช้งานได้จริง
   * `dateScope` ยังเป็นช่วงวันนัดที่เซิร์ฟเวอร์เป็นคนเทียบให้ (ใช้โดยการ์ดบนแดชบอร์ด)
   * ตัวกรองทั้งหมดส่งให้ API กรอง (ไม่ได้กรองเฉพาะฝั่งหน้าเว็บ)
   */
  const [f, setF] = useUrlFilters({ status: "OPEN", dateScope: "", team: "", q: "", owner: "", sales: "", sort: "", stage: "" });
  const stage = f.stage as JobStage | "";
  const tab = tabOf(f);
  const today = bangkokToday();
  // จำนวนต่อแท็บ — PERF-01: นับที่เซิร์ฟเวอร์ (ไม่โหลดใบงานทั้งหมดมานับ)
  const [counts, setCounts] = useState<JobCounts | null>(null);
  // PERF-01: แบ่งหน้าที่เซิร์ฟเวอร์ (25/50/100 ต่อหน้า) — เปลี่ยนตัวกรองแล้วกลับหน้า 1
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const status = f.status as JobStatus | "";
  const dateScope = f.dateScope as JobDateScope | "";
  const team = f.team;
  const q = f.q;
  // JOB-01: ค่าตั้งต้นเรียงตามเวลาเปิดงานใหม่ → เก่า · เลือกเรียงตามวันนัดได้
  const sort = f.sort === "appointment" ? "appointment" : "opened";
  const owner = f.owner; // "" = ทุกคน · "me" = งานที่ฉันเปิด
  const sales = f.sales;
  const [qDebounced, setQDebounced] = useState("");
  // review L-6: เปลี่ยนตัวกรองแล้วกลับหน้า 1 ใน render เดียวกัน (ยิง API ครั้งเดียว)
  const [page, setPage] = useServerPage(JSON.stringify([status, team, dateScope, qDebounced, owner, sales, sort, stage]));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadSeqRef = useRef(0);

  // หน่วงคำค้น ~350ms กันยิง API ทุกตัวอักษร (ทีม/สถานะยังกรองทันที)
  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q), 350);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async () => {
    // กันคำตอบที่มาช้าทับผลลัพธ์ใหม่กว่า — นับรอบไว้ แล้วเช็คก่อน set state
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      // ตัวกรอง/ค้นหา/เรียง/ขั้นงาน ทำที่เซิร์ฟเวอร์ทั้งหมด — ค้นหาได้ทุกใบ ไม่ใช่เฉพาะหน้าที่เห็น
      const res = await api.listJobs({
        status: status && (status as string) !== "ALL" ? status : undefined,
        team: team || undefined,
        dateScope: dateScope || undefined,
        q: qDebounced || undefined,
        createdBy: owner || undefined,
        salesPerson: sales || undefined,
        sort,
        stage: stage || undefined,
        page,
        pageSize,
      });
      if (seq !== loadSeqRef.current) return;
      setJobs(res.jobs);
      setTotal(res.total ?? res.jobs.length);
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      setError(e instanceof ApiError ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [status, team, dateScope, qDebounced, owner, sales, sort, stage, page, pageSize]);


  useEffect(() => {
    api
      .jobCounts({ team: team || undefined, createdBy: owner || undefined, salesPerson: sales || undefined })
      .then(setCounts)
      .catch(() => setCounts(null));
  }, [team, owner, sales]);

  useEffect(() => {
    api.getOptions().then(setOptions).catch(() => setOptions(null));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const chatButton = (j: JobListItem) =>
    // HIDE-01: แชทต่องานซ่อนไว้จนกว่าจะเปิดฟังก์ชัน
    FEATURES.chat ? (
      <Tooltip title="เปิดแชท / ส่งงาน">
        <IconButton
          size="small"
          component={Link}
          href={`/jobs/${j.jobId}/chat`}
          aria-label={`เปิดแชทงาน ${j.jobId}`}
          onClick={(e: React.MouseEvent) => e.stopPropagation()}
        >
          <ChatBubbleOutlineIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    ) : null;

  const columns: WomsColumn<JobListItem>[] = [
    {
      key: "opened",
      label: "เปิดงานเมื่อ",
      sortValue: (j) => j.createdAt || "",
      render: (j) => (
        <Stack spacing={0}>
          <Typography component="span" sx={{ fontSize: 13, color: "text.primary" }}>
            {fmtOpened(j.createdAt)}
          </Typography>
          <Typography component="span" sx={{ fontSize: 12, color: "text.secondary" }}>
            {j.createdByName ? `โดย ${j.createdByName}` : "—"}
          </Typography>
        </Stack>
      ),
    },
    // ENTECH design (Jobs.dc.html): ลูกค้า/พื้นที่ · งาน (ชื่อ + รหัส + ประเภท) · วันนัดแบบอ่านง่าย · ทีมช่าง
    {
      key: "customer",
      label: "ลูกค้า / พื้นที่",
      sortValue: (j) => j.customerName || j.contactName || "",
      render: (j) => (
        <Stack spacing={0}>
          <Typography component="span" sx={{ fontSize: 14, fontWeight: 600, color: "text.primary" }}>
            {j.customerName || j.contactName || "—"}
          </Typography>
          <Typography component="span" sx={{ fontSize: 12, color: "text.secondary" }}>
            {[j.storeName && j.storeName !== j.customerName ? j.storeName : "", j.siteSubdistrict, j.equipmentCount ? `${j.equipmentCount} เครื่อง` : ""].filter(Boolean).join(" · ") || "—"}
          </Typography>
        </Stack>
      ),
    },
    {
      key: "jobId",
      label: "งาน",
      sortValue: (j) => j.jobName,
      render: (j) => (
        <Stack spacing={0}>
          <Typography component="span" sx={{ fontSize: 14, fontWeight: 600, color: "text.primary" }}>
            {j.jobName}
          </Typography>
          <Typography component="span" sx={{ fontSize: 12, color: "text.secondary" }}>
            <Link href={`/jobs/${j.jobId}`} className="code" onClick={(e) => e.stopPropagation()}>
              {j.jobId}
            </Link>
            {` · ${typeText(j)}`}
          </Typography>
        </Stack>
      ),
    },
    {
      key: "date",
      label: "วันนัด",
      sortValue: (j) => `${j.jobDate ?? ""} ${j.jobTime ?? ""}`,
      render: (j) => {
        const r = apptRelative(j.jobDate, j.jobTime, today);
        const late = j.status === "OPEN" && !!j.jobDate && j.jobDate < today;
        return (
          <Stack spacing={0}>
            <Typography component="span" sx={{ fontSize: 14, fontWeight: 600, color: late ? "#b3261e" : "text.primary" }}>
              {r.main}
            </Typography>
            <Typography component="span" sx={{ fontSize: 12, color: late ? "#b3261e" : "text.secondary" }}>
              {late && r.days !== null ? `เลยนัด ${-r.days} วัน` : r.sub}
            </Typography>
          </Stack>
        );
      },
    },
    {
      key: "team",
      label: "ทีมช่าง",
      hideBelowLg: true,
      sortValue: (j) => j.technicianTeam || "",
      // WOMS-UAT-BUG-002: จัดช่างแล้วแต่ช่างไม่มีทีม → "ไม่ระบุทีม" (เดิมขึ้น "ยังไม่จัดช่าง" ทำให้ Admin เข้าใจผิด)
      render: (j) =>
        j.technicianTeam ? (
          j.technicianTeam
        ) : (j.technicianIds ?? []).length ? (
          <Typography component="span" sx={{ fontSize: 13, color: "text.secondary" }}>
            ไม่ระบุทีม
          </Typography>
        ) : (
          <Typography component="span" sx={{ fontSize: 13, fontWeight: 600, color: "#8a5606" }}>
            ยังไม่จัดช่าง
          </Typography>
        ),
    },
    {
      key: "stage",
      label: "ขั้นงาน",
      hideBelowLg: true,
      sortValue: (j) => (j as any).stage || "",
      render: (j) => {
        const st = (j as any).stage as JobStage | undefined;
        const pending = (j.rescheduleRequests ?? []).some((r) => r.status === "PENDING");
        if (pending) return <Typography component="span" sx={{ fontSize: 13, fontWeight: 600, color: "#8a5606" }}>ขอเลื่อนนัด</Typography>;
        if (j.status === "OPEN" && ((j as any).machinesToAllocate ?? 0) > 0)
          return <Typography component="span" sx={{ fontSize: 13, fontWeight: 600, color: "#b3261e" }}>รอจัดเครื่อง {(j as any).machinesToAllocate} เครื่อง</Typography>;
        if (j.status === "CLOSED" && (j as any).closeReview?.status === "PENDING") return <Typography component="span" sx={{ fontSize: 13, fontWeight: 600, color: "#8a5606" }}>รอตรวจปิดงาน</Typography>;
        return <Typography component="span" sx={{ fontSize: 13 }}>{st && j.status === "OPEN" ? JOB_STAGE_LABEL[st] : "—"}</Typography>;
      },
    },
    { key: "status", label: "สถานะ", sortValue: (j) => j.status, render: (j) => <JobStatusChip status={j.status} holdReason={j.holdReason ?? ""} /> },
    // ENTECH design: ปุ่มต่อแถว — งานส่งแล้วรอตรวจ = "ตรวจปิด" (ผู้มีสิทธิ์ตรวจ jobs:edit) · อื่น ๆ = "เปิด"
    {
      key: "act",
      label: "",
      width: 96,
      render: (j) => {
        const review = needsReview(j) && canReview;
        return (
          <Button
            size="small"
            component={Link}
            href={`/jobs/${j.jobId}`}
            variant={review ? "contained" : "outlined"}
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
            data-testid="job-row-open"
          >
            {review ? "ตรวจปิด" : "เปิด"}
          </Button>
        );
      },
    },
    ...(FEATURES.chat
      ? [{ key: "chat", label: "", width: 52, render: chatButton } as WomsColumn<JobListItem>]
      : []),
  ];

  const activeCount = [team, owner, sales].filter(Boolean).length;

  return (
    <>
      <WomsPageHeader
        title="งานทั้งหมด"
        subtitle={
          loading
            ? "กำลังโหลด…"
            : `${counts ? `${counts.todo} งานที่ต้องทำ · เลยนัด ${counts.late} · ` : ""}พบ ${total} งาน · ${sort === "appointment" ? "เรียงตามวันนัด" : "เรียงตามเวลาเปิดงาน ใหม่สุดก่อน"}`
        }
        actions={
          canCreate ? (
            <Button component={Link} href="/jobs/new" variant="contained" startIcon={<AddIcon />}>
              เปิดงาน
            </Button>
          ) : undefined
        }
      />

      <JobDraftsCard />

      <Tabs
        value={tab}
        onChange={(_, v: TabKey) => {
          const t = TABS.find((x) => x.key === v)!;
          setF(t.set);
        }}
        variant="scrollable"
        allowScrollButtonsMobile
        aria-label="สถานะงาน"
        sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}
      >
        {TABS.map((t) => {
          const n = counts ? counts[t.key] : null;
          return (
            <Tab
              key={t.key}
              value={t.key}
              label={
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <span>{t.label}</span>
                  {n !== null ? (
                    <Chip
                      size="small"
                      label={n}
                      sx={{ height: 20, fontSize: 12, ...(t.key === "late" && n > 0 ? { bgcolor: "#fbeceb", color: "#b3261e" } : {}) }}
                    />
                  ) : null}
                </Stack>
              }
              sx={{ minHeight: 44, fontWeight: 600 }}
            />
          );
        })}
      </Tabs>

      <WomsFilterPanel
        search={
          <WomsSearchBar value={q} onChange={(v) => setF({ q: v })} placeholder="ชื่องาน / ผู้ติดต่อ / รุ่น / รหัสงาน" />
        }
        activeCount={activeCount}
        onClear={() => setF({ team: "", owner: "", sales: "" })}
      >
        {options?.teams.length ? (
          <TextField
            select
            label="ทีมช่าง"
            value={team}
            onChange={(e) => setF({ team: e.target.value })}
            sx={{ minWidth: 150 }}
            fullWidth={false}
          >
            <MenuItem value="">ทุกทีม</MenuItem>
            {options.teams.map((t) => (
              <MenuItem key={t} value={t}>
                {t}
              </MenuItem>
            ))}
          </TextField>
        ) : (
          <TextField
            label="ทีมช่าง"
            value={team}
            onChange={(e) => setF({ team: e.target.value })}
            sx={{ minWidth: 150 }}
            fullWidth={false}
          />
        )}
        <TextField
          select
          label="เจ้าของงาน"
          value={owner}
          onChange={(e) => setF({ owner: e.target.value })}
          sx={{ minWidth: 150 }}
          fullWidth={false}
        >
          <MenuItem value="">ทุกคน</MenuItem>
          <MenuItem value="me">งานที่ฉันเปิด</MenuItem>
        </TextField>
        {options?.salespeople?.length ? (
          <TextField
            select
            label="เซลล์"
            value={sales}
            onChange={(e) => setF({ sales: e.target.value })}
            sx={{ minWidth: 150 }}
            fullWidth={false}
          >
            <MenuItem value="">ทุกคน</MenuItem>
            {options.salespeople.map((s) => (
              <MenuItem key={s} value={s}>
                {s}
              </MenuItem>
            ))}
          </TextField>
        ) : null}
        <TextField
          select
          label="เรียง"
          value={sort}
          onChange={(e) => setF({ sort: e.target.value === "appointment" ? "appointment" : "" })}
          sx={{ minWidth: 170 }}
          fullWidth={false}
        >
          <MenuItem value="opened">เปิดงานล่าสุดก่อน</MenuItem>
          <MenuItem value="appointment">วันนัดใกล้สุดก่อน</MenuItem>
        </TextField>
      </WomsFilterPanel>

      <WomsDataTable
        caption="รายการงาน"
        rows={jobs}
        columns={columns}
        rowKey={(j) => j.jobId}
        loading={loading}
        error={error}
        onRetry={load}
        server={{ page, pageSize, total, onPage: setPage, onPageSize: (n) => { setPageSize(n); setPage(1); } }}
        onRowClick={(j) => router.push(`/jobs/${j.jobId}`)}
        rowBg={(j) => (j.status === "OPEN" && !!j.jobDate && j.jobDate < today ? "#fdf1f0" : undefined)}
        emptyTitle="ยังไม่มีงานที่ตรงเงื่อนไข"
        emptyAction={
          canCreate ? (
            <Button component={Link} href="/jobs/new" variant="outlined" startIcon={<AddIcon />}>
              เปิดงานแรก
            </Button>
          ) : undefined
        }
        renderCard={(j) => (
          <Card>
            <CardActionArea component={Link} href={`/jobs/${j.jobId}`}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                  <Typography className="code" sx={{ fontWeight: 600 }}>
                    {j.jobId}
                  </Typography>
                  <JobStatusChip status={j.status} holdReason={j.holdReason ?? ""} />
                </Stack>
                <Typography sx={{ mt: 0.5, fontWeight: 600, color: "text.primary" }}>{j.jobName}</Typography>
                <Typography variant="body2">{typeText(j)}</Typography>
                <Typography variant="body2">
                  นัด {fmtDateTime(j.jobDate, j.jobTime)} · {j.technicianTeam || "ยังไม่ระบุทีม"}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  เปิด {fmtOpened(j.createdAt)}
                  {j.createdByName ? ` โดย ${j.createdByName}` : ""}
                </Typography>
              </CardContent>
            </CardActionArea>
          </Card>
        )}
      />
    </>
  );
}
