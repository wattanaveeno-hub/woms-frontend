"use client";

// FB-14 (Customer Feedback 07/12/2569): ค้นหาทั้งระบบ — พิมพ์ครั้งเดียว เห็นผลทุกหมวดที่มีสิทธิ์ แยกเป็นกลุ่มชัดเจน
//   ผลแต่ละหมวดมาจาก API รายการเดิม (backend กรองสิทธิ์/ขอบเขตข้อมูล) · แสดง 5 รายการแรก + "ดูทั้งหมด"
//   อ่าน q จาก URL ด้วย window (ไม่ต้องมี <Suspense> ตอน prerender — แบบเดียวกับ contracts/new)
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { api, ApiError } from "@/lib/api";
import { sqApi } from "@/lib/serviceQueueApi";
import { useAuth } from "@/lib/AuthContext";
import { statusLabel as jobStatusLabel } from "@/lib/options";
import { SQ_STATUS_LABEL, type SqStatus } from "@/lib/serviceQueueRules";
import { fmtDate } from "@/lib/date";
import { WomsPageHeader, WomsSearchBar } from "@/components/woms";
import {
  normalizeQuery,
  queryHint,
  resultSummary,
  sectionsFor,
  SEARCH_MIN_CHARS,
  SEARCH_PER_SECTION,
  type SearchSectionKey,
} from "@/lib/globalSearch";

interface Hit {
  id: string;
  href: string;
  title: string;
  detail: string;
}
type SectionState = { loading: boolean; error: string; total: number; hits: Hit[] };

const join = (...xs: Array<string | undefined | null | false>) => xs.filter(Boolean).join(" · ");

async function runSection(key: SearchSectionKey, q: string): Promise<{ total: number; hits: Hit[] }> {
  const top = <T,>(xs: T[]) => xs.slice(0, SEARCH_PER_SECTION);
  switch (key) {
    case "jobs": {
      // PERF-01: ค้นที่เซิร์ฟเวอร์ทั้งระบบ แต่รับกลับเฉพาะหน้าแรก + จำนวนทั้งหมด
      const r = await api.listJobs({ q, page: 1, pageSize: SEARCH_PER_SECTION });
      const items: any[] = r.jobs ?? [];
      return {
        total: Number(r.total ?? items.length),
        hits: top(items).map((j) => ({
          id: j.jobId,
          href: `/jobs/${encodeURIComponent(j.jobId)}`,
          title: join(j.jobId, j.jobName),
          detail: join(j.customerName || j.storeName, j.jobDate ? `นัด ${fmtDate(j.jobDate)}` : "", (jobStatusLabel as any)[j.status] ?? j.status),
        })),
      };
    }
    case "queues": {
      const r = await sqApi.list({ q });
      return {
        total: r.count ?? r.items.length,
        hits: top(r.items).map((x) => ({
          id: x.id,
          href: `/service-queue/${encodeURIComponent(x.id)}`,
          title: join(x.queueNo, x.jobName),
          detail: join(x.storeName || x.customerName, x.statusLabel || SQ_STATUS_LABEL[x.status as SqStatus]),
        })),
      };
    }
    case "customers": {
      const r = await api.searchCustomers(q);
      const hits: Hit[] = [
        ...r.customers.map((c) => ({ id: `c:${c.id}`, href: `/customers/${encodeURIComponent(c.id)}`, title: c.name, detail: join("ลูกค้า", c.phone, c.matchedLabel) })),
        ...r.sites.map((s) => ({ id: `s:${s.id}`, href: `/customers/${encodeURIComponent(s.partnerId)}`, title: s.label || s.storeName, detail: join("สาขา", s.branchNo ? `สาขา ${s.branchNo}` : "", s.phone, s.addressFull) })),
      ];
      return { total: r.counts.customers + r.counts.sites, hits: top(hits) };
    }
    case "equipment": {
      const r = await api.listEquipment({ q, page: 1, pageSize: SEARCH_PER_SECTION });
      const items: any[] = r.items ?? [];
      return {
        total: Number(r.total ?? items.length),
        hits: top(items).map((e) => ({
          id: e.id,
          href: `/equipment/${encodeURIComponent(e.id)}`,
          title: join(e.serial, e.model),
          detail: join(e.customerName || "ในคลัง", e.siteLabel),
        })),
      };
    }
    case "contracts": {
      const r = await api.listContracts({ q });
      return {
        total: r.count ?? r.items.length,
        hits: top(r.items).map((c) => ({ id: c.id, href: `/contracts/${encodeURIComponent(c.id)}`, title: c.contractNo, detail: join(c.customerName, (c as any).serial) })),
      };
    }
    case "quotations": {
      const r = await api.listQuotations({ q, page: 1, pageSize: SEARCH_PER_SECTION });
      return {
        total: r.total ?? r.items.length,
        hits: top(r.items).map((x: any) => ({ id: x.id, href: `/quotations/${encodeURIComponent(x.id)}`, title: x.quotationNo, detail: join(x.customerName, x.issueDate ? fmtDate(x.issueDate) : "") })),
      };
    }
  }
}

export default function SearchPage() {
  const router = useRouter();
  const { has } = useAuth();
  const sections = useMemo(() => sectionsFor(has), [has]);
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [state, setState] = useState<Partial<Record<SearchSectionKey, SectionState>>>({});
  const seq = useRef(0);

  useEffect(() => {
    const initial = normalizeQuery(new URLSearchParams(window.location.search).get("q") ?? "");
    setInput(initial);
    setQ(initial);
  }, []);

  useEffect(() => {
    if (q.length < SEARCH_MIN_CHARS || !sections.length) {
      setState({});
      return;
    }
    const my = ++seq.current;
    setState(Object.fromEntries(sections.map((s) => [s.key, { loading: true, error: "", total: 0, hits: [] }])));
    for (const s of sections) {
      runSection(s.key, q)
        .then((r) => {
          if (my === seq.current) setState((p) => ({ ...p, [s.key]: { loading: false, error: "", ...r } }));
        })
        .catch((e) => {
          if (my === seq.current)
            setState((p) => ({ ...p, [s.key]: { loading: false, error: e instanceof ApiError ? e.message : "ค้นหมวดนี้ไม่สำเร็จ", total: 0, hits: [] } }));
        });
    }
  }, [q, sections]);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const v = normalizeQuery(input);
    setQ(v);
    router.replace(v ? `/search?q=${encodeURIComponent(v)}` : "/search");
  };

  const anyLoading = Object.values(state).some((s) => s?.loading);
  const counts = Object.fromEntries(Object.entries(state).map(([k, v]) => [k, v?.total ?? 0]));
  const hint = queryHint(input);

  return (
    <>
      <WomsPageHeader title="ค้นหา" subtitle="ค้นใบงาน คิว ลูกค้า สาขา เครื่อง สัญญา และใบเสนอราคาได้จากช่องเดียว" />
      <Box component="form" role="search" onSubmit={submit} sx={{ mb: 2, maxWidth: 720 }}>
        <Stack direction="row" spacing={1} alignItems="flex-start">
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <WomsSearchBar value={input} onChange={setInput} placeholder="เลขงาน / เลขคิว / ชื่อร้าน / เบอร์โทร / SN / เลขสัญญา" label="คำค้น" autoFocus size="large" />
          </Box>
          <Button type="submit" variant="contained" size="large" sx={{ minHeight: 52, flexShrink: 0 }} data-testid="search-submit">
            ค้นหา
          </Button>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }} data-testid="search-hint">
          {hint || "กด Enter หรือปุ่มค้นหา · ไม่ต้องพิมพ์ครบทั้งคำ"}
        </Typography>
      </Box>

      {!sections.length ? <Alert severity="info">บัญชีนี้ไม่มีสิทธิ์ดูข้อมูลที่ค้นได้</Alert> : null}

      {q.length >= SEARCH_MIN_CHARS && sections.length ? (
        <>
          <Typography role="status" aria-live="polite" sx={{ fontWeight: 600, mb: 1.5 }} data-testid="search-summary">
            {resultSummary(counts, anyLoading)} {q ? `สำหรับ “${q}”` : ""}
          </Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2 }}>
            {sections.map((s) => {
              const st = state[s.key];
              return (
                <Paper key={s.key} variant="outlined" sx={{ p: 2, minWidth: 0 }} data-testid={`search-section-${s.key}`} component="section" aria-labelledby={`sh-${s.key}`}>
                  <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                    <Typography id={`sh-${s.key}`} component="h2" sx={{ fontWeight: 700, fontSize: 16, flex: 1 }}>
                      {s.label}
                      {st && !st.loading ? ` (${st.total.toLocaleString("th-TH")})` : ""}
                    </Typography>
                    {st?.loading ? <CircularProgress size={16} aria-label={`กำลังค้น${s.label}`} /> : null}
                    {st && !st.loading && st.total > st.hits.length ? (
                      <Button component={Link} href={s.listHref(q)} size="small">
                        ดูทั้งหมด
                      </Button>
                    ) : null}
                  </Stack>
                  {st?.error ? <Alert severity="warning">{st.error}</Alert> : null}
                  {st && !st.loading && !st.error && !st.hits.length ? (
                    <Typography variant="body2" color="text.secondary">
                      ไม่พบ
                    </Typography>
                  ) : null}
                  <Stack component="ul" sx={{ listStyle: "none", m: 0, p: 0 }} spacing={0.5}>
                    {(st?.hits ?? []).map((h) => (
                      <Box component="li" key={h.id}>
                        <Box
                          component={Link}
                          href={h.href}
                          sx={{
                            display: "block",
                            p: 1,
                            minHeight: 44,
                            borderRadius: 1,
                            color: "inherit",
                            textDecoration: "none",
                            "&:hover, &:focus-visible": { bgcolor: "action.hover" },
                          }}
                        >
                          <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{h.title}</Typography>
                          {h.detail ? (
                            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                              {h.detail}
                            </Typography>
                          ) : null}
                        </Box>
                      </Box>
                    ))}
                  </Stack>
                </Paper>
              );
            })}
          </Box>
        </>
      ) : null}
    </>
  );
}
