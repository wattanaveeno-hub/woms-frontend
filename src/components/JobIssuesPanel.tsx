"use client";
// FB-24 (Customer Feedback 07/12/2569): แจ้งปัญหาภายในใบงาน → Admin รับรู้ทันที (แจ้งเตือน + หน้าหลัก)
//   ผู้ที่เห็นใบงานแจ้งได้ (ช่างของใบงาน · เซลล์ · Admin) · Admin บันทึกว่า "แก้แล้ว" พร้อมวิธีแก้
//   backend ตรวจสิทธิ์/ขอบเขตใบงานทุกครั้ง — หน้านี้ซ่อนปุ่มเพื่อความสะดวกเท่านั้น
import { useCallback, useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import ReportProblemOutlinedIcon from "@mui/icons-material/ReportProblemOutlined";
import { api, ApiError, JOB_ISSUE_CATEGORY_LABELS, type JobIssue, type JobIssueCategory } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import { useDialog } from "@/components/Dialog";
import { useToast } from "@/components/Toast";
import { bangkokDateTime } from "@/lib/date";

const CATS = Object.keys(JOB_ISSUE_CATEGORY_LABELS) as JobIssueCategory[];

export default function JobIssuesPanel({ jobId, jobStatus }: { jobId: string; jobStatus: string }) {
  const { has } = useAuth();
  const toast = useToast();
  const dialog = useDialog();
  const [items, setItems] = useState<JobIssue[] | null>(null);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<JobIssueCategory>("SITE");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const canResolve = has("jobs:edit");
  const canReport = jobStatus !== "CANCELLED";

  const load = useCallback(() => {
    api
      .jobIssues(jobId)
      .then((r) => setItems(r.items))
      .catch(() => setItems([]));
  }, [jobId]);
  useEffect(load, [load]);

  const submit = async () => {
    const d = detail.trim();
    if (d.length < 5) return toast.error("อธิบายปัญหาอย่างน้อย 5 ตัวอักษร");
    setBusy(true);
    try {
      const r = await api.reportJobIssue(jobId, { category, detail: d });
      toast.success(r.notifiedAdmins ? `ส่งเรื่องแล้ว — แจ้ง Admin ${r.notifiedAdmins} คน` : "ส่งเรื่องแล้ว");
      setDetail("");
      setOpen(false);
      load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "แจ้งปัญหาไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };
  const resolve = async (it: JobIssue) => {
    const note = await dialog.prompt({ title: "บันทึกว่าแก้ปัญหาแล้ว", label: "แก้อย่างไร", type: "textarea", required: true, confirmLabel: "ปิดเรื่อง" });
    if (!note?.trim()) return;
    setBusy(true);
    try {
      await api.resolveJobIssue(jobId, it.id, note.trim());
      toast.success("ปิดเรื่องแล้ว");
      load();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "ปิดเรื่องไม่สำเร็จ");
      load();
    } finally {
      setBusy(false);
    }
  };

  const openItems = (items ?? []).filter((i) => i.status === "OPEN");
  const done = (items ?? []).filter((i) => i.status === "RESOLVED");

  return (
    <Paper variant="outlined" sx={{ p: 2, my: 2 }} id="job-issues" data-testid="job-issues-panel">
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }} flexWrap="wrap" useFlexGap>
        <ReportProblemOutlinedIcon color={openItems.length ? "warning" : "action"} aria-hidden />
        <Typography component="h2" sx={{ fontWeight: 700, fontSize: 16, flex: 1 }}>
          ปัญหาในใบงาน{openItems.length ? ` (ยังไม่แก้ ${openItems.length})` : ""}
        </Typography>
        {canReport ? (
          <Button variant={open ? "contained" : "outlined"} color="error" onClick={() => setOpen((v) => !v)} aria-expanded={open} sx={{ minHeight: 44 }} data-testid="job-issue-open">
            แจ้งปัญหา
          </Button>
        ) : null}
      </Stack>
      <Collapse in={open} unmountOnExit>
        <Stack spacing={1.5} sx={{ mb: 2 }}>
          <TextField select label="ประเภทปัญหา" value={category} onChange={(e) => setCategory(e.target.value as JobIssueCategory)} inputProps={{ "data-testid": "job-issue-category" }}>
            {CATS.map((c) => (
              <MenuItem key={c} value={c}>
                {JOB_ISSUE_CATEGORY_LABELS[c]}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="รายละเอียดปัญหา"
            required
            multiline
            minRows={2}
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            inputProps={{ maxLength: 500, "data-testid": "job-issue-detail" }}
            helperText="Admin ได้รับแจ้งเตือนทันที และเห็นที่หน้าหลักจนกว่าจะแก้"
          />
          <Button variant="contained" color="error" size="large" disabled={busy || detail.trim().length < 5} onClick={submit} data-testid="job-issue-submit">
            ส่งเรื่องให้ Admin
          </Button>
        </Stack>
      </Collapse>
      {items && !items.length ? (
        <Typography variant="body2" color="text.secondary">
          ยังไม่มีการแจ้งปัญหา
        </Typography>
      ) : null}
      <Stack spacing={1}>
        {openItems.map((it) => (
          <Alert
            key={it.id}
            severity={it.category === "SAFETY" ? "error" : "warning"}
            data-testid="job-issue-item"
            action={
              canResolve ? (
                <Button color="inherit" size="small" disabled={busy} onClick={() => void resolve(it)} data-testid="job-issue-resolve">
                  แก้แล้ว
                </Button>
              ) : undefined
            }
          >
            <strong>{JOB_ISSUE_CATEGORY_LABELS[it.category]}</strong> — {it.detail}
            <Box component="span" sx={{ display: "block", fontSize: 13 }}>
              แจ้งโดย {it.reportedBy} · {bangkokDateTime(it.reportedAt)} · รอ Admin ดำเนินการ
            </Box>
          </Alert>
        ))}
        {done.map((it) => (
          <Box key={it.id} sx={{ fontSize: 14, color: "text.secondary", borderTop: 1, borderColor: "divider", pt: 1 }}>
            <Chip size="small" color="success" label="แก้แล้ว" sx={{ mr: 1 }} />
            {JOB_ISSUE_CATEGORY_LABELS[it.category]} — {it.detail}
            <Box component="span" sx={{ display: "block" }}>
              แจ้งโดย {it.reportedBy} · แก้โดย {it.resolvedBy} {it.resolvedAt ? bangkokDateTime(it.resolvedAt) : ""}
              {it.resolutionNote ? ` · ${it.resolutionNote}` : ""}
            </Box>
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}
