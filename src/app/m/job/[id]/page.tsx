"use client";

import JobIssuesPanel from "@/components/JobIssuesPanel";
import { useCallback, useEffect, useState } from "react";
import DateField from "@/components/DateField";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import type { Job, JobEquipmentLine } from "@/lib/types";
import { jobTypeLabel, subTypeLabel } from "@/lib/options";
import JobCloseForm, { JobCloseValues } from "@/components/JobCloseForm";
import { useToast } from "@/components/Toast";
import { RESCHEDULE_REASON_LABEL } from "@/lib/types";
import type { RescheduleReason } from "@/lib/types";
import { bangkokDateTime, fmtDate } from "@/lib/date";
import { techJobFooter } from "@/lib/uiRules";
import { machineIdentLabels } from "@/lib/serviceQueueRules";
import { JobBillShortcut } from "@/components/JobLinksPanel";
import JobRevisionPanel from "@/components/JobRevisionPanel";
import { isRestrictedJob } from "@/lib/jobRevisionRules";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Collapse from "@mui/material/Collapse";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CallIcon from "@mui/icons-material/Call";
import DirectionsIcon from "@mui/icons-material/Directions";
import ForumOutlinedIcon from "@mui/icons-material/ForumOutlined";
import { useAuth } from "@/lib/AuthContext";
import { JobStatusChip, NeedsSerialChip, WomsErrorState, WomsLoadingState } from "@/components/woms";
import { holdKindOf, holdReasonText } from "@/lib/holdKind";

// ปิดงานจากมือถือ พร้อมลายเซ็นลูกค้าและรูปหน้างาน
export default function MobileJobPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const [job, setJob] = useState<Job | null>(null);
  // เครื่องในใบงาน — อ่านจาก API เสมอ ไม่เดาจากข้อความ filterUnit
  const [equipment, setEquipment] = useState<JobEquipmentLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // ---- แจ้ง Admin / รับทราบงาน (เพิ่มรอบ Requirement.xlsx) ----
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState<RescheduleReason>("LATE");
  const [reportNote, setReportNote] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  // E2E 08/12/69: รูปในคลังรูปปิดงาน (อัปโหลดจากหน้าใบงานเต็ม) นับเป็นหลักฐานบนมือถือด้วย — ให้ตรงกับ backend และหน้า /jobs/[id]
  const [storeCounts, setStoreCounts] = useState<Record<string, { SN: number; WORK: number }>>({});
  const [briefOpen, setBriefOpen] = useState(false);
  const { user, has } = useAuth();
  // FB-13: เปิดกลุ่มงานช่างของตน พร้อมอ้างอิง JN นี้ไว้ในช่องพิมพ์ (ไม่ส่งข้อความแทนช่าง)
  const notifyAdminHref =
    user && has("chat:own_tech_group") ? `/group-chat?g=${encodeURIComponent(`TECH-${user.id}`)}&job=${encodeURIComponent(id)}` : "";

  const load = useCallback(async () => {
    setError(null);
    try {
      const j = await api.getJob(id);
      // Q-R3-03: ใบงานที่ยกเลิก — ช่างได้ประวัติย่อ ไม่เรียกรายการเครื่อง (backend ตอบ 403 อยู่แล้ว)
      const eq = isRestrictedJob(j)
        ? { items: [] as JobEquipmentLine[], count: 0 }
        : await api.jobEquipment(id).catch(() => ({ items: [] as JobEquipmentLine[], count: 0 }));
      setJob(j);
      setEquipment(eq.items);
      if (!isRestrictedJob(j) && j.status === "OPEN")
        api
          .jobPhotoSummary(j.jobId)
          .then((r) => setStoreCounts(r.lines ?? {}))
          .catch(() => undefined);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const close = async (v: JobCloseValues) => {
    if (!job) return;
    setBusy(true);
    try {
      await api.closeJob(job.jobId, job.updatedAt, v);
      toast.success(`ปิดงาน ${job.jobId} แล้ว`);
      router.push("/m");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "ปิดงานไม่สำเร็จ");
      load();
    } finally {
      setBusy(false);
    }
  };

  if (error && !job) return <WomsErrorState message={error} onRetry={load} />;
  if (!job) return <WomsLoadingState rows={4} />;

  const setStage = async (stage: "ACKNOWLEDGED" | "IN_PROGRESS") => {
    if (!job) return;
    setBusy(true);
    try {
      setJob(await api.setJobStage(job.jobId, stage));
      toast.success(stage === "ACKNOWLEDGED" ? "รับทราบงานแล้ว" : "เริ่มดำเนินการแล้ว");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "อัปเดตไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const sendReport = async () => {
    if (!job) return;
    if (reason === "POSTPONE" && !newDate) {
      toast.error("ขอเลื่อนวันต้องระบุวันนัดใหม่");
      return;
    }
    setBusy(true);
    try {
      const r = await api.requestReschedule(job.jobId, {
        reason,
        note: reportNote,
        requestedDate: newDate,
        requestedTime: newTime,
      });
      setJob(r.job);
      setReportOpen(false);
      setReportNote("");
      toast.success("ส่งเรื่องให้แอดมินแล้ว");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "ส่งเรื่องไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const pendingReq = (job.rescheduleRequests ?? []).filter((r) => r.status === "PENDING");

  const touch = { minHeight: 48 };
  const footer = techJobFooter(job.status);
  // D-19: ไม่มี SN จริง = ใช้เลขชั่วคราว (รหัสภายใน) เป็นตัวระบุ
  const identLabels = machineIdentLabels(equipment.map((e) => (e.hasRealSerial === false ? { internalCode: e.serial } : { serial: e.serial })));
  const kv = (k: string, v: React.ReactNode) => (
    <>
      <Typography variant="body2" component="dt" sx={{ fontWeight: 600 }}>
        {k}
      </Typography>
      <Box component="dd" sx={{ m: 0, minWidth: 0, color: "text.primary" }}>
        {v}
      </Box>
    </>
  );

  return (
    <Box sx={{ maxWidth: 640, mx: "auto", py: 2 }}>
      {/* Redesign: หัวแบบแอป (ปุ่มกลับซ้าย) + แถบขั้นงาน ให้ช่างรู้ว่าอยู่ขั้นไหนและต้องทำอะไรต่อ */}
      <Stack direction="row" alignItems="center" spacing={0.5} sx={{ mb: 1.5 }}>
        <Button component={Link} href="/m" aria-label="กลับไปงานของฉัน" sx={{ minWidth: 44, width: 44, height: 44, p: 0, flexShrink: 0 }}>
          <ArrowBackIcon />
        </Button>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h1" sx={{ fontSize: 19, lineHeight: 1.25 }}>
            {job.jobName}
          </Typography>
          <Typography variant="body2">
            <span className="code">{job.jobId}</span> · {jobTypeLabel[job.jobType]} · {fmtDate(job.jobDate)} {job.jobTime}
          </Typography>
        </Box>
      </Stack>
      {isRestrictedJob(job) ? null : <JobStepsBar job={job} />}

      {isRestrictedJob(job) ? (
        <>
          <Alert severity="info" sx={{ mb: 2 }} data-testid="job-restricted">
            {job.restrictedReason || "ใบงานนี้ถูกยกเลิกแล้ว — ดูได้เฉพาะประวัติย่อ"}
          </Alert>
          <Card sx={{ mb: 2 }}>
            <CardContent>
              <Box component="dl" sx={{ display: "grid", gridTemplateColumns: "96px 1fr", columnGap: 1.5, rowGap: 1, m: 0 }}>
                {kv("สถานะ", <JobStatusChip status={job.status} holdReason={job.holdReason ?? ""} />)}
                {kv("ยกเลิกเมื่อ", job.cancelledAt ? bangkokDateTime(job.cancelledAt) : "—")}
                {kv("ยกเลิกโดย", job.cancelledBy || "—")}
                {kv("เหตุผล", job.cancelReason || "—")}
              </Box>
            </CardContent>
          </Card>
        </>
      ) : null}

      {/* MOM-03 (MoM 23/11/69): "ต้องการให้ช่างทำอะไร" อยู่บนสุด — ประเภทงานตัวใหญ่ + จำนวนเครื่อง + อาการ/รายละเอียด */}
      {isRestrictedJob(job) ? null : (
        <Card sx={{ mb: 2, borderLeft: "4px solid", borderLeftColor: "primary.main" }} data-testid="tech-work-brief">
          <CardContent>
            <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary", letterSpacing: ".04em" }}>
              ต้องการให้ช่างทำอะไร
            </Typography>
            <Typography sx={{ fontSize: 20, fontWeight: 700, color: "text.primary", lineHeight: 1.3, mt: 0.25 }}>
              {jobTypeLabel[job.jobType] ?? job.jobType}
              {job.jobSubType ? ` · ${subTypeLabel[job.jobSubType as keyof typeof subTypeLabel] ?? job.jobSubType}` : ""}
              {equipment.length ? ` · ${equipment.length} เครื่อง` : ""}
            </Typography>
            {job.note ? (
              <>
                <Typography
                  variant="body2"
                  sx={{ mt: 1, whiteSpace: "pre-wrap", ...(briefOpen ? {} : { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }) }}
                >
                  {job.note}
                </Typography>
                {job.note.length > 120 || job.note.split("\n").length > 3 ? (
                  <Button size="small" onClick={() => setBriefOpen((x) => !x)} sx={{ px: 0, mt: 0.5 }} aria-expanded={briefOpen}>
                    {briefOpen ? "ย่อ" : "อ่านรายละเอียดทั้งหมด"}
                  </Button>
                ) : null}
              </>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                ไม่มีรายละเอียดเพิ่ม
              </Typography>
            )}
          </CardContent>
        </Card>
      )}

      {/* การ์ดลูกค้า/สถานที่ — ปุ่มโทร/นำทางขนาดนิ้วแตะ */}
      {isRestrictedJob(job) ? null : (
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
            <Typography sx={{ fontWeight: 600, color: "text.primary" }}>ข้อมูลหน้างาน</Typography>
            <JobStatusChip status={job.status} holdReason={job.holdReason ?? ""} />
          </Stack>
          <Box
            component="dl"
            sx={{ display: "grid", gridTemplateColumns: "96px 1fr", columnGap: 1.5, rowGap: 1, m: 0 }}
          >
            {/* FB-11: ข้อมูลที่ต้องใช้ทำงานก่อน — ร้าน/สาขา ที่อยู่ นัด ผู้ติดต่อ เครื่อง หมายเหตุ · ที่เหลือเปิดดูเพิ่มได้
                (รายการช่องสุดท้ายรอลูกค้ายืนยันในแบบกรอก FB-11) */}
            {kv("ร้าน/สาขา", [job.branchNo, job.storeName].filter(Boolean).join(" · ") || job.customerName || job.jobName || "—")}
            {kv("ที่อยู่", job.installAddress || "—")}
            {/* D-15: ตำบล/แขวงของสาขา — แสดงเมื่อมี (สาขาเดิมไม่มีค่า) */}
            {job.siteSubdistrict ? kv("ตำบล/แขวง", job.siteSubdistrict) : null}
            {kv("นัดหมาย", `${fmtDate(job.jobDate || "—")}${job.jobTime ? ` ${job.jobTime}` : ""}`)}
            {kv("ผู้ติดต่อ", [job.contactName, job.phone].filter(Boolean).join(" · ") || "—")}
            {kv(
              `เครื่อง${equipment.length > 1 ? ` (${equipment.length})` : ""}`,
              equipment.length > 0 ? (
                equipment.map((e, i) => (
                  <Box key={e.id} sx={{ mb: 0.5 }}>
                    <span className="code woms-token">{e.serial || "—"}</span>
                    {!e.hasRealSerial ? (
                      <Box component="span" sx={{ ml: 0.75 }}>
                        <NeedsSerialChip />
                      </Box>
                    ) : null}
                    {e.model ? <Typography component="span" variant="body2"> · <span className="woms-token">{e.model}</span></Typography> : null}
                    {/* D-19: ลำดับ + ท้าย SN แยกเครื่องรุ่นเดียวกัน */}
                    <Typography component="span" variant="caption" className="code" sx={{ ml: 0.75, whiteSpace: "nowrap" }} data-testid="machine-ident">
                      {identLabels[i]}
                    </Typography>
                    {e.machineType ? <Typography component="span" variant="body2"> · <span className="woms-token">{e.machineType}</span></Typography> : null}
                  </Box>
                ))
              ) : job.filterUnit ? (
                <>
                  <span className="code">{job.filterUnit}</span>
                  <Typography variant="body2">ข้อมูลเดิม ยังไม่ผูกกับคลัง</Typography>
                </>
              ) : (
                "—"
              )
            )}
            {job.status === "HOLD" && job.holdReason ? kv(holdKindOf(job) === "RESCHEDULE" ? "เหตุผลเลื่อนวันเข้า" : "เหตุผลพักงาน", holdReasonText(job)) : null}
          </Box>
          <Button size="small" onClick={() => setMoreOpen((v) => !v)} aria-expanded={moreOpen} sx={{ mt: 1, px: 0 }} data-testid="tech-more">
            {moreOpen ? "ซ่อนรายละเอียดเพิ่ม" : "ดูรายละเอียดเพิ่ม"}
          </Button>
          <Collapse in={moreOpen} unmountOnExit>
            <Box component="dl" sx={{ display: "grid", gridTemplateColumns: "96px 1fr", columnGap: 1.5, rowGap: 1, m: 0, mt: 1 }}>
              {kv("ชื่องาน", job.jobName || "—")}
              {job.customerName || job.customerCode ? kv("ลูกค้า", [job.customerCode, job.customerName].filter(Boolean).join(" · ")) : null}
              {kv("ประเภทงาน", jobTypeLabel[job.jobType] ?? job.jobType)}
              {kv("ทีมช่าง", job.technicianTeam || "—")}
              {job.salesPerson ? kv("เซลล์", job.salesPerson) : null}
              {equipment.some((e) => e.filterUnit || e.note)
                ? kv(
                    "ข้อมูลเครื่อง",
                    equipment
                      .filter((e) => e.filterUnit || e.note)
                      .map((e) => (
                        <Typography key={e.id} variant="body2">
                          {e.serial}: {[e.filterUnit ? `เครื่องกรอง ${e.filterUnit}` : "", e.note].filter(Boolean).join(" · ")}
                        </Typography>
                      ))
                  )
                : null}
            </Box>
          </Collapse>
          {job.phone || job.mapLink ? (
            <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
              {job.phone ? (
                <Button variant="outlined" fullWidth startIcon={<CallIcon />} href={`tel:${job.phone}`} sx={touch}>
                  โทร
                </Button>
              ) : null}
              {job.mapLink ? (
                <Button
                  variant="outlined"
                  fullWidth
                  startIcon={<DirectionsIcon />}
                  href={job.mapLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={touch}
                >
                  นำทาง
                </Button>
              ) : null}
            </Stack>
          ) : null}
        </CardContent>
      </Card>
      )}

      {job.status === "OPEN" && (
        <Card sx={{ mb: 2 }}>
          <CardContent>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {!job.acknowledgedAt && (
                // MOM-03: ปุ่มของขั้นถัดไปเป็นปุ่มหลัก (เด่นกว่าปุ่มแจ้งเลื่อน/แจ้ง Admin)
                <Button variant="contained" disabled={busy} onClick={() => setStage("ACKNOWLEDGED")} sx={touch}>
                  รับทราบงาน
                </Button>
              )}
              {!job.startedAt && (
                <Button variant={job.acknowledgedAt ? "contained" : "outlined"} disabled={busy} onClick={() => setStage("IN_PROGRESS")} sx={touch}>
                  เริ่มดำเนินการ
                </Button>
              )}
              <Button
                variant={reportOpen ? "contained" : "outlined"}
                color="secondary"
                disabled={busy}
                onClick={() => setReportOpen((v) => !v)}
                aria-expanded={reportOpen}
                sx={touch}
              >
                แจ้งเลื่อน/เข้าไม่ทัน
              </Button>
              {notifyAdminHref ? (
                <Button component={Link} href={notifyAdminHref} variant="outlined" startIcon={<ForumOutlinedIcon />} sx={touch} data-testid="notify-admin">
                  แจ้ง Admin
                </Button>
              ) : null}
            </Stack>

            {job.acknowledgedAt ? (
              <Typography variant="body2" sx={{ mt: 1 }}>
                รับทราบแล้วเมื่อ {bangkokDateTime(job.acknowledgedAt)}
              </Typography>
            ) : null}

            {pendingReq.length > 0 && (
              <Alert severity="warning" sx={{ mt: 1.5 }}>
                ส่งเรื่องให้แอดมินแล้ว — {RESCHEDULE_REASON_LABEL[pendingReq[0].reason]} · รอผลพิจารณา
              </Alert>
            )}

            <Collapse in={reportOpen} unmountOnExit>
              <Stack spacing={2} sx={{ mt: 2 }}>
                <TextField
                  select
                  label="เรื่องที่แจ้ง"
                  value={reason}
                  onChange={(e) => setReason(e.target.value as RescheduleReason)}
                >
                  <MenuItem value="LATE">{RESCHEDULE_REASON_LABEL.LATE}</MenuItem>
                  <MenuItem value="IN_PROGRESS">{RESCHEDULE_REASON_LABEL.IN_PROGRESS}</MenuItem>
                  <MenuItem value="POSTPONE">{RESCHEDULE_REASON_LABEL.POSTPONE}</MenuItem>
                </TextField>
                {reason === "POSTPONE" && (
                  <Stack direction="row" spacing={1}>
                    <DateField
                      label="วันนัดใหม่"
                      
                      required
                      value={newDate}
                      onChange={(e) => setNewDate(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                    />
                    <TextField
                      label="เวลานัดใหม่"
                      type="time"
                      value={newTime}
                      onChange={(e) => setNewTime(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                    />
                  </Stack>
                )}
                <TextField label="รายละเอียด" value={reportNote} onChange={(e) => setReportNote(e.target.value)} />
                <Button variant="contained" disabled={busy} onClick={sendReport} size="large">
                  ส่งเรื่อง
                </Button>
              </Stack>
            </Collapse>
          </CardContent>
        </Card>
      )}

      {/* FB-24 (07/12/69): ช่างแจ้งปัญหาภายในใบงาน → Admin ได้รับแจ้งเตือนทันที */}
      <JobIssuesPanel jobId={job.jobId} jobStatus={job.status} />

      {footer === "close-form" ? (
        <Card>
          <CardContent>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
              <Typography variant="h2" sx={{ fontSize: 17 }}>
                ปิดงาน
              </Typography>
              {notifyAdminHref ? (
                <Button component={Link} href={notifyAdminHref} size="small" startIcon={<ForumOutlinedIcon />} data-testid="notify-admin-close">
                  แจ้ง Admin
                </Button>
              ) : null}
            </Stack>
            {/* JOB-03 / TECH-02: รูป SN + รูปงานแยกรายเครื่อง · ถ่ายหรือเลือกรูปจากเครื่องได้ */}
            <JobCloseForm
              key={equipment.map((e) => e.id).join(",")}
              busy={busy}
              onSubmit={close}
              onError={(m) => toast.error(m)}
              jobId={job.jobId}
              lines={equipment}
              jobType={job.jobType}
              storeCounts={storeCounts}
            />
          </CardContent>
        </Card>
      ) : footer === "closed" ? (
        <>
          <Alert severity="success">งานนี้ปิดแล้วเมื่อ {bangkokDateTime(job.closedAt)}</Alert>
          <JobBillShortcut jobId={job.jobId} />
          {/* Q-R3-13: ฉบับแก้ไขหลังปิดงาน — ลูกค้า/ช่างลงนามใหม่จากมือถือได้ */}
          <Box sx={{ mt: 2 }}>
            <JobRevisionPanel job={job} lines={equipment} technicianNames={[]} onChanged={load} />
          </Box>
        </>
      ) : footer === "hold" ? (
        <Alert severity="info">งานนี้พักไว้ — ปิดงานได้หลังแอดมินกลับมาดำเนินการต่อ</Alert>
      ) : (
        <Alert severity="warning">งานนี้ถูกยกเลิกแล้ว</Alert>
      )}
    </Box>
  );
}

/** ขั้นงานของช่าง: รับทราบ → เริ่มงาน → ส่งงาน → ปิดงาน (คำนวณจากเวลาที่บันทึกในใบงาน) */
function JobStepsBar({ job }: { job: { acknowledgedAt?: string; startedAt?: string; stage?: string; status: string } }) {
  const done = [
    !!job.acknowledgedAt || ["IN_PROGRESS", "SUBMITTED", "CONFIRMED"].includes(job.stage ?? ""),
    !!job.startedAt || ["SUBMITTED", "CONFIRMED"].includes(job.stage ?? ""),
    ["SUBMITTED", "CONFIRMED"].includes(job.stage ?? "") || job.status === "CLOSED",
    job.status === "CLOSED",
  ];
  const labels = ["รับทราบ", "เริ่มงาน", "ส่งงาน", "ปิดงาน"];
  const cur = done.findIndex((d) => !d);
  return (
    <Box component="ol" aria-label="ขั้นของงาน" sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 0.75, listStyle: "none", p: 0, m: 0, mb: 2 }}>
      {labels.map((l, i) => {
        const isDone = done[i];
        const isCur = i === cur;
        return (
          <Box
            component="li"
            key={l}
            aria-current={isCur ? "step" : undefined}
            sx={{ display: "flex", flexDirection: "column", gap: 0.5, fontSize: 13, fontWeight: isCur ? 700 : 500, color: isDone ? "#14432a" : isCur ? "text.primary" : "text.secondary" }}
          >
            <Box sx={{ height: 6, borderRadius: 99, bgcolor: isDone ? "primary.main" : isCur ? "#9fc9ad" : "#e2e7ec" }} />
            <span>
              {isDone ? "✓ " : `${i + 1} `}
              {l}
            </span>
          </Box>
        );
      })}
    </Box>
  );
}
