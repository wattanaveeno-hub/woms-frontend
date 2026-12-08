"use client";

import { useCallback, useEffect, useState } from "react";
import DateField from "@/components/DateField";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import type { Contract, ContractStatus, SalesDocument } from "@/lib/types";
import { contractStatusLabel, contractTypeLabel, documentTypeLabel, fmtMoney } from "@/lib/options";
import { ContractLifecycleBadge, ContractTypeBadge, InstallmentBadge } from "@/components/ContractBadges";
import { useToast } from "@/components/Toast";
import { useDialog } from "@/components/Dialog";
import { bangkokDate, bangkokDateTime, bangkokToday, fmtDate } from "@/lib/date";
import { CONTRACT_EVENT_LABEL, filterContractHistory } from "@/lib/contractRules";
import ContractEquipmentLinkCard from "@/components/ContractEquipmentLinkCard";
import ContractCustomerCard from "@/components/ContractCustomerCard";
import ContractClausesCard from "@/components/ContractClausesCard";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Grid from "@mui/material/Grid2";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import ContractPayDialog from "@/components/ContractPayDialog";
import { CorrectPaymentDialog, PaymentHistoryList, PaymentSummaryLine } from "@/components/PaymentHistory";
import { paymentsApi, type PaymentRecord } from "@/lib/paymentsApi";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import ContractFilesCard from "@/components/ContractFilesCard";
import { ContractRenewDialog, ContractRenewalChain } from "@/components/ContractRenewal";
import { downloadFile } from "@/lib/api";
import { contractQuoApi } from "@/lib/contractQuoApi";
import {
  WomsDataTable,
  WomsErrorState,
  WomsFilterPanel,
  WomsSearchBar,
  WomsSelectFilter,
  WomsFormSection,
  WomsKeyValue,
  WomsLoadingState,
  WomsPageHeader,
  WomsStatCard,
  WomsStatGrid,
  WomsStatusChip,
  type WomsColumn,
} from "@/components/woms";
import NumberInput from "@/components/NumberInput";

type Installment = Contract["installments"][number];
type HistoryRow = NonNullable<Contract["history"]>[number] & { _i: number };
const cardBox = { border: 1, borderColor: "divider", borderRadius: 1, p: 1.5 } as const;


export default function ContractDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { has } = useAuth();
  const toast = useToast();

  const dialog = useDialog();
  const [c, setC] = useState<Contract | null>(null);
  const [docs, setDocs] = useState<SalesDocument[]>([]);
  const [busyNo, setBusyNo] = useState<number | null>(null);
  const [editSite, setEditSite] = useState(false);
  const [siteForm, setSiteForm] = useState({ siteAddress: "", zone: "", siteLat: 0, siteLng: 0 });
  const [acting, setActing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Round 8 — บันทึกชำระพร้อมหลักฐาน / ต่อสัญญาเป็นฉบับใหม่
  const [payNo, setPayNo] = useState<number | null>(null);
  const [historyNo, setHistoryNo] = useState<number | null>(null);
  const [correcting, setCorrecting] = useState<PaymentRecord | null>(null);
  const [correctBusy, setCorrectBusy] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  // DEF-09 — ค้นประวัติสัญญาย้อนหลัง (กรองฝั่ง client บน c.history)
  const [hq, setHq] = useState("");
  const [hType, setHType] = useState("");
  const [hFrom, setHFrom] = useState("");
  const [hTo, setHTo] = useState("");

  // response ของ PATCH/ชำระไม่มีข้อมูลเครื่อง (มีเฉพาะ GET /:id) — คงค่าเดิมไว้ไม่ให้การ์ดเชื่อมเครื่องกระพริบผิด
  const applyUpdate = useCallback((u: Contract) => {
    setC((prev) => ({
      ...u,
      equipment: u.equipment !== undefined ? u.equipment : prev && prev.serial === u.serial ? prev.equipment : undefined,
      equipmentId: u.equipmentId !== undefined ? u.equipmentId : prev && prev.serial === u.serial ? prev.equipmentId : undefined,
    }));
  }, []);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setC(await api.getContract(id));
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    }
  }, [id]);

  // เอกสารทั้งหมดที่ออกภายใต้สัญญานี้ (ใบเสร็จ/ใบกำกับ/ใบลดหนี้/ใบส่งของ)
  const loadDocs = useCallback(async () => {
    try {
      const res = await api.listDocuments({ contractId: id });
      setDocs(res.items);
    } catch {
      setDocs([]);
    }
  }, [id]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  // ออกใบเสร็จ (หรือใบกำกับภาษี) ให้งวดที่เลือก — ระบบจะมาร์คงวดว่าชำระแล้วให้อัตโนมัติ
  const issueReceipt = async (no: number, withVat: boolean) => {
    if (!c || busyNo !== null) return;
    // การออกเอกสารทางบัญชีได้เลขที่ถาวร — ยืนยันก่อน
    if (
      !(await dialog.confirm({
        title: `ออก${withVat ? "ใบกำกับภาษี" : "ใบเสร็จ"}ให้งวดที่ ${no}?`,
        message: "ระบบจะออกเลขที่เอกสารถาวรและบันทึกงวดนี้ว่าชำระแล้ว",
        confirmLabel: withVat ? "ออกใบกำกับภาษี" : "ออกใบเสร็จ",
      }))
    )
      return;
    setBusyNo(no);
    try {
      const doc = await api.issueReceipt({
        contractId: id,
        installmentNo: no,
        type: withVat ? "TAX_INVOICE" : "RECEIPT",
      });
      toast.success(`ออก${documentTypeLabel[doc.type]} ${doc.docNo} แล้ว`);
      await Promise.all([load(), loadDocs()]);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "ออกเอกสารไม่สำเร็จ");
    } finally {
      setBusyNo(null);
    }
  };

  useEffect(() => {
    load();
  }, [load]);

  // BR-08 — เดิมมีปุ่ม "ยกเลิกชำระ" ที่ล้างวันที่/หลักฐานของงวดทิ้ง (ผู้มี contracts:pay ทำได้)
  // ตอนนี้: รับชำระผ่าน ContractPayDialog · ยกเลิก/แก้ไขรายการผ่าน "ประวัติชำระ" โดย Manager เท่านั้น


  // ที่อยู่ติดตั้งตามสัญญา — ใช้เป็นจุดอ้างอิงตรวจว่าเครื่องยังอยู่ที่เดิม (geofence)
  const openSiteEditor = () => {
    if (!c) return;
    setSiteForm({
      siteAddress: c.siteAddress || c.customerAddress || "",
      zone: c.zone || "",
      siteLat: c.siteLat || 0,
      siteLng: c.siteLng || 0,
    });
    setEditSite(true);
  };

  const saveSite = async () => {
    if (!c) return;
    setActing(true);
    try {
      const updated = await api.contractEdit(id, siteForm, c.updatedAt);
      applyUpdate(updated);
      setEditSite(false);
      toast.success("บันทึกที่อยู่ติดตั้งแล้ว");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        toast.error(e.message);
        load();
      } else {
        toast.error(e instanceof ApiError ? e.message : "บันทึกไม่สำเร็จ");
      }
    } finally {
      setActing(false);
    }
  };

  const changeStatus = async (status: ContractStatus, confirmMsg: string) => {
    if (!c || acting) return;
    let note = "";
    if (status === "CANCELLED") {
      // ยกเลิกสัญญาต้องมีเหตุผล — เก็บในประวัติสัญญาและ Audit Log
      const reason = await dialog.prompt({
        title: confirmMsg,
        label: "เหตุผลที่ยกเลิก",
        required: true,
        type: "textarea",
        confirmLabel: "ยกเลิกสัญญา",
        danger: true,
      });
      if (!reason) return;
      note = reason;
    } else if (
      !(await dialog.confirm({
        title: confirmMsg,
        confirmLabel: "ยืนยัน",
      }))
    )
      return;
    setActing(true);
    try {
      const updated = await api.setContractStatus(id, status, c.updatedAt, note);
      applyUpdate(updated);
      toast.success("อัปเดตสถานะแล้ว");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        toast.error(e.message);
        load();
      } else {
        toast.error(e instanceof ApiError ? e.message : "อัปเดตไม่สำเร็จ");
      }
    } finally {
      setActing(false);
    }
  };

  // CON-03 — ต่อสัญญา = สร้างฉบับใหม่เชื่อมฉบับเดิม (กล่องกรอกเลขใหม่/วันเริ่ม/จำนวนเดือน)
  const renew = () => {
    if (!c || acting) return;
    setRenewOpen(true);
  };

  const remove = async () => {
    if (!c || acting) return;
    if (
      !(await dialog.confirm({
        title: `ลบสัญญา ${c.contractNo}?`,
        message: "เครื่องที่ผูกไว้จะถูกคืนเข้าคลัง และการลบย้อนกลับไม่ได้ — สัญญาที่รับชำระหรือออกเอกสารแล้วลบไม่ได้ ให้ใช้ยกเลิกสัญญาแทน",
        confirmLabel: "ยืนยันลบสัญญา",
        danger: true,
      }))
    )
      return;
    setActing(true);
    try {
      await api.deleteContract(id);
      toast.success(`ลบสัญญา ${c.contractNo} แล้ว`);
      router.push("/contracts");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "ลบไม่สำเร็จ");
      setActing(false);
    }
  };

  const backLink = { href: "/contracts", label: "สัญญาเช่า" };
  const back = (
    <Button component={Link} href="/contracts" startIcon={<ArrowBackIcon />}>
      รายการสัญญา
    </Button>
  );
  if (loadError) {
    return (
      <>
        <WomsPageHeader title="ไม่พบสัญญา" back={backLink} />
        <WomsErrorState message={loadError} onRetry={load} />
      </>
    );
  }

  if (!c) return <WomsLoadingState rows={6} />;

  // status actions (complete/cancel) only on an active contract;
  // recording/undoing payments stays possible until the contract is cancelled.
  /*
   * QA BUG-025 / BUG-027 — เดิมหน้าจอเสนอปุ่มเฉพาะตอนสถานะ ACTIVE
   * สัญญาที่ "สิ้นสุด" แล้วจึงเหลือทางเดียวคือ "ลบสัญญา" ทั้งที่ CONTRACT_TRANSITIONS
   * อนุญาต COMPLETED → ACTIVE อยู่แล้ว · และสัญญาร่าง (DRAFT) ก็เปิดใช้งานไม่ได้
   * ตารางนี้คัดลอกมาจาก backend (src/domain/contract.ts) ตรง ๆ
   */
  const canChangeStatus = has("contracts:status");
  const TRANSITIONS: Record<ContractStatus, ContractStatus[]> = {
    DRAFT: ["ACTIVE", "CANCELLED"],
    ACTIVE: ["COMPLETED", "EXPIRED", "CANCELLED"],
    COMPLETED: ["ACTIVE"],
    EXPIRED: ["ACTIVE", "CANCELLED"],
    CANCELLED: [],
  };
  const allowed = canChangeStatus ? TRANSITIONS[c.status] ?? [] : [];
  const can = (to: ContractStatus) => allowed.includes(to);
  const canPay = c.status !== "CANCELLED" && has("contracts:pay");

  const instActions = (it: Installment) => (
    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap justifyContent="flex-end">
      {has("documents:create") && !it.receiptNo ? (
        <>
          <Button size="small" onClick={() => issueReceipt(it.no, false)} disabled={busyNo === it.no}>
            ออกใบเสร็จ
          </Button>
          <Button size="small" onClick={() => issueReceipt(it.no, true)} disabled={busyNo === it.no}>
            ใบกำกับภาษี
          </Button>
        </>
      ) : null}
      {/* BR-06 รับชำระบางส่วนได้จนครบ · BR-08 การยกเลิก/แก้ไขรายการทำในประวัติการชำระ (Manager เท่านั้น) */}
      {canPay && (it.payment?.outstanding ?? (it.status === "PENDING" ? it.amount : 0)) > 0 ? (
        <Button size="small" variant="contained" onClick={() => setPayNo(it.no)} disabled={busyNo === it.no}>
          {it.payment?.state === "PARTIAL" ? "รับชำระเพิ่ม" : "บันทึกชำระ"}
        </Button>
      ) : null}
      {it.payments?.length ? (
        <Button size="small" onClick={() => setHistoryNo(it.no)}>
          ประวัติชำระ ({it.payments.length})
        </Button>
      ) : null}
    </Stack>
  );
  const docCell = (it: Installment) =>
    it.receiptNo ? (
      <span className="code">{it.receiptNo}</span>
    ) : (
      <Link href={`/contracts/${id}/receipt/${it.no}`} target="_blank" rel="noopener noreferrer">
        {it.status === "PAID" ? "ใบเสร็จ (ร่าง)" : "บิล"}
      </Link>
    );
  const instCols: WomsColumn<Installment>[] = [
    { key: "no", label: "งวด", sortValue: (it) => it.no, render: (it) => <span className="code">{it.no}</span> },
    { key: "due", label: "ครบกำหนด", sortValue: (it) => it.dueDate, render: (it) => <span className="mono">{fmtDate(it.dueDate)}</span> },
    { key: "amt", label: "จำนวน (บาท)", align: "right", render: (it) => <span className="mono">{fmtMoney(it.amount)}</span> },
    {
      key: "status",
      label: "สถานะ",
      sortValue: (it) => it.status,
      render: (it) =>
        it.payment?.state === "PARTIAL" ? (
          <Stack spacing={0.25}>
            <InstallmentBadge status={it.status} dueDate={it.dueDate} contractStatus={c.status} />
            <Typography variant="caption">
              ชำระบางส่วน {fmtMoney(it.payment.paid)} · คงค้าง {fmtMoney(it.payment.outstanding)}
            </Typography>
          </Stack>
        ) : (
          <InstallmentBadge status={it.status} dueDate={it.dueDate} contractStatus={c.status} />
        ),
    },
    { key: "paid", label: "วันที่ชำระ", hideBelowLg: true, render: (it) => <span className="mono">{fmtDate(it.paidDate || "—")}</span> },
    {
      key: "evidence",
      label: "อ้างอิง / หลักฐาน",
      hideBelowLg: true,
      render: (it) =>
        it.status === "PAID" ? (
          <Stack spacing={0.25}>
            <span className="mono">{it.paymentRef || "—"}</span>
            {it.evidenceFileId ? (
              <Button
                size="small"
                sx={{ alignSelf: "flex-start", p: 0, minWidth: 0 }}
                onClick={() =>
                  downloadFile(contractQuoApi.fileUrl(id, it.evidenceFileId!), it.evidenceName || "evidence").catch((e) =>
                    toast.error(e?.message ?? "ดาวน์โหลดไม่สำเร็จ")
                  )
                }
              >
                {it.evidenceName || "หลักฐาน"}
              </Button>
            ) : null}
            {it.paidBy ? <Typography variant="body2">โดย {it.paidBy}</Typography> : null}
          </Stack>
        ) : (
          "—"
        ),
    },
    { key: "doc", label: "เอกสาร", render: docCell },
    { key: "act", label: "จัดการ", align: "right", render: instActions },
  ];
  const docCols: WomsColumn<SalesDocument>[] = [
    { key: "no", label: "เลขที่", sortValue: (d) => d.docNo, render: (d) => <Link href={`/documents/${d.id}`} className="code">{d.docNo}</Link> },
    { key: "type", label: "ประเภท", render: (d) => documentTypeLabel[d.type] },
    { key: "date", label: "วันที่", sortValue: (d) => d.issueDate, render: (d) => <span className="mono">{fmtDate(d.issueDate)}</span> },
    { key: "inst", label: "งวด", render: (d) => d.installmentNo || "—" },
    { key: "total", label: "ยอด", align: "right", render: (d) => <span className="mono">{fmtMoney(d.total)}</span> },
    { key: "status", label: "สถานะ", render: (d) => <WomsStatusChip label={d.status === "VOID" ? "ยกเลิก" : "ออกแล้ว"} tone={d.status === "VOID" ? "neutral" : "success"} /> },
  ];
  const histDetail = (h: HistoryRow) => (
    <>
      {h.fromStatus && h.toStatus ? (
        <div>
          {contractStatusLabel[h.fromStatus as ContractStatus] ?? h.fromStatus} → {contractStatusLabel[h.toStatus as ContractStatus] ?? h.toStatus}
        </div>
      ) : null}
      {h.fromEndDate && h.toEndDate ? (
        <Typography variant="body2">
          วันสิ้นสุด {fmtDate(h.fromEndDate)} → {fmtDate(h.toEndDate)}
        </Typography>
      ) : null}
      {h.note ? <Typography variant="body2">{h.note}</Typography> : null}
    </>
  );
  const histCols: WomsColumn<HistoryRow>[] = [
    { key: "at", label: "เวลา", sortValue: (h) => h.at, render: (h) => <span className="mono">{bangkokDateTime(h.at)}</span> },
    { key: "type", label: "รายการ", render: (h) => CONTRACT_EVENT_LABEL[h.type] ?? h.type },
    { key: "by", label: "ผู้ทำรายการ", render: (h) => h.byName || "—" },
    { key: "detail", label: "รายละเอียด", render: histDetail },
  ];

  const statusActions = (
    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
      {/* ปุ่มหลักหนึ่งปุ่มต่อหนึ่งมุมมอง (B-09): ปุ่มเด่นคือ "ก้าวถัดไป" ของสถานะปัจจุบัน */}
      {can("ACTIVE") ? (
        <Button
          variant="contained"
          onClick={() =>
            changeStatus(
              "ACTIVE",
              c.status === "DRAFT" ? "เปิดใช้งานสัญญานี้? ยอดค้างชำระจะเริ่มเข้ารายงานทันที" : "ให้สัญญานี้กลับมาใช้งาน?"
            )
          }
          disabled={acting}
        >
          {c.status === "DRAFT" ? "เปิดใช้งานสัญญา" : "กลับมาใช้งาน"}
        </Button>
      ) : null}
      {can("COMPLETED") ? (
        <Button variant="outlined" onClick={() => changeStatus("COMPLETED", "ปิดสัญญานี้ว่าสิ้นสุด/ครบกำหนด?")} disabled={acting}>
          ปิดสัญญา (สิ้นสุด)
        </Button>
      ) : null}
      {can("EXPIRED") ? (
        <Button variant="outlined" onClick={() => changeStatus("EXPIRED", "ทำเครื่องหมายว่าสัญญานี้หมดอายุ?")} disabled={acting}>
          หมดอายุ
        </Button>
      ) : null}
      {/* CON-03 — ต่อสัญญาเป็นฉบับใหม่ (เฉพาะสัญญาเช่าที่มีผลแล้วและยังไม่เคยถูกต่อ) */}
      {/* MOM-26 — สัญญาเช่ารายวัน (Event) ไม่ต่ออายุ ทำฉบับใหม่แทน */}
      {c.type === "RENTAL" && c.rentUnit !== "DAY" && (c.status === "ACTIVE" || c.status === "EXPIRED" || c.status === "COMPLETED") && !c.renewedToId && has("contracts:edit") ? (
        <Button variant="outlined" onClick={renew} disabled={acting}>
          ต่อสัญญา
        </Button>
      ) : null}
      {can("CANCELLED") ? (
        <Button color="error" variant="outlined" onClick={() => changeStatus("CANCELLED", "ยกเลิกสัญญานี้? เครื่องจะถูกคืนเข้าคลัง")} disabled={acting}>
          ยกเลิกสัญญา
        </Button>
      ) : null}
      {has("contracts:delete") ? (
        <Button color="error" onClick={remove} disabled={acting}>
          ลบสัญญา
        </Button>
      ) : null}
    </Stack>
  );

  const overdueNos = c.installments.filter((it) => it.status !== "PAID" && it.dueDate && it.dueDate < bangkokToday()).map((it) => it);
  const overdueHint = overdueNos.length
    ? `งวด ${overdueNos[0].no}${overdueNos.length > 1 ? `–${overdueNos[overdueNos.length - 1].no}` : ""} · ${Math.round(
        (Date.parse(`${bangkokToday()}T00:00:00Z`) - Date.parse(`${overdueNos[0].dueDate}T00:00:00Z`)) / 86_400_000
      )} วัน`
    : "ไม่มีงวดค้าง";

  return (
    <>
      <WomsPageHeader
        back={backLink}
        title={
          <Stack direction="row" spacing={1} alignItems="center" component="span" flexWrap="wrap" useFlexGap>
            <Box component="span" className="code" sx={{ fontSize: 20 }}>
              {c.contractNo}
            </Box>
            {c.customerName ? <span>· {c.customerName}</span> : null}
            <ContractTypeBadge type={c.type} />
            {/* CON-02 — สถานะที่ผู้ใช้เห็น (รวมใกล้หมดอายุ) */}
            <ContractLifecycleBadge lifecycle={c.lifecycle ?? c.status} label={c.lifecycleLabel} />
            {(c.overdueCount ?? 0) > 0 ? <WomsStatusChip label={`ค้างชำระ ${c.overdueCount} งวด`} tone="error" /> : null}
          </Stack>
        }
        subtitle={
          <>
            {c.customerName || "-"}
            {c.customerPhone ? ` · ${c.customerPhone}` : ""} · เครื่อง{" "}
            {c.serial && c.equipmentId ? (
              <Link href={`/equipment/${c.equipmentId}`} className="code">
                {c.serial}
              </Link>
            ) : (
              c.serial || "—"
            )}
            {c.model ? ` · ${c.model}` : ""}
            {c.type === "RENTAL" && c.rentUnit === "DAY"
              ? ` · เช่ารายวัน (Event) ${fmtMoney(c.rentPerDay ?? 0)} บาท/วัน × ${c.periodDays ?? 0} วัน`
              : c.type === "RENTAL" && c.rentPerMonth
                ? ` · ${fmtMoney(c.rentPerMonth)} บาท/เดือน`
                : ""} · เริ่ม <span className="mono">{fmtDate(c.startDate || "—")}</span>
            {c.endDate ? (
              <>
                {" "}
                ถึง <span className="mono">{fmtDate(c.endDate)}</span>
              </>
            ) : null}
          </>
        }
        actions={
          <>
            {/* B-09 — เอกสารเป็นการกระทำรอง */}
            <Button
              component={Link}
              href={`/contracts/${id}/document`}
              target="_blank"
              rel="noopener noreferrer"
              variant="outlined"
              startIcon={<DescriptionOutlinedIcon />}
            >
              หนังสือสัญญา / พิมพ์
            </Button>
            {/* ENTECH design: ปุ่มหลัก "บันทึกรับเงิน" — พาไปตารางงวด (รับเงินรายงวดตามสิทธิ์เดิม) */}
            {has("contracts:pay") && c.installments.some((it) => it.status !== "PAID") && c.status !== "CANCELLED" && c.status !== "DRAFT" ? (
              <Button variant="contained" href="#installments" data-testid="contract-go-pay">
                บันทึกรับเงิน
              </Button>
            ) : null}
          </>
        }
      />

      {c.status === "DRAFT" ? (
        <Alert severity="warning" sx={{ mb: 2 }}>
          สัญญานี้ยังเป็น <strong>ร่างสัญญา</strong> — ยังไม่ถูกนับเป็นสัญญาที่ใช้งานอยู่ ไม่เข้าการแจ้งเตือนใกล้หมดอายุ
          และยอดค้างชำระยังไม่เข้ารายงาน กด “เปิดใช้งานสัญญา” เมื่อพร้อมให้มีผลจริง
        </Alert>
      ) : null}
      {c.status === "CANCELLED" ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          สัญญานี้ถูกยกเลิกแล้ว — เดินสถานะต่อไม่ได้ ดูได้อย่างเดียว
        </Alert>
      ) : null}

      {c.renewedToId ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          สัญญานี้ถูกต่อเป็นฉบับใหม่แล้ว:{" "}
          <Link href={`/contracts/${c.renewedToId}`} className="code">
            {c.renewedToNo || "ฉบับใหม่"}
          </Link>{" "}
          — งวดและเอกสารของฉบับนี้ยังดูย้อนหลังได้ตามเดิม
        </Alert>
      ) : null}
      {c.quotationId ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          ทำจากใบเสนอราคา{" "}
          <Link href={`/quotations/${c.quotationId}`} className="code">
            {c.quotationNo || "ใบเสนอราคา"}
          </Link>
        </Alert>
      ) : null}
      {c.renewedFromId ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          ต่อจากสัญญา{" "}
          <Link href={`/contracts/${c.renewedFromId}`} className="code">
            {c.previousContractNo || "ฉบับก่อนหน้า"}
          </Link>
        </Alert>
      ) : null}

      {/* FB-12: เซลล์ผู้รับผิดชอบ + เหตุผลที่ใช้เลขรูปแบบเดิม (ถ้ามี) */}
      {c.salesName || c.contractNoFormat === "LEGACY" ? (
        <Alert severity={c.contractNoFormat === "LEGACY" ? "warning" : "info"} sx={{ mb: 2 }} data-testid="contract-sales-info">
          {c.salesName ? `เซลล์ผู้รับผิดชอบ: ${c.salesName}${c.salesCode ? ` (${c.salesCode})` : ""}` : "ยังไม่ระบุเซลล์ผู้รับผิดชอบ"}
          {c.contractNoFormat === "LEGACY" && c.contractNoNote ? ` · ${c.contractNoNote}` : ""}
        </Alert>
      ) : null}

      {statusActions}

      {/* ENTECH design (ContractDetail.dc.html): การ์ดสรุป 4 ช่อง — ค่าจาก backend (totalAmount/paidAmount/overdueAmount/balance/ตารางงวด) */}
      <WomsStatGrid max={4}>
        <WomsStatCard
          value={fmtMoney(c.totalAmount)}
          label="ยอดตลอดสัญญา (บาท)"
          hint={`${c.installments.length} งวด${c.type === "RENTAL" && c.deposit > 0 ? ` · มัดจำ ${fmtMoney(c.deposit)} (แยกต่างหาก)` : ""}`}
        />
        <WomsStatCard value={fmtMoney(c.paidAmount)} label="ชำระแล้ว" hint={`${c.paidCount}/${c.installments.length} งวด`} tone="success" />
        <WomsStatCard
          value={fmtMoney(c.overdueAmount ?? 0)}
          label="ค้างชำระ"
          hint={overdueHint}
          tone={(c.overdueAmount ?? 0) > 0 ? "error" : "neutral"}
        />
        <WomsStatCard
          value={fmtMoney(c.balance)}
          label="คงเหลือ"
          hint={`${c.installments.length - c.paidCount} งวด${c.nextDueDate ? ` · งวดถัดไป ${fmtDate(c.nextDueDate)}` : ""}${c.endDate ? ` · หมด ${fmtDate(c.endDate)}` : ""}`}
        />
      </WomsStatGrid>

      {/* ตารางงวดกว้างเต็มหน้า — ตารางมีคอลัมน์และปุ่มต่องวดมากกว่า design (ใบเสร็จ/ใบกำกับภาษี/รับชำระ/ประวัติชำระ) จึงไม่ใส่ในคอลัมน์แคบ */}
      <Box id="installments" sx={{ scrollMarginTop: 80 }} />
      <WomsFormSection title="ตารางงวด">
        <WomsDataTable
          caption="ตารางงวด"
          rows={c.installments}
          columns={instCols}
          rowKey={(it) => String(it.no)}
          pageSize={12}
          emptyTitle="สัญญานี้ไม่มีตารางงวด"
          renderCard={(it) => (
            <Box sx={cardBox}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                <Typography sx={{ fontWeight: 600, color: "text.primary" }}>งวดที่ {it.no}</Typography>
                <InstallmentBadge status={it.status} dueDate={it.dueDate} contractStatus={c.status} />
              </Stack>
              <Typography variant="body2">
                ครบกำหนด <span className="mono">{fmtDate(it.dueDate)}</span> · <strong>{fmtMoney(it.amount)}</strong> บาท
                {it.paidDate ? ` · ชำระ ${fmtDate(it.paidDate)}` : ""}
                {it.paymentRef ? ` · อ้างอิง ${it.paymentRef}` : ""}
                {it.evidenceFileId ? " · มีหลักฐาน" : ""}
              </Typography>
              <Box sx={{ my: 0.5 }}>{docCell(it)}</Box>
              {instActions(it)}
            </Box>
          )}
        />
      </WomsFormSection>

      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3, alignItems: "flex-start" }}>
        <Box sx={{ flex: "3 1 560px", minWidth: 0 }}>

      {/* DEF-08 ลูกค้า (ลิงก์ / ผูกภายหลัง) · DEF-01 การเชื่อมเครื่อง (CON-01 p.8) */}
      <ContractCustomerCard contract={c} canEdit={has("contracts:edit")} onSaved={() => load()} />
      <WomsFormSection
        title="ที่อยู่ติดตั้งตามสัญญา"
        actions={
          has("contracts:edit") ? (
            <Button onClick={() => (editSite ? setEditSite(false) : openSiteEditor())} aria-expanded={editSite}>
              {editSite ? "ยกเลิก" : "แก้ไข"}
            </Button>
          ) : undefined
        }
      >
        <Collapse in={editSite} unmountOnExit>
          <Grid container spacing={2} sx={{ mb: 1 }}>
            <Grid size={12}>
              <TextField label="ที่อยู่หน้างาน" value={siteForm.siteAddress} onChange={(e) => setSiteForm({ ...siteForm, siteAddress: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <TextField label="โซนบริการ" value={siteForm.zone} onChange={(e) => setSiteForm({ ...siteForm, zone: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 6, md: 4 }}>
              <NumberInput label="ละติจูด (lat)" allowNegative placeholder="เช่น 13.7563" value={siteForm.siteLat} onValueChange={(_t, n) => setSiteForm({ ...siteForm, siteLat: n ?? 0 })} />
            </Grid>
            <Grid size={{ xs: 6, md: 4 }}>
              <NumberInput label="ลองจิจูด (lng)" allowNegative placeholder="เช่น 100.5018" value={siteForm.siteLng} onValueChange={(_t, n) => setSiteForm({ ...siteForm, siteLng: n ?? 0 })} />
            </Grid>
            <Grid size={12}>
              <Button variant="contained" onClick={saveSite} disabled={acting}>
                {acting ? "กำลังบันทึก…" : "บันทึกที่อยู่ติดตั้ง"}
              </Button>
            </Grid>
          </Grid>
        </Collapse>
        {!editSite ? (
          <WomsKeyValue
            items={[
              ["ที่อยู่", c.siteAddressFull || "— ยังไม่ระบุ —"],
              ["โซน", c.zone || "—"],
              [
                "พิกัด",
                c.siteLat && c.siteLng ? (
                  <a href={`https://maps.google.com/?q=${c.siteLat},${c.siteLng}`} target="_blank" rel="noopener noreferrer" className="mono">
                    {c.siteLat}, {c.siteLng}
                  </a>
                ) : (
                  "— ยังไม่ระบุ (ตรวจ geofence ไม่ได้) —"
                ),
              ],
            ]}
          />
        ) : null}
      </WomsFormSection>

      {/* UAT2-18 — ข้อกำหนดเพิ่มเติมในสัญญา (สัญญาเช่า) · ลำดับ/เลขข้อเดียวกับเอกสารพิมพ์ */}
      <ContractClausesCard contract={c} canEdit={has("contracts:edit")} onSaved={() => load()} />

      <WomsFormSection title="เอกสารของสัญญานี้">
        <WomsDataTable
          caption="เอกสารของสัญญา"
          rows={docs}
          columns={docCols}
          rowKey={(d) => d.id}
          pageSize={10}
          emptyTitle="ยังไม่มีเอกสาร"
          emptyDescription="ออกใบเสร็จได้จากตารางงวดด้านบน"
          renderCard={(d) => (
            <Box sx={cardBox}>
              <Stack direction="row" justifyContent="space-between" spacing={1}>
                <Link href={`/documents/${d.id}`} className="code">
                  {d.docNo}
                </Link>
                <WomsStatusChip label={d.status === "VOID" ? "ยกเลิก" : "ออกแล้ว"} tone={d.status === "VOID" ? "neutral" : "success"} />
              </Stack>
              <Typography variant="body2">
                {documentTypeLabel[d.type]} · {fmtDate(d.issueDate)}
                {d.installmentNo ? ` · งวด ${d.installmentNo}` : ""} · {fmtMoney(d.total)}
              </Typography>
            </Box>
          )}
        />
      </WomsFormSection>

      {/* ประวัติสัญญา — AC-COND-03 ประวัติการต่ออายุต้องแสดงบนหน้าจอ */}
      <WomsFormSection
        title="ประวัติสัญญา"
        titleAdornment={c.renewCount ? <Chip size="small" variant="outlined" label={`ต่ออายุมาแล้ว ${c.renewCount} ครั้ง`} /> : null}
      >
        <WomsFilterPanel
          search={<WomsSearchBar value={hq} onChange={setHq} placeholder="ค้นประวัติ: รายการ / ผู้ทำรายการ / รายละเอียด" />}
          activeCount={[hType, hFrom, hTo].filter(Boolean).length}
          onClear={() => {
            setHType("");
            setHFrom("");
            setHTo("");
          }}
        >
          <WomsSelectFilter
            label="ประเภทเหตุการณ์"
            value={hType}
            onChange={setHType}
            options={Object.entries(CONTRACT_EVENT_LABEL).map(([value, label]) => ({ value, label }))}
          />
          <DateField label="ตั้งแต่วันที่" value={hFrom} onChange={(e) => setHFrom(e.target.value)} InputLabelProps={{ shrink: true }} fullWidth={false} sx={{ minWidth: 160 }} />
          <DateField label="ถึงวันที่" value={hTo} onChange={(e) => setHTo(e.target.value)} InputLabelProps={{ shrink: true }} fullWidth={false} sx={{ minWidth: 160 }} />
        </WomsFilterPanel>
        <WomsDataTable
          caption="ประวัติสัญญา"
          rows={filterContractHistory(
            (c.history ?? []).map((h, i) => ({ ...h, _i: i })),
            { q: hq, type: hType, from: hFrom, to: hTo },
            { event: CONTRACT_EVENT_LABEL, status: contractStatusLabel },
            (at) => bangkokDate(at)
          )}
          columns={histCols}
          rowKey={(h) => String(h._i)}
          pageSize={10}
          emptyTitle="ยังไม่มีประวัติการเปลี่ยนแปลงของสัญญาฉบับนี้"
          renderCard={(h) => (
            <Box sx={cardBox}>
              <Typography sx={{ fontWeight: 600, color: "text.primary" }}>{CONTRACT_EVENT_LABEL[h.type] ?? h.type}</Typography>
              <Typography variant="body2">
                {bangkokDateTime(h.at)} · {h.byName || "—"}
              </Typography>
              {histDetail(h)}
            </Box>
          )}
        />
      </WomsFormSection>

      {c.note ? (
        <WomsFormSection title="หมายเหตุ">
          <Typography sx={{ color: "text.primary", whiteSpace: "pre-wrap" }}>{c.note}</Typography>
        </WomsFormSection>
      ) : null}

        </Box>
        {/* ENTECH design: คอลัมน์ขวา — เครื่องในสัญญา · ไฟล์แนบ · สายการต่อสัญญา */}
        <Box component="aside" sx={{ flex: "1 1 300px", minWidth: 0 }}>
      <ContractEquipmentLinkCard contract={c} canLink={has("contracts:edit")} onLinked={() => load()} />

      <ContractFilesCard contractId={id} contractNo={c.contractNo} contractType={c.type} reloadKey={c.updatedAt} />

      <ContractRenewalChain contract={c} />

        </Box>
      </Box>


      {historyNo !== null ? (
        <Dialog open onClose={() => setHistoryNo(null)} fullWidth maxWidth="sm">
          <DialogTitle>ประวัติการชำระ งวดที่ {historyNo}</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={1.5}>
              <PaymentSummaryLine summary={c.installments.find((x) => x.no === historyNo)?.payment} />
              <PaymentHistoryList
                payments={c.installments.find((x) => x.no === historyNo)?.payments}
                canCorrect={has("payment:correct")}
                onCorrect={setCorrecting}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setHistoryNo(null)}>ปิด</Button>
          </DialogActions>
        </Dialog>
      ) : null}
      <CorrectPaymentDialog
        payment={correcting}
        busy={correctBusy}
        onClose={() => setCorrecting(null)}
        onSubmit={async (paymentId, body) => {
          if (historyNo === null) return;
          setCorrectBusy(true);
          try {
            const r = await paymentsApi.correctInstallmentPayment(id, historyNo, paymentId, body);
            applyUpdate(r.contract);
            setCorrecting(null);
            toast.success("บันทึกการแก้ไขรายการชำระแล้ว");
          } catch (e) {
            toast.error(e instanceof ApiError ? e.message : "บันทึกไม่สำเร็จ");
          } finally {
            setCorrectBusy(false);
          }
        }}
      />
      {payNo !== null ? (
        <ContractPayDialog
          contract={c}
          no={payNo}
          onClose={() => setPayNo(null)}
          onPaid={(updated) => {
            applyUpdate(updated);
            setPayNo(null);
            toast.success(`บันทึกชำระงวดที่ ${payNo}`);
          }}
        />
      ) : null}
      {renewOpen ? (
        <ContractRenewDialog
          contract={c}
          onClose={() => setRenewOpen(false)}
          onRenewed={(fresh) => {
            setRenewOpen(false);
            toast.success(`สร้างสัญญาฉบับใหม่ ${fresh.contractNo} แล้ว`);
            router.push(`/contracts/${fresh.id}`);
          }}
        />
      ) : null}
    </>
  );
}
