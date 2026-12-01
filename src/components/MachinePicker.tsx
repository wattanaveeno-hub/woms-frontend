"use client";

// FB-03 / FB-05 / FB-06 — ตัวเลือกเครื่องจากคลัง ใช้ร่วมกันทั้งหน้าเปิดคิวและหน้าเปิดงาน
// ลำดับ: ประเภทเครื่อง → รุ่น (เฉพาะรุ่นในประเภทนั้น) → เครื่องใหม่/เก่า (สถานะจากคลัง) → รายการ SN / รุ่น
// ค้น SN ได้ตั้งแต่แรกโดยไม่ต้องเลือกตัวกรองครบ · เปลี่ยนประเภทแล้วล้างรุ่นและผลที่ไม่สอดคล้อง
// เครื่องที่ยังไม่มี SN แสดง "Pending Serial" + รหัสเครื่องภายใน + รุ่น — เลือกแล้วอ้าง Machine Record เดิม ไม่สร้างเครื่องใหม่
// Owner 3 พ.ย. 69: ช่องประเภท/รุ่นเป็น Searchable Dropdown แบบเดียวกับ "เพิ่มเครื่องใหม่" (EquipmentModelFields) —
//   คลิกแล้วแสดงรายการ · พิมพ์ค้นในช่องเดียวกัน (contains · ไม่สนตัวพิมพ์/ช่องว่างซ้ำ) · ปุ่มล้าง · เลือกได้เฉพาะค่าในรายการ
import { useCallback, useEffect, useRef, useState } from "react";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid2";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import SearchIcon from "@mui/icons-material/Search";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { api, ApiError } from "@/lib/api";
import type { MachinePickItem } from "@/lib/types";
import { matchesQuery } from "@/lib/equipmentModelCascade";

const NO_OPTIONS = "ไม่พบรายการ";

export const MACHINE_TYPE_CHOICES = ["ตู้แช่", "เครื่องทำน้ำแข็ง", "อื่น ๆ"];

export default function MachinePicker({
  selectedIds,
  onPick,
  busy,
  pickLabel = "เลือก",
  availableOnly = false,
  atCustomer,
}: {
  /** D-R2-01: งานซ่อม/บริการ — แสดงเฉพาะเครื่องที่อยู่กับลูกค้า (และสาขา) นี้ · null = ยังไม่ได้เลือกลูกค้า */
  atCustomer?: { customerId: string; siteId?: string } | null;
  /** UAT2-09: แสดงเฉพาะเครื่องที่ว่างในคลัง (สถานะ "ในคลัง") — รุ่นที่ไม่มีเครื่องว่างไม่แสดง */
  availableOnly?: boolean;
  /** เครื่องที่อยู่ในใบงาน/คิวนี้แล้ว — เลือกซ้ำไม่ได้ */
  selectedIds: string[];
  onPick: (item: MachinePickItem) => void;
  busy?: boolean;
  pickLabel?: string;
}) {
  const [machineType, setMachineType] = useState("");
  const [model, setModel] = useState("");
  const [condition, setCondition] = useState<"" | "NEW" | "USED" | "DEMO">("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<MachinePickItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [models, setModels] = useState<{ value: string; count: number }[]>([]);
  const [types, setTypes] = useState<string[]>(MACHINE_TYPE_CHOICES);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true);
    setErr(null);
    try {
      if (atCustomer === null) {
        setItems([]);
        setTotal(0);
        setModels([]);
        return;
      }
      const r = await api.equipmentPicker({
        machineType,
        model,
        condition,
        q: query,
        limit: 30,
        ...(availableOnly ? { availableOnly: "1" as const } : {}),
        ...(atCustomer ? { customerId: atCustomer.customerId, siteId: atCustomer.siteId ?? "" } : {}),
      });
      if (my !== seq.current) return; // ผลเก่าที่มาช้า ไม่ทับผลใหม่
      setItems(r.items);
      setTotal(r.total);
      setModels(r.models);
      if (r.machineTypes?.length) setTypes(r.machineTypes);
    } catch (e) {
      if (my !== seq.current) return;
      setErr(e instanceof ApiError ? e.message : "โหลดรายการเครื่องไม่สำเร็จ");
      setItems([]);
    } finally {
      if (my === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machineType, model, condition, query, availableOnly, atCustomer === null, atCustomer?.customerId, atCustomer?.siteId]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = new Set(selectedIds);

  return (
    <Box>
      {/* QUE-05 v2: ห้ามเป็น <form> ซ้อน — ตัวเลือกเครื่องอยู่ในฟอร์มเปิดคิว/เปิดงาน การกดค้นหา/Enter
          เคย submit ฟอร์มหลัก (สร้างคิวและเปลี่ยนหน้า) ทำให้ข้อมูลที่กรอกหายไป · ค้นหา = รีเฟรชเฉพาะผลค้นหา */}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mb: 1.5 }} role="search">
        <TextField
          size="small"
          label="ค้นหา SN โดยตรง"
          placeholder="พิมพ์ SN / รหัสเครื่อง (ไม่ต้องเลือกตัวกรองก่อน)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              setQuery(q.trim());
            }
          }}
          inputProps={{ "data-testid": "picker-sn" }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
        />
        <Button type="button" variant="outlined" sx={{ flexShrink: 0 }} disabled={loading} onClick={() => setQuery(q.trim())}>
          ค้นหา
        </Button>
        {query ? (
          <Button onClick={() => { setQ(""); setQuery(""); }} sx={{ flexShrink: 0 }}>
            ล้างคำค้น
          </Button>
        ) : null}
      </Stack>

      <Grid container spacing={1.5} alignItems="center">
        <Grid size={{ xs: 12, sm: 4 }}>
          <Autocomplete
            size="small"
            options={types}
            value={machineType || null}
            filterOptions={(opts, st) => opts.filter((o) => matchesQuery(o, st.inputValue))}
            noOptionsText={NO_OPTIONS}
            onChange={(_, v) => {
              // FB-03 ข้อ 5: เปลี่ยนประเภท → ล้างรุ่นและผลการเลือกที่ไม่สอดคล้อง · ล้างช่อง = ทุกประเภท
              setMachineType(v ?? "");
              setModel("");
              setItems(null);
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="1. ประเภทเครื่อง"
                placeholder="ทุกประเภท · พิมพ์ค้นหาหรือเลือก"
                inputProps={{ ...params.inputProps, "data-testid": "picker-type" }}
              />
            )}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Autocomplete
            size="small"
            options={models}
            value={models.find((m) => m.value === model) ?? null}
            getOptionLabel={(m) => m.value}
            isOptionEqualToValue={(a, b) => a.value === b.value}
            filterOptions={(opts, st) => opts.filter((o) => matchesQuery(o.value, st.inputValue))}
            noOptionsText={NO_OPTIONS}
            renderOption={(props, m) => (
              <li {...props} key={m.value}>
                {m.value}
                <span style={{ marginLeft: 8, opacity: 0.6, fontSize: "0.85em" }}>({m.count} เครื่อง)</span>
              </li>
            )}
            onChange={(_, m) => setModel(m?.value ?? "")}
            renderInput={(params) => (
              <TextField
                {...params}
                label="2. รุ่น"
                placeholder="ทุกรุ่น · พิมพ์ค้นหาหรือเลือก"
                helperText={machineType ? `เฉพาะรุ่นในประเภท ${machineType}` : " "}
                inputProps={{ ...params.inputProps, "data-testid": "picker-model" }}
              />
            )}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <Typography variant="caption" component="div" sx={{ mb: 0.25 }}>
            3. เครื่องใหม่ / เครื่องเก่า
          </Typography>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={condition}
            onChange={(_, v) => v !== null && setCondition(v)}
            aria-label="สภาพเครื่อง"
          >
            <ToggleButton value="">ทั้งหมด</ToggleButton>
            <ToggleButton value="NEW">ใหม่</ToggleButton>
            <ToggleButton value="USED">เก่า (USED)</ToggleButton>
            <ToggleButton value="DEMO">DEMO</ToggleButton>
          </ToggleButtonGroup>
        </Grid>
      </Grid>

      {err ? (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {err}
        </Alert>
      ) : null}

      {availableOnly ? (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }} data-testid="picker-available-only">
          แสดงเฉพาะเครื่องที่ว่างในคลัง (สถานะ “ในคลัง”)
        </Typography>
      ) : atCustomer !== undefined ? (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }} data-testid="picker-at-customer">
          {atCustomer === null ? "เลือกลูกค้าและสาขาก่อน — งานซ่อม/บริการเลือกได้เฉพาะเครื่องที่ติดตั้งอยู่กับลูกค้ารายนี้" : "แสดงเฉพาะเครื่องที่ติดตั้งอยู่กับลูกค้า/สาขานี้"}
        </Typography>
      ) : null}
      <Box sx={{ mt: 1.5 }} aria-live="polite" data-testid="picker-results">
        {loading && !items ? <Typography variant="body2">กำลังโหลด…</Typography> : null}
        {items && !items.length ? (
          <Alert severity="info">
            {availableOnly ? "ไม่มีเครื่องว่างในคลัง" : "ไม่พบเครื่อง"}ตามตัวกรอง{query ? ` และคำค้น “${query}”` : ""} — ถ้าเป็นเครื่องที่ยังไม่รับเข้าคลัง ให้ใช้ “เพิ่มเครื่องที่ยังไม่มีในคลัง”
          </Alert>
        ) : null}
        {items?.map((e) => {
          const already = selected.has(e.id);
          return (
            <Stack
              key={e.id}
              direction="row"
              spacing={1}
              alignItems="center"
              flexWrap="wrap"
              useFlexGap
              sx={{
                py: 1,
                px: 1,
                borderTop: 1,
                borderColor: "divider",
                // UAT2-10: แถวที่เลือกแล้วเห็นชัด — พื้นเขียวอ่อน + แถบซ้าย + ปุ่ม ✓ เลือกแล้ว
                ...(already ? { bgcolor: "rgba(27,94,55,.08)", boxShadow: "inset 4px 0 0 #1b5e37" } : {}),
              }}
              data-testid="picker-row"
              data-selected={already ? "true" : "false"}
            >
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography component="div" sx={{ fontWeight: 600 }} className="code">
                  {e.display}
                </Typography>
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.25 }}>
                  {e.pendingSerial ? <Chip size="small" color="warning" label="Pending Serial" /> : null}
                  <Chip
                    size="small"
                    variant="outlined"
                    color={e.condition === "NEW" ? "success" : "default"}
                    label={e.conditionLabel}
                    title={e.conditionSource === "DERIVED" ? "อนุมานจากสถานะในคลัง" : "บันทึกไว้ที่ข้อมูลเครื่อง"}
                  />
                  {e.machineType ? <Chip size="small" variant="outlined" label={e.machineType} /> : null}
                  <Chip size="small" variant="outlined" label={e.statusLabel} />
                  {e.holderName ? (
                    <Typography variant="caption" sx={{ alignSelf: "center" }}>
                      ถือครอง: {e.holderName}
                    </Typography>
                  ) : null}
                </Stack>
              </Box>
              {already ? (
                <Chip color="success" icon={<CheckCircleIcon />} label="เลือกแล้ว" data-testid="picker-selected" />
              ) : (
                <Button size="small" variant="contained" disabled={busy} onClick={() => onPick(e)}>
                  {pickLabel}
                </Button>
              )}
            </Stack>
          );
        })}
        {items && total > items.length ? (
          <Typography variant="caption" component="div" sx={{ mt: 1 }}>
            แสดง {items.length} จาก {total} เครื่อง — เลือกรุ่น/สภาพ หรือค้น SN เพื่อให้แคบลง
          </Typography>
        ) : null}
      </Box>
    </Box>
  );
}
