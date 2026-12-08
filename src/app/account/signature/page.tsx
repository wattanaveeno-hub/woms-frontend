"use client";
// FB-01 (Customer Feedback 07/12/2569): ลายเซ็นอิเล็กทรอนิกส์ของฉัน — วาดบนจอ หรืออัปโหลดรูป · ดูตัวอย่าง · ยืนยัน · บันทึก/เปลี่ยน/ลบ
//   เป็น Electronic Signature ภายในระบบ ไม่ใช่ Digital Signature ที่รับรองทางกฎหมาย
//   เอกสารที่ลงนามแล้วเก็บสำเนาลายเซ็นของตัวเอง — เปลี่ยน/ลบลายเซ็นที่นี่ไม่กระทบเอกสารเดิม
import { useEffect, useRef, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import SignaturePad from "@/components/SignaturePad";
import { api, ApiError, type MySignature } from "@/lib/api";
import { useAuth } from "@/lib/AuthContext";
import { useDialog } from "@/components/Dialog";
import { useToast } from "@/components/Toast";
import { bangkokDateTime } from "@/lib/date";
import { WomsPageHeader } from "@/components/woms";

const MAX_BYTES = 300_000;

export default function MySignaturePage() {
  const { user } = useAuth();
  const toast = useToast();
  const dialog = useDialog();
  const [cur, setCur] = useState<MySignature | null>(null);
  const [err, setErr] = useState("");
  const [mode, setMode] = useState<"DRAWN" | "UPLOAD">("DRAWN");
  const [draft, setDraft] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [padKey, setPadKey] = useState(0);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = () =>
    api
      .mySignature()
      .then(setCur)
      .catch((e) => setErr(e instanceof ApiError ? e.message : "โหลดลายเซ็นไม่สำเร็จ"));
  useEffect(() => {
    void load();
  }, []);

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(png|jpeg)$/.test(f.type)) return toast.error("ใช้ได้เฉพาะรูป PNG หรือ JPEG");
    if (f.size > MAX_BYTES) return toast.error("รูปใหญ่เกิน 300 KB — ย่อรูปก่อนอัปโหลด");
    const r = new FileReader();
    r.onload = () => setDraft(String(r.result ?? ""));
    r.readAsDataURL(f);
  };

  const save = async () => {
    if (!draft || !confirm || !cur) return;
    setBusy(true);
    try {
      const r = await api.saveMySignature({ image: draft, source: mode, expectedVersion: cur.version });
      setCur(r);
      setDraft("");
      setConfirm(false);
      setPadKey((k) => k + 1);
      toast.success("บันทึกลายเซ็นแล้ว");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    const ok = await dialog.confirm({ title: "ลบลายเซ็นที่บันทึกไว้?", message: "เอกสารที่ลงนามไปแล้วยังคงลายเซ็นเดิม", confirmLabel: "ลบลายเซ็น", danger: true });
    if (!ok) return;
    setBusy(true);
    try {
      setCur(await api.deleteMySignature());
      toast.success("ลบลายเซ็นแล้ว");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "ลบไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <WomsPageHeader title="ลายเซ็นของฉัน" subtitle={`ลายเซ็นอิเล็กทรอนิกส์ของ ${user?.name ?? "—"} — ใช้ลงนามเอกสารในระบบ (ต้องกดยืนยันทุกครั้งที่ลงนาม)`} />
      {err ? <Alert severity="error">{err}</Alert> : null}
      <Stack spacing={2} sx={{ maxWidth: 720 }}>
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography component="h2" sx={{ fontWeight: 700, mb: 1 }}>
            ลายเซ็นที่ใช้อยู่
          </Typography>
          {cur?.hasSignature && cur.image ? (
            <>
              <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1, bgcolor: "#fff", textAlign: "center" }} data-testid="current-signature">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cur.image} alt="ลายเซ็นที่บันทึกไว้" style={{ maxWidth: "100%", maxHeight: 160 }} />
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                เวอร์ชัน {cur.version} · {cur.source === "UPLOAD" ? "อัปโหลดรูป" : "วาดบนจอ"} · บันทึกเมื่อ {cur.updatedAt ? bangkokDateTime(cur.updatedAt) : "-"}
              </Typography>
              <Button color="error" disabled={busy} onClick={() => void remove()} sx={{ mt: 1 }}>
                ลบลายเซ็น
              </Button>
            </>
          ) : (
            <Typography color="text.secondary" data-testid="no-signature">
              ยังไม่ได้บันทึกลายเซ็น
            </Typography>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography component="h2" sx={{ fontWeight: 700, mb: 1 }}>
            {cur?.hasSignature ? "เปลี่ยนลายเซ็น" : "ตั้งลายเซ็น"}
          </Typography>
          <ToggleButtonGroup
            exclusive
            value={mode}
            onChange={(_e, v) => {
              if (!v) return;
              setMode(v);
              setDraft("");
            }}
            aria-label="วิธีใส่ลายเซ็น"
            sx={{ mb: 1.5 }}
          >
            <ToggleButton value="DRAWN">วาดบนจอ</ToggleButton>
            <ToggleButton value="UPLOAD">อัปโหลดรูป</ToggleButton>
          </ToggleButtonGroup>
          {mode === "DRAWN" ? (
            <SignaturePad key={padKey} onChange={setDraft} hint="เซ็นในกรอบด้านบน" />
          ) : (
            <Box>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => pickFile(e.target.files?.[0])} data-testid="signature-file" />
              <Button variant="outlined" onClick={() => fileRef.current?.click()}>
                เลือกรูปลายเซ็น (PNG/JPEG ไม่เกิน 300 KB)
              </Button>
              {draft ? (
                <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1, mt: 1, bgcolor: "#fff", textAlign: "center" }} data-testid="signature-upload-preview">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={draft} alt="ตัวอย่างลายเซ็นที่อัปโหลด" style={{ maxWidth: "100%", maxHeight: 160 }} />
                </Box>
              ) : null}
            </Box>
          )}
          <FormControlLabel
            sx={{ mt: 1 }}
            control={<Checkbox checked={confirm} onChange={(e) => setConfirm(e.target.checked)} inputProps={{ "data-testid": "signature-confirm" } as any} />}
            label="ข้าพเจ้ายืนยันว่าเป็นลายเซ็นของข้าพเจ้าเอง และใช้ลงนามเอกสารในระบบเมื่อข้าพเจ้ากดยืนยันลงนามเท่านั้น"
          />
          <Box>
            <Button variant="contained" disabled={busy || !draft || !confirm} onClick={() => void save()} data-testid="signature-save">
              บันทึกลายเซ็น
            </Button>
          </Box>
          <Alert severity="info" sx={{ mt: 1.5 }}>
            ลายเซ็นนี้เป็นลายเซ็นอิเล็กทรอนิกส์ภายในระบบ (ไม่ใช่ลายมือชื่อดิจิทัลที่ออกโดยผู้ให้บริการออกใบรับรอง) · ระบบบันทึกผู้ลงนาม เวลา และเอกสารทุกครั้งที่ใช้
            · เปลี่ยนหรือลบภายหลังไม่กระทบเอกสารที่ลงนามไปแล้ว · ผู้อื่นรวมถึง Admin เปิดดูลายเซ็นที่บันทึกไว้ของท่านไม่ได้
          </Alert>
        </Paper>
      </Stack>
    </>
  );
}
