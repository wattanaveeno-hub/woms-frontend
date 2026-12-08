"use client";

// ---------------------------------------------------------------------------
// ระบบวางบิลช่าง (BILL-FN-001..014)
// ---------------------------------------------------------------------------
import { useCallback, useEffect, useState } from "react";
import { fmtDate } from "@/lib/date";
import DateField from "@/components/DateField";
import Link from "next/link";
import { api, ApiError, downloadFile } from "@/lib/api";
import Alert from "@mui/material/Alert";
import { useAuth } from "@/lib/AuthContext";
import type { BillStatus, BillSummaryRow, TechBill } from "@/lib/types";
import { BILL_STATUS_LABEL } from "@/lib/types";
import { useUrlFilters } from "@/lib/urlFilters";
import { isReceiptConfirmed } from "@/lib/billingRules";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import AddIcon from "@mui/icons-material/Add";
import {
  BillingStatusChip,
  WomsDataTable,
  WomsFilterPanel,
  WomsSearchBar,
  WomsFormSection,
  WomsPageHeader,
  WomsPipeline,
  WomsSelectFilter,
  type WomsColumn,
} from "@/components/woms";

const baht = (n: number) => n.toLocaleString("th-TH");

// ENTECH DS แถบขั้นของบิล — รวมสถานะย่อยเป็นขั้นที่คนตรวจ/จ่ายใช้ตัดสินใจ
type StageKey = "ALL" | "DRAFT" | "REVIEW" | "RETURNED" | "TO_PAY" | "PAID";
const STAGES: Array<{ value: StageKey; label: string }> = [
  { value: "ALL", label: "ทั้งหมด" },
  { value: "DRAFT", label: "ร่าง" },
  { value: "REVIEW", label: "รอตรวจ" },
  { value: "RETURNED", label: "ตีกลับให้แก้" },
  { value: "TO_PAY", label: "อนุมัติ รอจ่าย" },
  { value: "PAID", label: "จ่ายแล้ว" },
];
function STAGE_OF(st: BillStatus): StageKey | "CANCELLED" {
  if (st === "DRAFT") return "DRAFT";
  if (st === "SUBMITTED" || st === "UNDER_REVIEW" || st === "ON_HOLD") return "REVIEW";
  if (st === "RETURNED") return "RETURNED";
  if (st === "APPROVED" || st === "PRINTED" || st === "PAYMENT_APPROVAL" || st === "PAYMENT_PENDING") return "TO_PAY";
  if (st === "PAID") return "PAID";
  return "CANCELLED";
}

const STATUSES: Array<BillStatus | ""> = [
  "",
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "ON_HOLD",
  "RETURNED",
  "APPROVED",
  "PRINTED",
  "PAYMENT_APPROVAL",
  "PAYMENT_PENDING",
  "PAID",
  "CANCELLED",
];
/** บิลรูปแบบใหม่มีจำนวนเครื่อง (Round 8) — บิลเดิมไม่มี */
const machineCount = (b: TechBill) => (b.totals as TechBill["totals"] & { machineCount?: number }).machineCount ?? 0;
/** DEF-02 — แสดง "ยืนยันรับเงินแล้ว" เฉพาะบิลที่ยังจ่ายครบ (ถ้ายอดถูกแก้จนกลับเป็นรอจ่าย การยืนยันเดิมไม่ใช้) */
const receivedAt = (b: TechBill) =>
  isReceiptConfirmed(b as TechBill & { receivedConfirmedAt?: string }) ? (b as TechBill & { receivedConfirmedAt?: string }).receivedConfirmedAt ?? "" : "";

export default function BillsPage() {
  const { has } = useAuth();
  // เห็นสรุปบิลทุกช่าง: ผู้ตรวจ ผู้อนุมัติ หรือผู้ดูภาพรวม (CEO — ดูได้แต่ไม่อนุมัติ ตาม BR-02)
  const canReview = has("bill:review") || has("bill:approve") || has("bill:view_all");

  const [items, setItems] = useState<TechBill[] | null>(null);
  const [summary, setSummary] = useState<BillSummaryRow[]>([]);
  // QA BUG-009 — ตัวกรองสะท้อนลง URL
  const [f, setF] = useUrlFilters({ status: "", from: "", to: "", stage: "", q: "" });
  const stage = (f.stage || "ALL") as StageKey;
  const status = f.status as BillStatus | "";
  const from = f.from;
  const to = f.to;
  const setStatus = (v: BillStatus | "") => setF({ status: v });
  const setFrom = (v: string) => setF({ from: v });
  const setTo = (v: string) => setF({ to: v });
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setItems(null);
    try {
      // โหลดทุกสถานะในช่วงวันที่ แล้วกรองสถานะ/ขั้นในหน้า — ตัวเลขบนแถบขั้นจึงตรงกับรายการเสมอ
      const r = await api.listBills({
        from: from || undefined,
        to: to || undefined,
      });
      setItems(r.items);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "โหลดรายการวางบิลไม่สำเร็จ");
      setItems([]);
    }
    if (canReview) {
      try {
        const s = await api.billSummary({ from: from || undefined, to: to || undefined });
        setSummary(s.items);
      } catch {
        setSummary([]);
      }
    }
  }, [from, to, canReview]);

  const all = items ?? [];
  // FB-14: ค้นเลขบิล / ชื่อช่าง / เลขใบงาน / SN / ลูกค้า (กรองจากรายการที่โหลดในช่วงวันที่นี้)
  const needle = f.q.trim().toLowerCase();
  const matchQ = (b: TechBill) =>
    !needle ||
    [b.billNo, b.technicianName, ...(b.items ?? []).flatMap((i: any) => [i.jobId, i.customerName]), ...((b as any).machineItems ?? []).flatMap((m: any) => [m.jobId, m.serial, m.customerName])]
      .some((x) => String(x ?? "").toLowerCase().includes(needle));
  const rows = all.filter((b) => (!status || b.status === status) && (stage === "ALL" || STAGE_OF(b.status) === stage) && matchQ(b));
  const stageSteps = STAGES.map((st) => {
    const inStage = st.value === "ALL" ? all.filter((b) => b.status !== "CANCELLED") : all.filter((b) => STAGE_OF(b.status) === st.value);
    return {
      value: st.value,
      label: st.label,
      count: items === null ? "–" : inStage.length,
      detail: items === null ? "" : `฿${baht(inStage.reduce((n, b) => n + (b.totals.grandTotal || 0), 0))}`,
    };
  });

  useEffect(() => {
    load();
  }, [load]);

  const billCols: WomsColumn<TechBill>[] = [
    { key: "no", label: "เลขที่", sortValue: (b) => b.billNo, render: (b) => <Link href={`/bills/${b.id}`} className="code">{b.billNo}</Link> },
    { key: "tech", label: "ช่าง", sortValue: (b) => b.technicianName, render: (b) => b.technicianName },
    { key: "period", label: "รอบ", sortValue: (b) => b.periodFrom, render: (b) => <span className="mono">{fmtDate(b.periodFrom)} → {fmtDate(b.periodTo)}</span> },
    {
      key: "status",
      label: "สถานะ",
      sortValue: (b) => b.status,
      render: (b) => (
        <>
          <BillingStatusChip status={b.status} label={b.statusLabel} />
          {receivedAt(b) ? <Typography variant="body2">ช่างยืนยันรับเงินแล้ว</Typography> : null}
        </>
      ),
    },
    {
      key: "jobs",
      label: "เครื่อง / ใบงาน",
      align: "right",
      sortValue: (b) => b.totals.jobCount,
      render: (b) => (machineCount(b) ? `${machineCount(b)} / ${b.totals.jobCount}` : `– / ${b.totals.jobCount}`),
    },
    { key: "labor", label: "ค่าบริการ", align: "right", hideBelowLg: true, sortValue: (b) => b.totals.laborTotal, render: (b) => <span className="mono">{baht(b.totals.laborTotal)}</span> },
    {
      key: "travel",
      label: "ค่าเดินทาง",
      align: "right",
      hideBelowLg: true,
      sortValue: (b) => b.totals.travelTotal,
      render: (b) => (
        <>
          <span className="mono">{baht(b.totals.travelTotal)}</span>
          {b.totals.dayCount ? <Typography component="span" variant="body2"> ({b.totals.dayCount} วัน)</Typography> : null}
        </>
      ),
    },
    { key: "total", label: "รวม", align: "right", sortValue: (b) => b.totals.grandTotal, render: (b) => <strong className="mono">{baht(b.totals.grandTotal)}</strong> },
  ];
  const sumCols: WomsColumn<BillSummaryRow>[] = [
    { key: "tech", label: "ช่าง", sortValue: (r) => r.technicianName, render: (r) => r.technicianName },
    { key: "bills", label: "จำนวนบิล", align: "right", sortValue: (r) => r.billCount, render: (r) => r.billCount },
    { key: "jobs", label: "ใบงาน", align: "right", sortValue: (r) => r.jobCount, render: (r) => r.jobCount },
    { key: "labor", label: "ค่าบริการ", align: "right", hideBelowLg: true, render: (r) => <span className="mono">{baht(r.laborTotal)}</span> },
    { key: "travel", label: "ค่าเดินทาง", align: "right", hideBelowLg: true, render: (r) => <span className="mono">{baht(r.travelTotal)}</span> },
    { key: "exp", label: "ค่าใช้จ่ายร่วม (ไม่รวมเดินทาง)", align: "right", hideBelowLg: true, render: (r) => <span className="mono">{baht(r.expenseTotal)}</span> },
    { key: "total", label: "รวม", align: "right", sortValue: (r) => r.grandTotal, render: (r) => <strong className="mono">{baht(r.grandTotal)}</strong> },
  ];

  // MOM-23 — รวบค่าใช้จ่ายของช่างแยกหมวด (รายงานอย่างเดียว · ตามช่วงวันที่/ตัวกรองด้านบน)
  type CostKey = "travel" | "hotel" | "parking" | "equipment" | "porter" | "other";
  const COST_COLS: Array<[CostKey, string]> = [
    ["travel", "ค่าเดินทาง"],
    ["hotel", "ที่พัก"],
    ["parking", "จอดรถ"],
    ["equipment", "อุปกรณ์"],
    ["porter", "คนยก"],
    ["other", "อื่น ๆ"],
  ];
  const costSum = (r: BillSummaryRow) => COST_COLS.reduce((s, [k]) => s + (r.costs?.[k] ?? 0), 0);
  const costCols: WomsColumn<BillSummaryRow>[] = [
    { key: "tech", label: "ช่าง", sortValue: (r) => r.technicianName, render: (r) => r.technicianName },
    { key: "km", label: "ระยะทาง (กม.)", align: "right", sortValue: (r) => r.costs?.distanceKm ?? 0, render: (r) => <span className="mono">{(r.costs?.distanceKm ?? 0).toLocaleString("th-TH")}</span> },
    ...COST_COLS.map(([k, label]) => ({
      key: k,
      label,
      align: "right" as const,
      sortValue: (r: BillSummaryRow) => r.costs?.[k] ?? 0,
      render: (r: BillSummaryRow) => <span className="mono">{baht(r.costs?.[k] ?? 0)}</span>,
    })),
    { key: "sum", label: "รวมค่าใช้จ่าย", align: "right", sortValue: costSum, render: (r) => <strong className="mono">{baht(costSum(r))}</strong> },
  ];

  return (
    <>
      <WomsPageHeader
        title="วางบิลช่าง"
        subtitle="ค่าบริการรายเครื่องและค่าใช้จ่ายร่วมที่ช่างเบิกจากใบงานที่ปิดแล้ว"
        actions={
          <>
            {has("bill:export") ? (
            <Button
              variant="outlined"
              onClick={() => {
                const q = new URLSearchParams();
                if (status) q.set("status", status);
                if (from) q.set("from", from);
                if (to) q.set("to", to);
                const qs = q.toString();
                downloadFile(`/api/bills/export.xlsx${qs ? `?${qs}` : ""}`, "woms-tech-bills.xlsx").catch((e) =>
                  setExportError(e instanceof Error ? e.message : "ส่งออกไม่สำเร็จ")
                );
              }}
            >
              ส่งออก Excel
            </Button>
            ) : null}
            {has("bill:create") ? (
              <Button component={Link} href="/bills/new" variant="contained" startIcon={<AddIcon />}>
                {/* MOM-24 — ผู้ตรวจบิล (Admin) เลือกช่างเจ้าของบิลแล้ววางบิลแทนได้ในฟอร์มเดียวกัน */}
                {has("bill:review") ? "ทำรายการวางบิล / วางบิลแทนช่าง" : "ทำรายการวางบิล"}
              </Button>
            ) : null}
          </>
        }
      />

      {exportError ? (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setExportError(null)}>
          {exportError}
        </Alert>
      ) : null}
      <WomsPipeline ariaLabel="ขั้นของบิล" steps={stageSteps} value={stage} onChange={(v) => setF({ stage: v === "ALL" ? "" : v })} />
      <WomsFilterPanel
        search={<WomsSearchBar value={f.q} onChange={(v) => setF({ q: v })} placeholder="เลขบิล / ชื่อช่าง / เลขใบงาน / SN" label="ค้นหาบิล" />}
        activeCount={[status, from, to].filter(Boolean).length}
        onClear={() => setF({ status: "", from: "", to: "" })}
      >
        <WomsSelectFilter
          label="สถานะ"
          value={status}
          onChange={(v) => setStatus(v as BillStatus | "")}
          options={STATUSES.filter(Boolean).map((s) => ({ value: s, label: BILL_STATUS_LABEL[s as BillStatus] }))}
          allLabel="ทุกสถานะ"
        />
        <DateField label="ตั้งแต่" value={from} onChange={(e) => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} fullWidth={false} sx={{ minWidth: 160 }} />
        <DateField label="ถึง" value={to} onChange={(e) => setTo(e.target.value)} InputLabelProps={{ shrink: true }} fullWidth={false} sx={{ minWidth: 160 }} />
      </WomsFilterPanel>

      {canReview && summary.length > 0 && (
        <WomsFormSection title="สรุปยอดตามช่าง (ไม่นับบิลที่ยกเลิก)">
          <WomsDataTable
            caption="สรุปยอดตามช่าง"
            rows={summary}
            columns={sumCols}
            rowKey={(r) => r.technicianId}
            pageSize={10}
            renderCard={(r) => (
              <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.5 }}>
                <Stack direction="row" justifyContent="space-between">
                  <Typography sx={{ fontWeight: 600, color: "text.primary" }}>{r.technicianName}</Typography>
                  <strong className="mono">{baht(r.grandTotal)}</strong>
                </Stack>
                <Typography variant="body2">
                  {r.billCount} บิล · {r.jobCount} ใบงาน · ค่าบริการ {baht(r.laborTotal)} · เดินทาง {baht(r.travelTotal)} · ค่าใช้จ่ายร่วม {baht(r.expenseTotal)}
                </Typography>
              </Box>
            )}
          />
        </WomsFormSection>
      )}

      {canReview && summary.some((r) => r.costs) ? (
        <WomsFormSection title="รวบค่าใช้จ่ายช่าง แยกตามหมวด (ไม่รวมค่าบริการ · ไม่นับบิลที่ยกเลิก)">
          <WomsDataTable
            caption="รวบค่าใช้จ่ายช่าง"
            rows={summary}
            columns={costCols}
            rowKey={(r) => `cost-${r.technicianId}`}
            pageSize={10}
            renderCard={(r) => (
              <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.5 }} data-testid="bill-cost-card">
                <Stack direction="row" justifyContent="space-between">
                  <Typography sx={{ fontWeight: 600, color: "text.primary" }}>{r.technicianName}</Typography>
                  <strong className="mono">{baht(costSum(r))}</strong>
                </Stack>
                <Typography variant="body2">
                  {(r.costs?.distanceKm ?? 0).toLocaleString("th-TH")} กม. · {COST_COLS.map(([k, label]) => `${label} ${baht(r.costs?.[k] ?? 0)}`).join(" · ")}
                </Typography>
              </Box>
            )}
          />
        </WomsFormSection>
      ) : null}

      <WomsDataTable
        caption="รายการวางบิล"
        rows={rows}
        loading={items === null}
        error={error}
        onRetry={load}
        columns={billCols}
        rowKey={(b) => b.id}
        pageSize={25}
        emptyTitle="ยังไม่มีรายการวางบิล"
        renderCard={(b) => (
          <Card>
            <CardActionArea component={Link} href={`/bills/${b.id}`}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" spacing={1}>
                  <span className="code">{b.billNo}</span>
                  <BillingStatusChip status={b.status} label={b.statusLabel} />
                </Stack>
                <Typography sx={{ fontWeight: 600, color: "text.primary" }}>{b.technicianName}</Typography>
                <Typography variant="body2" className="mono">
                  {fmtDate(b.periodFrom)} → {fmtDate(b.periodTo)}
                </Typography>
                <Typography variant="body2">
                  {machineCount(b) ? `${machineCount(b)} เครื่อง · ` : ""}
                  {b.totals.jobCount} ใบงาน · รวม <strong>{baht(b.totals.grandTotal)}</strong> บาท
                </Typography>
              </CardContent>
            </CardActionArea>
          </Card>
        )}
      />
    </>
  );
}
