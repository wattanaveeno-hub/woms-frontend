"use client";

import { dashboardSectionAllowed } from "@/lib/fetchGuards";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerPage } from "@/lib/useServerPage";
import { fmtDate } from "@/lib/date";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, downloadFile } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import ImportLinkButton from "@/components/import/ImportLinkButton";
import EquipmentMultiFilter from "@/components/EquipmentMultiFilter";
import { useToast } from "@/components/Toast";
import { num } from "@/lib/xlsx";
import type {
  Equipment,
  EquipmentStatus,
  EquipmentFormValues,
  EquipmentDashboard,
  Options,
  PmStatus,
  WarrantyStatus,
} from "@/lib/types";
import { equipmentStatusLabel, pmStatusLabel, warrantyStatusLabel } from "@/lib/options";
import {
  EquipmentStatusBadge,
  WarrantyBadge,
  NeedsSerialBadge,
  NoContractBadge,
  PmBadge,
} from "@/components/EquipmentBadges";
import { setJobPrefill } from "@/lib/jobPrefill";
import { alertSortValue, pmNeedsAlert } from "@/lib/equipmentRules";
import { useUrlFilters } from "@/lib/urlFilters";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardContent from "@mui/material/CardContent";
import Checkbox from "@mui/material/Checkbox";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import DownloadIcon from "@mui/icons-material/Download";
import ViewColumnIcon from "@mui/icons-material/ViewColumn";
import {
  WomsDataTable,
  WomsErrorState,
  WomsFilterPanel,
  WomsPageHeader,
  WomsSearchBar,
  WomsSelectFilter,
  WomsStatCard,
  WomsStatGrid,
  type WomsColumn,
  WomsLinkTabs,
} from "@/components/woms";
import { equipmentTabs } from "@/lib/equipmentTabs";

const STATUSES: EquipmentStatus[] = ["IN_STOCK", "RESERVED", "RENTED", "SOLD", "REPAIR", "RETIRED", "EXTERNAL"];
const WARRANTIES: WarrantyStatus[] = ["ACTIVE", "EXPIRING", "EXPIRED", "NONE"];
const PM_STATUSES: PmStatus[] = ["NOT_CONFIGURED", "ON_SCHEDULE", "DUE_SOON", "OVERDUE"];

// คอลัมน์ทั้งหมดของตารางคลัง — ผู้ใช้เลือกซ่อน/แสดงได้เอง แล้วระบบจำไว้ให้
type ColumnKey =
  | "serial"
  | "model"
  | "machineType"
  | "filterUnit"
  | "category"
  | "status"
  | "customerName"
  | "site"
  | "warehouse"
  | "address"
  | "supplier"
  | "inboundDate"
  | "installDate"
  | "warrantyEnd"
  | "warranty"
  | "pm"
  | "alert";

const COLUMNS: { key: ColumnKey; label: string; defaultOn: boolean }[] = [
  { key: "serial", label: "Serial", defaultOn: true },
  { key: "model", label: "รุ่น", defaultOn: true },
  { key: "machineType", label: "ประเภทเครื่อง", defaultOn: false },
  { key: "filterUnit", label: "เครื่องกรอง", defaultOn: false },
  { key: "category", label: "หมวดหมู่", defaultOn: false },
  { key: "status", label: "สถานะ", defaultOn: true },
  // MCH-01: ผู้ถือครองจากชื่อบริษัท (เครื่องว่าง = ETE) · ที่อยู่ปัจจุบันจากสาขา (เครื่องว่าง = คลัง)
  { key: "customerName", label: "ผู้ถือครอง", defaultOn: true },
  { key: "site", label: "ที่อยู่ปัจจุบัน (สาขา)", defaultOn: true },
  { key: "warehouse", label: "คลัง", defaultOn: false },
  { key: "address", label: "ที่อยู่ติดตั้ง", defaultOn: false },
  { key: "supplier", label: "Supplier", defaultOn: false },
  { key: "inboundDate", label: "วันรับเข้า", defaultOn: false },
  { key: "installDate", label: "วันติดตั้ง", defaultOn: false },
  { key: "warrantyEnd", label: "หมดประกัน", defaultOn: true },
  { key: "warranty", label: "ประกัน", defaultOn: true },
  // ปิดไว้เป็นค่าเริ่มต้น — ผู้ใช้เดิมที่ตั้งค่าคอลัมน์ไว้แล้วจะไม่เห็นตารางเปลี่ยนเอง
  { key: "pm", label: "PM", defaultOn: false },
  { key: "alert", label: "แจ้งเตือน", defaultOn: true },
];

const COLUMN_STORAGE_KEY = "woms_equipment_columns";
// MCH-01.2 (UAT1712 BUG-006): คอลัมน์ที่เรียงทั้งชุดที่เซิร์ฟเวอร์ได้ (ตรงกับ EQUIPMENT_SORT_FIELDS ฝั่ง backend)
const EQUIPMENT_SORT_KEYS = ["serial", "model", "machineType", "category", "status", "customerName", "warehouse", "supplier", "inboundDate", "installDate"];

// ค่าที่ใช้เรียงของแต่ละคอลัมน์
function sortValue(it: Equipment, key: ColumnKey): string | number {
  switch (key) {
    case "serial":
      return it.serial;
    case "model":
      return it.model;
    case "machineType":
      return it.machineType ?? "";
    case "filterUnit":
      return it.filterUnit ?? "";
    case "installDate":
      return it.installDate || "";
    case "category":
      return it.category;
    case "status":
      return equipmentStatusLabel[it.status] ?? it.status;
    case "customerName":
      return it.holderName ?? it.customerName;
    case "site":
      return it.currentBranch ?? it.siteLabel ?? "";
    case "warehouse":
      return it.warehouse ?? "";
    case "address":
      return it.addressFull || it.location || "";
    case "supplier":
      return it.supplier ?? "";
    case "inboundDate":
      return it.inboundDate || "";
    case "warrantyEnd":
      return it.warrantyEnd || "9999-99-99"; // ไม่มีข้อมูล → ไปท้ายสุด
    case "warranty":
      return it.warrantyDaysLeft ?? 0;
    case "pm":
      // เรียงตามความเร่งด่วน: เกินกำหนด → ใกล้ครบ → ตามกำหนด → ยังไม่ตั้งรอบ
      return { OVERDUE: 0, DUE_SOON: 1, ON_SCHEDULE: 2, NOT_CONFIGURED: 3 }[it.pmStatus] ?? 9;
    case "alert":
      // D-13: รวม PM ใกล้ถึง/เกินกำหนด · ค่าน้อย = เร่งกว่า (เหมือนคอลัมน์ PM)
      return -alertSortValue(it);
    default:
      return "";
  }
}

export default function EquipmentPage() {
  const router = useRouter();
  const { has, user } = useAuth();
  const [items, setItems] = useState<Equipment[]>([]);
  // PERF-01: แบ่งหน้าที่เซิร์ฟเวอร์ (ตัวกรอง/ค้นหาทำที่เซิร์ฟเวอร์ทั้งคลัง)
  const [pageSize, setPageSize] = useState(25);
  const [total, setTotal] = useState(0);
  const [options, setOptions] = useState<Options | null>(null);
  // MCH-02: การ์ด 2 แถว — ตัวเลขทั้งหมดมาจาก /api/dashboard/equipment (นับฝั่งเซิร์ฟเวอร์จากทั้งคลัง)
  const [dash, setDash] = useState<EquipmentDashboard | null>(null);
  // D-17: โหลดการ์ดไม่สำเร็จ → แสดงข้อความ + ลองใหม่ (เดิมการ์ดหายไปเงียบ ๆ)
  const [dashError, setDashError] = useState<string | null>(null);
  const dashAllowed = dashboardSectionAllowed(user?.role, "equipment"); // QA-010: DASH-01 (sales ไม่มีส่วนเครื่องบนแดชบอร์ด)
  const loadDash = useCallback(() => {
    setDashError(null);
    if (!dashAllowed) return;
    api
      .dashboardEquipment()
      .then(setDash)
      .catch((e) => {
        setDash(null);
        setDashError(e instanceof ApiError ? e.message : "โหลดสรุปคลังเครื่องไม่สำเร็จ");
      });
  }, [dashAllowed]);
  /*
   * QA BUG-009 — ตัวกรองทั้ง 9 ตัวสะท้อนลง URL
   * ส่งลิงก์ผลการกรองให้คนอื่นได้ · bookmark ได้ · F5 แล้วตัวกรองยังอยู่ ·
   * ปุ่ม Back ย้อนตัวกรองแทนการเด้งออกจากหน้า
   */
  const [f, setF] = useUrlFilters({
    status: "",
    warranty: "",
    model: "",
    zone: "",
    category: "",
    warehouse: "",
    serialState: "",
    contractState: "",
    pmStatus: "",
    dealType: "",
    companyWarranty: "",
    // MOM-32: ลิงก์ "เครื่องเก่า (used) ในคลัง" จากแดชบอร์ด
    condition: "",
    q: "",
  });
  const status = f.status as EquipmentStatus | "";
  const warranty = f.warranty as WarrantyStatus | "";
  const model = f.model;
  const zone = f.zone;
  const category = f.category;
  const warehouse = f.warehouse;
  const serialState = f.serialState as "" | "REAL" | "TEMP";
  const contractState = f.contractState as "" | "MISSING";
  const setContractState = (v: "" | "MISSING") => setF({ contractState: v });
  const pmStatus = f.pmStatus as PmStatus | "";
  const dealType = f.dealType as "" | "SALE" | "RENTAL";
  const companyWarranty = f.companyWarranty as WarrantyStatus | "";
  const condition = (["NEW", "USED", "DEMO"].includes(f.condition) ? f.condition : "") as "" | "NEW" | "USED" | "DEMO";
  const q = f.q;
  // review L-6: เปลี่ยนตัวกรองแล้วกลับหน้า 1 ใน render เดียวกัน (ยิง API ครั้งเดียว)
  // MCH-01.2: กดหัวคอลัมน์ = เรียงทั้งชุดที่เซิร์ฟเวอร์ (กดซ้ำสลับ น้อย→มาก / มาก→น้อย)
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const onSort = useCallback(
    (key: string) => setSort((s) => (s?.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" })),
    []
  );
  const [page, setPage] = useServerPage(JSON.stringify([status, warranty, model, zone, category, warehouse, serialState, contractState, pmStatus, dealType, companyWarranty, condition, q, sort]));
  const setStatus = (v: EquipmentStatus | "") => setF({ status: v });
  const setWarranty = (v: WarrantyStatus | "") => setF({ warranty: v });
  const setModel = (v: string) => setF({ model: v });
  const setZone = (v: string) => setF({ zone: v });
  const setCategory = (v: string) => setF({ category: v });
  const setWarehouse = (v: string) => setF({ warehouse: v });
  const setSerialState = (v: "" | "REAL" | "TEMP") => setF({ serialState: v });
  const setPmStatus = (v: PmStatus | "") => setF({ pmStatus: v });
  const setQ = (v: string) => setF({ q: v });
  const toast = useToast();

  // Export ใช้ตัวกรองชุดเดียวกับที่หน้าจอกำลังแสดง — "สิ่งที่เห็น = สิ่งที่ได้"
  const exportQuery = useMemo(() => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (warranty) p.set("warranty", warranty);
    if (model) p.set("model", model);
    if (zone) p.set("zone", zone);
    if (category) p.set("category", category);
    if (warehouse) p.set("warehouse", warehouse);
    if (serialState) p.set("serialState", serialState);
    if (contractState) p.set("contractState", contractState);
    if (pmStatus) p.set("pmStatus", pmStatus);
    if (dealType) p.set("dealType", dealType);
    if (companyWarranty) p.set("companyWarranty", companyWarranty);
    if (condition) p.set("condition", condition);
    if (q) p.set("q", q);
    return p.toString() ? `?${p}` : "";
  }, [status, warranty, model, zone, category, warehouse, serialState, contractState, pmStatus, dealType, companyWarranty, condition, q]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);


  // คอลัมน์ที่เลือกแสดง
  const [visible, setVisible] = useState<ColumnKey[]>(() =>
    COLUMNS.filter((c) => c.defaultOn).map((c) => c.key)
  );
  const [colAnchor, setColAnchor] = useState<HTMLElement | null>(null);

  // initialise warranty filter from URL (?warranty=) — used by notification deep-links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const w = params.get("warranty");
    if (w === "EXPIRING" || w === "EXPIRED" || w === "ACTIVE" || w === "NONE") {
      setWarranty(w as WarrantyStatus);
    }
    if (params.get("serialState") === "TEMP") setSerialState("TEMP");
    if (params.get("contractState") === "MISSING") setContractState("MISSING");
    // ?pmStatus= — ใช้โดยการ์ด PM บนแดชบอร์ด (ค่าที่ไม่รู้จักจะถูกละเว้น)
    const pm = params.get("pmStatus");
    if (pm && (PM_STATUSES as string[]).includes(pm)) setPmStatus(pm as PmStatus);
    const st = params.get("status");
    if (st && (STATUSES as string[]).includes(st)) setStatus(st as EquipmentStatus);
    try {
      const saved = localStorage.getItem(COLUMN_STORAGE_KEY);
      if (saved) {
        const keys = JSON.parse(saved) as ColumnKey[];
        const valid = keys.filter((k) => COLUMNS.some((c) => c.key === k));
        if (valid.length) setVisible(valid);
      }
    } catch {
      /* จำค่าคอลัมน์ไม่ได้ก็ใช้ค่าเริ่มต้น */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- อ่านค่าตัวกรองจาก URL ครั้งเดียวตอน mount; setter เหล่านี้สร้างใหม่ทุก render ถ้าใส่ใน deps จะทับค่าที่ผู้ใช้เลือกทุกครั้ง
  }, []);

  const toggleColumn = (key: ColumnKey) => {
    setVisible((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      const ordered = COLUMNS.filter((c) => next.includes(c.key)).map((c) => c.key);
      try {
        localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify(ordered));
      } catch {
        /* ignore */
      }
      return ordered;
    });
  };

  // กันคำตอบที่มาช้าทับผลลัพธ์ใหม่กว่า (เช่น โหลดครั้งแรกก่อนอ่านตัวกรองจาก URL) — แบบเดียวกับหน้ารายการงาน
  const loadSeqRef = useRef(0);
  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.listEquipment({
        status: status || undefined,
        warranty: warranty || undefined,
        model: model || undefined,
        zone: zone || undefined,
        category: category || undefined,
        warehouse: warehouse || undefined,
        serialState: serialState || undefined,
        contractState: contractState || undefined,
        pmStatus: pmStatus || undefined,
        dealType: dealType || undefined,
        condition: condition || undefined,
        companyWarranty: companyWarranty || undefined,
        q: q || undefined,
        page,
        pageSize,
        sort: sort?.key,
        dir: sort?.dir,
      });
      if (seq !== loadSeqRef.current) return;
      setItems(res.items);
      setTotal(res.total ?? res.items.length);
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      setError(e instanceof ApiError ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [status, warranty, model, zone, category, warehouse, serialState, contractState, pmStatus, dealType, companyWarranty, condition, q, page, pageSize, sort]);

  useEffect(() => {
    api.getOptions().then(setOptions).catch(() => setOptions(null));
    loadDash();
  }, [loadDash]);

  useEffect(() => {
    load();
  }, [load]);

  const shows = (key: ColumnKey) => visible.includes(key);
  // จำนวนเครื่องที่ยังไม่มี SN: จากสรุปคลังของเซิร์ฟเวอร์ (ทั้งคลัง ไม่ใช่เฉพาะหน้าที่เห็น)
  const tempCount = dash?.needsSerial ?? 0;

  // ---- การเลือกเครื่อง (ใช้ id ของเครื่อง ไม่ใช่ serial) ----
  // เก็บตัวเครื่องไว้ด้วย เพื่อให้แถบสรุปยังแสดงได้แม้ผู้ใช้เปลี่ยน filter จนแถวนั้นหายไปจากตาราง
  // การเปลี่ยน filter / sort / หน้า จึงไม่ล้างสิ่งที่เลือกไว้
  const canCreateJob = has("jobs:create");
  const [selected, setSelected] = useState<Map<string, Equipment>>(new Map());
  const [typeAnchor, setTypeAnchor] = useState<HTMLElement | null>(null);

  const toggleOne = (it: Equipment) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(it.id)) next.delete(it.id);
      else next.set(it.id, it);
      return next;
    });
  };

  // "เลือกทั้งหมด" = เฉพาะแถวที่มองเห็นอยู่ในหน้านี้เท่านั้น (ตารางส่งแถวของหน้าปัจจุบันมาให้)
  const togglePage = (rows: Equipment[], all: boolean) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (all) rows.forEach((it) => next.set(it.id, it));
      else rows.forEach((it) => next.delete(it.id));
      return next;
    });
  };

  const clearSelection = () => setSelected(new Map());

  // เลือกประเภทงานแล้วไปหน้าเปิดงาน — ไม่บันทึกงานให้อัตโนมัติ ผู้ใช้ต้องกดบันทึกเอง
  const startCreateJob = (jobType: string) => {
    setJobPrefill({ equipmentIds: [...selected.keys()], jobType });
    setTypeAnchor(null);
    router.push("/jobs/new");
  };

  const days = (n: number, over: boolean) => (over ? `เกิน ${Math.abs(n)} วัน` : `เหลือ ${n} วัน`);
  const sub = (text: React.ReactNode, danger?: boolean) => (
    <Typography component="div" variant="body2" sx={{ fontSize: 12.5, color: danger ? "error.main" : "text.secondary" }}>
      {text}
    </Typography>
  );

  const cellFor: Record<ColumnKey, (it: Equipment) => React.ReactNode> = {
    serial: (it) => (
      <>
        <Link href={`/equipment/${it.id}`} className="code" onClick={(e) => e.stopPropagation()}>
          {it.serial}
        </Link>
        {it.needsSerial ? sub("ชั่วคราว", true) : null}
      </>
    ),
    model: (it) => it.model || "—",
    machineType: (it) => it.machineType || "—",
    filterUnit: (it) => it.filterUnit || "—",
    installDate: (it) => <span className="mono">{fmtDate(it.installDate || "—")}</span>,
    category: (it) => it.category || "—",
    status: (it) => <EquipmentStatusBadge status={it.status} />,
    customerName: (it) =>
      it.customerId ? (
        <Link href={`/partners/${it.customerId}`} onClick={(e) => e.stopPropagation()}>
          {it.customerName || "(ไม่ระบุชื่อ)"}
        </Link>
      ) : (
        <>
          {it.holderName || it.customerName || "—"}
          {it.holderIsDefault ? sub("เครื่องว่าง") : null}
        </>
      ),
    site: (it) => it.currentBranch || it.siteLabel || "—",
    warehouse: (it) => it.warehouse || "—",
    address: (it) => (
      <Box sx={{ fontSize: 13 }}>
        <div>{it.addressFull || it.location || "—"}</div>
        {it.zone ? sub(it.zone) : null}
      </Box>
    ),
    supplier: (it) => it.supplier || "—",
    inboundDate: (it) => <span className="mono">{fmtDate(it.inboundDate || "—")}</span>,
    warrantyEnd: (it) => (
      <>
        <span className="mono">{it.warrantyEnd || "—"}</span>
        {it.warrantyEnd ? sub(days(it.warrantyDaysLeft, it.warrantyDaysLeft < 0), it.warrantyDaysLeft < 0) : null}
      </>
    ),
    warranty: (it) => <WarrantyBadge status={it.warrantyStatus} />,
    pm: (it) => (
      <>
        <PmBadge status={it.pmStatus} />
        {it.nextPmDate ? sub(`${fmtDate(it.nextPmDate)} · ${days(it.pmDaysLeft, it.pmDaysLeft < 0)}`, it.pmDaysLeft < 0) : null}
      </>
    ),
    alert: (it) =>
      it.needsSerial || it.rentalWithoutContract || pmNeedsAlert(it.pmStatus) ? (
        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
          {it.needsSerial ? <NeedsSerialBadge /> : null}
          {it.rentalWithoutContract ? <NoContractBadge /> : null}
          {/* D-13 (MCH-01): PM ใกล้ถึง/เกินกำหนดอยู่ในคอลัมน์แจ้งเตือนด้วย */}
          {pmNeedsAlert(it.pmStatus) ? <PmBadge status={it.pmStatus} /> : null}
        </Stack>
      ) : (
        "—"
      ),
  };

  const columns: WomsColumn<Equipment>[] = COLUMNS.filter((c) => shows(c.key)).map((c) => ({
    key: c.key,
    label: c.label,
    sortValue: (it: Equipment) => sortValue(it, c.key),
    render: cellFor[c.key],
  }));

  const activeCount = [status, warranty, model, category, warehouse, zone, serialState, pmStatus, contractState, dealType, companyWarranty, condition].filter(Boolean).length;
  const clearFilters = () =>
    setF({ status: "", warranty: "", model: "", category: "", warehouse: "", zone: "", serialState: "", pmStatus: "", contractState: "", dealType: "", companyWarranty: "", condition: "" });
  // การ์ดแดชบอร์ด = ตัวกรองเดียวในกลุ่มของมัน กดซ้ำเพื่อยกเลิก
  const pick = (patch: Record<string, string>, on: boolean) =>
    setF(on ? { ...Object.fromEntries(Object.keys(patch).map((k) => [k, ""])) } : patch);
  const ruleHint = (key: string) => {
    const r = dash?.rules?.find((x) => x.key === key);
    // ไม่แสดงคำถาม/กติกาที่รอยืนยันภายในทีมให้ผู้ใช้เห็น
    void r;
    return undefined;
  };
  const alertCard = (node: React.ReactNode) => (
    <Box sx={{ border: 2, borderColor: "error.main", borderRadius: 1.5, height: "100%" }}>{node}</Box>
  );

  return (
    <>
      <WomsPageHeader
        title="คลังเครื่อง"
        subtitle={loading ? "กำลังโหลด…" : `พบ ${total} เครื่อง${tempCount ? ` · ทั้งคลังยังไม่มี SN ${tempCount} เครื่อง` : ""}`}
        actions={
          <>
            <ImportLinkButton href="/equipment/import" label="นำเข้าเครื่องจาก Excel" perm="equipment:create" />
            {has("equipment:view") && has("equipment:export") ? (
              <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                onClick={() =>
                  downloadFile(`/api/equipment/export.xlsx${exportQuery}`, "woms-equipment.xlsx").catch((e) => toast.error(e.message))
                }
              >
                Export Excel
              </Button>
            ) : null}
            {/* B-09 — ขณะที่มีเครื่องถูกเลือก ปุ่มหลักของมุมมองคือ "สร้างงาน" ในแถบที่เลือก */}
            {has("equipment:create") ? (
              <Button component={Link} href="/equipment/receive" variant="outlined" data-testid="equipment-receive-link">
                รับเครื่องเข้าคลัง
              </Button>
            ) : null}
            {has("equipment:create") ? (
              <Button
                component={Link}
                href="/equipment/new"
                variant={selected.size > 0 ? "outlined" : "contained"}
                startIcon={<AddIcon />}
              >
                เพิ่มเครื่อง
              </Button>
            ) : null}
          </>
        }
      />
      <WomsLinkTabs ariaLabel="คลังเครื่อง" current="/equipment" tabs={equipmentTabs(has)} />

      {dash ? (
        <>
          {/* MCH-02 แถว 1: สรุปจำนวน (รวมเครื่องของลูกค้านอก) */}
          <WomsStatGrid max={4}>
            <WomsStatCard value={dash.total} label="เครื่องทั้งหมด" hint="รวมเครื่องลูกค้า" active={activeCount === 0} onClick={clearFilters} />
            <WomsStatCard
              value={dash.sold ?? 0}
              label="ขาย"
              hint={ruleHint("sold")}
              active={dealType === "SALE"}
              onClick={() => pick({ dealType: "SALE" }, dealType === "SALE")}
            />
            <WomsStatCard
              value={dash.rental ?? 0}
              label="เช่า"
              hint={ruleHint("rental")}
              active={dealType === "RENTAL"}
              onClick={() => pick({ dealType: "RENTAL" }, dealType === "RENTAL")}
            />
            <WomsStatCard
              value={dash.companyWarrantyExpired ?? 0}
              label="หมดประกัน ETE"
              hint={ruleHint("companyWarrantyExpired") ?? "รวมเครื่องลูกค้า"}
              tone="warning"
              active={companyWarranty === "EXPIRED"}
              onClick={() => pick({ companyWarranty: "EXPIRED" }, companyWarranty === "EXPIRED")}
            />
          </WomsStatGrid>
          {/* MOM-32: เครื่องในคลัง แยกใหม่ / เก่า (used) — กดเพื่อกรอง กดซ้ำเพื่อยกเลิก */}
          {typeof dash.inStockUsed === "number" ? (
            <WomsStatGrid max={4}>
              <WomsStatCard
                value={dash.inStockNew ?? 0}
                label="เครื่องใหม่ในคลัง"
                active={status === "IN_STOCK" && condition === "NEW"}
                onClick={() => pick({ status: "IN_STOCK", condition: "NEW" }, status === "IN_STOCK" && condition === "NEW")}
              />
              <WomsStatCard
                value={dash.inStockUsed}
                label="เครื่องเก่า (used) ในคลัง"
                hint={ruleHint("inStockUsed")}
                active={status === "IN_STOCK" && condition === "USED"}
                onClick={() => pick({ status: "IN_STOCK", condition: "USED" }, status === "IN_STOCK" && condition === "USED")}
              />
              <WomsStatCard
                value={dash.inStockDemo ?? 0}
                label="เครื่อง DEMO ในคลัง"
                active={status === "IN_STOCK" && condition === "DEMO"}
                onClick={() => pick({ status: "IN_STOCK", condition: "DEMO" }, status === "IN_STOCK" && condition === "DEMO")}
              />
            </WomsStatGrid>
          ) : null}
          {/* MCH-02 แถว 2 → Phase 7 (ENTECH design "Equipment"): แถบ "ต้องจัดการ" แสดงเฉพาะเรื่องที่มีจริง (เดิมการ์ดขอบแดง 4 ใบแม้เป็น 0)
              กดแล้วกรองรายการเหมือนเดิม · กดซ้ำเพื่อยกเลิกตัวกรอง */}
          {(() => {
            const alerts = [
              { n: dash.needsSerial, label: "ยังไม่มี SN จริง", on: serialState === "TEMP", go: () => pick({ serialState: "TEMP" }, serialState === "TEMP") },
              { n: dash.byPmStatus.OVERDUE, label: "PM เกินรอบ", on: pmStatus === "OVERDUE", go: () => pick({ pmStatus: "OVERDUE" }, pmStatus === "OVERDUE") },
              { n: dash.byPmStatus.DUE_SOON, label: "PM ใกล้ถึงรอบ", on: pmStatus === "DUE_SOON", go: () => pick({ pmStatus: "DUE_SOON" }, pmStatus === "DUE_SOON") },
              { n: dash.rentalWithoutContract ?? 0, label: "เช่ายังไม่ผูกสัญญา", on: contractState === "MISSING", go: () => pick({ contractState: "MISSING" }, contractState === "MISSING") },
            ].filter((x) => x.n > 0);
            if (!alerts.length) return null;
            return (
              <Paper
                variant="outlined"
                data-testid="equipment-alerts"
                sx={{ p: "12px 18px", mb: 2, display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center", bgcolor: "#fffbf4", borderColor: "#ecd6a8" }}
              >
                <Box component="b" sx={{ color: "#8a5606" }}>
                  ต้องจัดการ
                </Box>
                {alerts.map((x, i) => (
                  <Box key={x.label} component="span" sx={{ display: "inline-flex", gap: 2, alignItems: "center" }}>
                    {i > 0 ? <Box component="span" sx={{ color: "#cdd6dd" }}>|</Box> : null}
                    <ButtonBase
                      onClick={x.go}
                      aria-pressed={x.on}
                      sx={{ fontSize: 14, color: "#14432a", fontWeight: x.on ? 700 : 500, textDecoration: x.on ? "underline" : "none", "&:hover": { textDecoration: "underline" } }}
                    >
                      {x.label}&nbsp;<b>{x.n}</b>
                    </ButtonBase>
                  </Box>
                ))}
              </Paper>
            );
          })()}
        </>
      ) : dashError ? (
        <WomsErrorState message={dashError} onRetry={loadDash} />
      ) : null}

      <WomsFilterPanel
        search={<WomsSearchBar value={q} onChange={setQ} placeholder="serial / รุ่น / ลูกค้า / supplier / ที่อยู่" />}
        activeCount={activeCount}
        onClear={clearFilters}
      >
        {/* D-14: สถานะ / ประกัน / PM / ขาย-เช่า เลือกติ๊กได้หลายค่า */}
        <EquipmentMultiFilter
          label="สถานะ"
          value={status}
          onChange={(v) => setStatus(v as EquipmentStatus | "")}
          options={STATUSES.map((s) => ({ value: s, label: equipmentStatusLabel[s] }))}
        />
        <EquipmentMultiFilter
          label="ประกัน"
          value={warranty}
          onChange={(v) => setWarranty(v as WarrantyStatus | "")}
          options={WARRANTIES.map((w) => ({ value: w, label: warrantyStatusLabel[w] }))}
        />
        <WomsSelectFilter label="รุ่น" value={model} onChange={setModel} options={options?.models ?? []} allLabel="ทุกรุ่น" freeTextFallback />
        <WomsSelectFilter label="หมวดหมู่" value={category} onChange={setCategory} options={options?.categories ?? []} allLabel="ทุกหมวด" freeTextFallback />
        <WomsSelectFilter label="คลัง" value={warehouse} onChange={setWarehouse} options={options?.warehouses ?? []} allLabel="ทุกคลัง" freeTextFallback />
        <WomsSelectFilter label="โซน" value={zone} onChange={setZone} options={options?.zones ?? []} allLabel="ทุกโซน" freeTextFallback />
        <WomsSelectFilter
          label="Serial"
          value={serialState}
          onChange={(v) => setSerialState(v as "" | "REAL" | "TEMP")}
          options={[
            { value: "TEMP", label: "ยังไม่มี SN จริง" },
            { value: "REAL", label: "มี SN จริงแล้ว" },
          ]}
        />
        <EquipmentMultiFilter
          label="PM"
          value={pmStatus}
          onChange={(v) => setPmStatus(v as PmStatus | "")}
          options={PM_STATUSES.map((p) => ({ value: p, label: pmStatusLabel[p] }))}
        />
        <EquipmentMultiFilter
          label="ขาย/เช่า"
          value={dealType}
          onChange={(v) => setF({ dealType: v })}
          options={[
            { value: "SALE", label: "ขาย" },
            { value: "RENTAL", label: "เช่า" },
          ]}
        />
        <WomsSelectFilter
          label="ประกันบริษัท (ETE)"
          value={companyWarranty}
          onChange={(v) => setF({ companyWarranty: v })}
          options={WARRANTIES.map((w) => ({ value: w, label: warrantyStatusLabel[w] }))}
        />
        <WomsSelectFilter
          label="สัญญา"
          value={contractState}
          onChange={(v) => setContractState(v as "" | "MISSING")}
          options={[{ value: "MISSING", label: "เช่ายังไม่ผูกสัญญา" }]}
        />
      </WomsFilterPanel>

      {canCreateJob && selected.size > 0 ? (
        <Paper
          variant="outlined"
          sx={{ p: 2, mb: 1.5, borderColor: "primary.main", position: { xs: "sticky", md: "static" }, top: 64, zIndex: 2 }}
        >
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} justifyContent="space-between" alignItems={{ sm: "center" }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700, color: "text.primary" }}>เลือกแล้ว {selected.size} เครื่อง</Typography>
              <Typography variant="body2" noWrap>
                {[...selected.values()].slice(0, 4).map((e) => e.serial).join(", ")}
                {selected.size > 4 ? ` และอีก ${selected.size - 4} เครื่อง` : ""}
              </Typography>
            </Box>
            <Stack direction="row" spacing={1}>
              <Button onClick={clearSelection}>ล้างที่เลือก</Button>
              <Button
                variant="contained"
                onClick={(e) => setTypeAnchor(e.currentTarget)}
                aria-haspopup="menu"
                aria-expanded={!!typeAnchor}
              >
                สร้างงาน
              </Button>
              <Menu anchorEl={typeAnchor} open={!!typeAnchor} onClose={() => setTypeAnchor(null)}>
                <ListSubheader>เลือกประเภทงาน</ListSubheader>
                {(options?.jobTypes ?? []).map((t) => (
                  <MenuItem key={t.value} onClick={() => startCreateJob(t.value)}>
                    {t.label}
                  </MenuItem>
                ))}
                {!options?.jobTypes?.length ? <MenuItem disabled>โหลดประเภทงานไม่สำเร็จ</MenuItem> : null}
              </Menu>
            </Stack>
          </Stack>
        </Paper>
      ) : null}

      <WomsDataTable
        caption="รายการเครื่อง"
        rows={items}
        columns={columns}
        rowKey={(it) => it.id}
        loading={loading}
        error={error}
        onRetry={load}
        server={{ page, pageSize, total, onPage: setPage, onPageSize: (n) => { setPageSize(n); setPage(1); }, sort, onSort, sortKeys: EQUIPMENT_SORT_KEYS }}
        onRowClick={(it) => router.push(`/equipment/${it.id}`)}
        emptyTitle="ยังไม่มีเครื่องที่ตรงเงื่อนไข"
        emptyAction={
          has("equipment:create") ? (
            <Button component={Link} href="/equipment/new" variant="outlined" startIcon={<AddIcon />}>
              เพิ่มเครื่องแรก
            </Button>
          ) : undefined
        }
        selection={
          canCreateJob
            ? {
                isSelected: (it) => selected.has(it.id),
                onToggle: toggleOne,
                onTogglePage: togglePage,
                label: (it) => `เลือกเครื่อง ${it.serial}`,
              }
            : undefined
        }
        toolbar={
          <>
            <Typography variant="body2">กดหัวคอลัมน์เพื่อเรียงลำดับ</Typography>
            <Button
              size="small"
              startIcon={<ViewColumnIcon />}
              onClick={(e) => setColAnchor(e.currentTarget)}
              aria-haspopup="menu"
              sx={{ display: { xs: "none", md: "inline-flex" } }}
            >
              เลือกคอลัมน์ ({visible.length}/{COLUMNS.length})
            </Button>
            <Menu anchorEl={colAnchor} open={!!colAnchor} onClose={() => setColAnchor(null)}>
              {COLUMNS.map((c) => (
                <MenuItem
                  key={c.key}
                  dense
                  onClick={() => toggleColumn(c.key)}
                  disabled={shows(c.key) && visible.length === 1}
                >
                  <ListItemIcon>
                    <Checkbox edge="start" size="small" checked={shows(c.key)} tabIndex={-1} disableRipple />
                  </ListItemIcon>
                  <ListItemText primary={c.label} />
                </MenuItem>
              ))}
            </Menu>
          </>
        }
        renderCard={(it) => (
          <Card>
            <CardActionArea component={Link} href={`/equipment/${it.id}`}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" spacing={1} alignItems="flex-start">
                  <Box sx={{ minWidth: 0 }}>
                    <Typography className="code" sx={{ fontWeight: 600 }}>
                      {it.serial}
                    </Typography>
                    <Typography sx={{ fontWeight: 600, color: "text.primary" }}>{it.model || "—"}</Typography>
                  </Box>
                  <EquipmentStatusBadge status={it.status} />
                </Stack>
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                  {it.holderName || it.customerName || "ยังไม่มีผู้ถือครอง"}
                  {it.currentBranch || it.siteLabel ? ` · ${it.currentBranch || it.siteLabel}` : ""}
                </Typography>
                {it.addressFull || it.location ? <Typography variant="body2">{it.addressFull || it.location}</Typography> : null}
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                  <WarrantyBadge status={it.warrantyStatus} />
                  {it.pmStatus !== "NOT_CONFIGURED" ? <PmBadge status={it.pmStatus} /> : null}
                  {it.needsSerial ? <NeedsSerialBadge /> : null}
                  {it.rentalWithoutContract ? <NoContractBadge /> : null}
                </Stack>
              </CardContent>
            </CardActionArea>
          </Card>
        )}
      />
    </>
  );
}
