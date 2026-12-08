"use client";
// FB-24 (Customer Feedback 07/12/2569): รายการปัญหาที่แจ้งในใบงานและยังไม่แก้ (Admin) — กดเข้าใบงานเพื่อดูและปิดเรื่อง
import { useEffect, useState } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { api, ApiError, JOB_ISSUE_CATEGORY_LABELS, type JobIssue } from "@/lib/api";
import { bangkokDateTime } from "@/lib/date";
import { WomsPageHeader } from "@/components/woms";

export default function JobIssuesPage() {
  const [data, setData] = useState<{ items: JobIssue[]; total: number } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    api
      .openJobIssues(200)
      .then(setData)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "โหลดรายการไม่สำเร็จ"));
  }, []);
  return (
    <>
      <WomsPageHeader title="ปัญหาที่แจ้งในใบงาน" subtitle={data ? `ยังไม่แก้ ${data.total} เรื่อง` : "กำลังโหลด…"} back={{ href: "/dashboard", label: "หน้าหลัก" }} />
      {err ? <Alert severity="error">{err}</Alert> : null}
      {data && !data.items.length ? <Alert severity="success">ไม่มีปัญหาค้าง</Alert> : null}
      <Stack spacing={1.5}>
        {(data?.items ?? []).map((i) => (
          <Paper key={i.id} variant="outlined" sx={{ p: 0 }} data-testid="open-issue-row">
            <Box component={Link} href={`/jobs/${encodeURIComponent(i.jobId)}#job-issues`} sx={{ display: "block", p: 2, color: "inherit", textDecoration: "none", "&:hover,&:focus-visible": { bgcolor: "action.hover" } }}>
              <Typography sx={{ fontWeight: 700 }}>
                {i.jobId} · {JOB_ISSUE_CATEGORY_LABELS[i.category]}
              </Typography>
              <Typography sx={{ overflowWrap: "anywhere" }}>{i.detail}</Typography>
              <Typography variant="body2" color="text.secondary">
                แจ้งโดย {i.reportedBy} · {bangkokDateTime(i.reportedAt)}
              </Typography>
            </Box>
          </Paper>
        ))}
      </Stack>
    </>
  );
}
