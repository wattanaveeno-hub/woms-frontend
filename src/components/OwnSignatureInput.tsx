"use client";
// FB-01 (Customer Feedback 07/12/2569): ช่องลงนามของ "ผู้ใช้เอง" — เซ็นใหม่ หรือใช้ลายเซ็นที่บันทึกไว้
//   ใช้ลายเซ็นที่บันทึกไว้ = ใส่รูปให้ในช่องนี้เท่านั้น ผู้ใช้ยังต้องกดยืนยันลงนามของเอกสารเอง (ไม่ลงนามอัตโนมัติ)
//   ห้ามใช้กับลายเซ็นลูกค้า/บุคคลอื่น — ใช้ SignaturePad ตามเดิม
import { useState } from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import SignaturePad from "@/components/SignaturePad";
import { api, ApiError } from "@/lib/api";

export default function OwnSignatureInput({ onChange, hint }: { onChange: (dataUrl: string) => void; hint?: string }) {
  const [saved, setSaved] = useState<string>("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const loadSaved = async () => {
    setBusy(true);
    setMsg("");
    try {
      const r = await api.mySignature();
      if (!r.hasSignature || !r.image) {
        setMsg("ยังไม่ได้บันทึกลายเซ็น");
        return;
      }
      setSaved(r.image);
      onChange(r.image);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "โหลดลายเซ็นไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      {saved ? (
        <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1, bgcolor: "#fff", textAlign: "center" }} data-testid="own-signature-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={saved} alt="ลายเซ็นที่บันทึกไว้ของท่าน" style={{ maxWidth: "100%", maxHeight: 140 }} />
          <Typography variant="body2" color="text.secondary">ลายเซ็นที่บันทึกไว้ — ตรวจแล้วกดยืนยันลงนามด้านล่าง</Typography>
        </Box>
      ) : (
        <SignaturePad onChange={onChange} hint={hint} />
      )}
      <Stack direction="row" spacing={1} sx={{ mt: 1 }} alignItems="center" flexWrap="wrap" useFlexGap>
        {saved ? (
          <Button
            size="small"
            onClick={() => {
              setSaved("");
              onChange("");
            }}
          >
            เซ็นใหม่แทน
          </Button>
        ) : (
          <Button size="small" variant="outlined" disabled={busy} onClick={() => void loadSaved()} data-testid="use-saved-signature">
            ใช้ลายเซ็นที่บันทึกไว้
          </Button>
        )}
        {msg ? (
          <Typography variant="body2" color="text.secondary">
            {msg} —{" "}
            <Link href="/account/signature" target="_blank">
              ตั้งลายเซ็น
            </Link>
          </Typography>
        ) : null}
      </Stack>
    </Box>
  );
}
