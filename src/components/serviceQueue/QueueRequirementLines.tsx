"use client";

// QA 3/12/69 (เปิดคิวงานติดตั้ง/ส่งเครื่อง): "เครื่องที่ต้องการ" — เซลล์ระบุรุ่น + จำนวน + สภาพ + เครื่องกรอง/PM
//   ไม่ต้องเลือก SN หรือค้นหาเครื่องในคลัง · Admin/สโตร์จัดเครื่องจริงให้หลังเปิดงาน (แท็บ "รอจัดเครื่อง")
//   ยังไม่ทราบรุ่น → ระบุประเภท + จำนวน + ความต้องการ (สถานะ "รอยืนยันรุ่น" — Admin เลือกรุ่นก่อนเปิดงาน)
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid2";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import EquipmentModelFields from "@/components/EquipmentModelFields";
import QueueItemExtras from "@/components/serviceQueue/QueueItemExtras";
import { WomsStatusChip } from "@/components/woms/WomsStatusChip";
import type { MasterRow } from "@/lib/equipmentModelCascade";
import type { QueueItemInput } from "@/lib/serviceQueueApi";
import { MAX_QUEUE_ITEMS, patchGroup, removeGroup, requirementGroups, requirementSummary, setGroupQty } from "@/lib/queueRequirements";
import { tokens as t } from "@/theme/tokens";

const CONDITIONS: { value: "" | "NEW" | "USED" | "DEMO"; label: string }[] = [
  { value: "NEW", label: "ใหม่" },
  { value: "USED", label: "USED" },
  { value: "DEMO", label: "DEMO" },
  { value: "", label: "ไม่ระบุ" },
];

function QtyStepper({ value, onChange, max, label }: { value: number; onChange: (n: number) => void; max: number; label: string }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
      <Box sx={{ display: "inline-flex", alignItems: "center", border: `1px solid ${t.lineStrong}`, borderRadius: "8px", height: 40 }}>
        <IconButton size="small" aria-label={`ลดจำนวน ${label}`} onClick={() => onChange(value - 1)} disabled={value <= 1}>
          <RemoveIcon fontSize="small" />
        </IconButton>
        <Box component="span" aria-live="polite" sx={{ minWidth: 40, textAlign: "center", fontWeight: 700 }} data-testid="req-qty">
          {value}
        </Box>
        <IconButton size="small" aria-label={`เพิ่มจำนวน ${label}`} onClick={() => onChange(value + 1)} disabled={value >= max}>
          <AddIcon fontSize="small" />
        </IconButton>
      </Box>
      <Typography variant="body2" color="text.secondary">
        เครื่อง
      </Typography>
    </Box>
  );
}

export default function QueueRequirementLines({
  items,
  setItems,
  jobType,
  unknownKeys,
  setUnknown,
  machineTypes,
  isHead,
  binRows,
  pairBin,
  error,
  onAdd,
}: {
  items: QueueItemInput[];
  setItems: (fn: (prev: QueueItemInput[]) => QueueItemInput[]) => void;
  jobType: string;
  /** key ของรายการที่ติ๊ก "ยังไม่ทราบรุ่น" (รวมรายการที่มีประเภทแต่ไม่มีรุ่น) */
  unknownKeys: ReadonlySet<string>;
  setUnknown: (key: string, on: boolean) => void;
  machineTypes: string[];
  isHead: (it: QueueItemInput) => boolean;
  binRows: MasterRow[];
  pairBin: (index: number, bin: MasterRow | null) => void;
  error?: (field: string) => string | undefined;
  onAdd: () => void;
}) {
  const groups = requirementGroups(items);
  const sum = requirementSummary(items);
  const room = MAX_QUEUE_ITEMS - items.length;
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }} data-testid="queue-requirements">
      <Alert severity="info" icon={<InfoOutlinedIcon fontSize="inherit" />} data-testid="queue-req-hint">
        ไม่ต้องเลือก SN หรือค้นหาเครื่องในคลัง — ระบุรุ่นและจำนวนที่ต้องการ แล้ว Admin/สโตร์จัดเครื่องให้ · ถ้ารู้ว่าเครื่องไหนมีในคลัง ใส่ไว้ใน “หมายเหตุความต้องการ”
      </Alert>
      {groups.map((g, n) => {
        const i0 = g.indexes[0];
        const first = items[i0];
        const qty = g.indexes.length;
        const unknown = unknownKeys.has(g.key);
        const patch = (p: Partial<QueueItemInput>) => setItems((prev) => patchGroup(prev, g.key, p));
        const pairedBin = first.pairGroup ? items.find((x, j) => j !== i0 && x.pairGroup === first.pairGroup) : undefined;
        return (
          <Paper
            key={g.key}
            id={`queue-item-card-${i0}`}
            variant="outlined"
            sx={{ p: 2, borderRadius: "12px", borderColor: error?.(`items.${i0}`) ? t.danger : t.lineStrong }}
            data-testid="queue-req-line"
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap", mb: 1.5 }}>
              <Box component="span" sx={{ bgcolor: t.ink, color: "#fff", borderRadius: "6px", px: 1.25, py: 0.25, fontSize: 13, fontWeight: 700 }}>
                รายการที่ {n + 1}
              </Box>
              <WomsStatusChip label={unknown ? "รอยืนยันรุ่น" : "รอ Admin จัดเครื่อง"} tone="warning" />
              {first.pairGroup && pairedBin ? <WomsStatusChip label={`คู่หัว-ถัง: ${pairedBin.model || "ถัง"}`} tone="primary" /> : null}
              <Button
                size="small"
                color="error"
                startIcon={<DeleteOutlineIcon />}
                sx={{ ml: "auto" }}
                onClick={() => {
                  setItems((prev) => removeGroup(prev, g.key));
                  setUnknown(g.key, false);
                }}
                aria-label={`ลบรายการที่ ${n + 1}`}
              >
                ลบรายการ
              </Button>
            </Box>
            <FormControlLabel
              sx={{ mb: 1 }}
              control={
                <Checkbox
                  size="small"
                  checked={unknown}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setUnknown(g.key, on);
                    // ไม่ทราบรุ่น = ล้างรุ่น (คงประเภทไว้) · กลับไปเลือกรุ่น = ล้างประเภทที่เลือกไว้ให้เลือกจากรุ่นใหม่
                    patch(on ? { model: "", modelMasterId: "", condition: "" } : { machineType: "", model: "", modelMasterId: "" });
                  }}
                  inputProps={{ "aria-label": `ยังไม่ทราบรุ่น รายการที่ ${n + 1}` }}
                />
              }
              label="ยังไม่ทราบรุ่น"
            />
            {unknown ? (
              <Grid container spacing={1.5} alignItems="flex-start">
                <Grid size={{ xs: 12, sm: 5 }}>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    required
                    label="ประเภทเครื่อง"
                    value={first.machineType ?? ""}
                    onChange={(e) => patch({ machineType: e.target.value })}
                    inputProps={{ "data-testid": `queue-req-${n}-type` }}
                  >
                    {machineTypes.map((m) => (
                      <MenuItem key={m} value={m}>
                        {m}
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 3 }}>
                  <QtyStepper value={qty} max={qty + room} label={`รายการที่ ${n + 1}`} onChange={(q) => setItems((prev) => setGroupQty(prev, g.key, q))} />
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <TextField
                    fullWidth
                    size="small"
                    label="ความต้องการเพิ่มเติม"
                    placeholder="เช่น ขนาดประมาณ 10 คิว"
                    value={first.note ?? ""}
                    onChange={(e) => patch({ note: e.target.value })}
                    helperText="ระบุประเภท จำนวน และความต้องการก่อนได้ — Admin ยืนยันรุ่นก่อนเปิดงาน"
                  />
                </Grid>
              </Grid>
            ) : (
              <Grid container spacing={1.5} alignItems="flex-start">
                <EquipmentModelFields
                  hasCategory={false}
                  categoryFilterOnly
                  modelFirst
                  allowNewModel
                  modelRequired
                  modelCol={{ xs: 12, sm: 6 }}
                  size="small"
                  col={{ xs: 12, sm: 3 }}
                  idPrefix={`queue-item-${i0}`}
                  showPrice={false}
                  labels={{ machineType: "ประเภทเครื่อง", model: "รุ่นที่ต้องการ (พิมพ์ค้นหา)" }}
                  value={{ machineType: first.machineType ?? "", category: "", model: first.model ?? "" }}
                  masterId={first.modelMasterId ?? ""}
                  onChange={(next, master) => patch({ machineType: next.machineType, model: next.model, modelMasterId: master?.id ?? "" })}
                />
                <Grid size={{ xs: 12, sm: 3 }}>
                  <QtyStepper value={qty} max={qty + room} label={`รายการที่ ${n + 1}`} onChange={(q) => setItems((prev) => setGroupQty(prev, g.key, q))} />
                </Grid>
                <Grid size={12}>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: t.slate, display: "block", mb: 0.5 }}>
                    สภาพเครื่องที่ต้องการ
                  </Typography>
                  <ToggleButtonGroup
                    exclusive
                    size="small"
                    value={first.condition ?? ""}
                    onChange={(_e, val) => val !== null && patch({ condition: val })}
                    aria-label={`สภาพเครื่องที่ต้องการ รายการที่ ${n + 1}`}
                  >
                    {CONDITIONS.map((c) => (
                      <ToggleButton key={c.value || "none"} value={c.value} sx={{ px: 2.5 }}>
                        {c.label}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </Grid>
                {qty === 1 && isHead(first) ? (
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <Autocomplete
                      size="small"
                      options={binRows}
                      getOptionLabel={(o) => `${o.model}${o.category ? ` · ${o.category}` : ""}`}
                      isOptionEqualToValue={(a, b) => a.id === b.id}
                      value={pairedBin ? binRows.find((r) => r.id === pairedBin.modelMasterId || r.model === pairedBin.model) ?? null : null}
                      onChange={(_, o) => pairBin(i0, o)}
                      noOptionsText="ไม่มีรุ่นหมวดถังในข้อมูลหลัก"
                      renderInput={(params) => (
                        <TextField {...params} label="ถังที่ใช้คู่กับหัวนี้ (ไม่บังคับ)" helperText="ขายแค่หัว ไม่ต้องเลือก · เลือกแล้วเพิ่มถังเป็นรายการถัดไป" />
                      )}
                    />
                  </Grid>
                ) : null}
                <Grid size={12}>
                  <QueueItemExtras item={first} index={i0} jobType={jobType} onChange={patch} error={error} />
                </Grid>
                <Grid size={12}>
                  <TextField
                    fullWidth
                    size="small"
                    label="หมายเหตุความต้องการ"
                    placeholder="เช่น ลูกค้าต้องการเครื่องขนาดเล็ก วางใต้เคาน์เตอร์ · เครื่อง SN … มีในคลัง"
                    value={first.note ?? ""}
                    onChange={(e) => patch({ note: e.target.value })}
                  />
                </Grid>
              </Grid>
            )}
          </Paper>
        );
      })}
      <Button variant="outlined" startIcon={<AddIcon />} onClick={onAdd} disabled={room <= 0} sx={{ py: 1.25 }} data-testid="queue-add-requirement">
        เพิ่มรายการเครื่องที่ต้องการ
      </Button>
      <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 1, px: 0.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }} data-testid="queue-req-summary">
          รวม {sum.lines} รายการ • {sum.machines} เครื่อง
        </Typography>
        <Typography variant="body2" color="text.secondary">
          รายการนี้เป็นความต้องการ ยังไม่ได้จองเครื่องในคลัง
        </Typography>
      </Box>
    </Box>
  );
}
