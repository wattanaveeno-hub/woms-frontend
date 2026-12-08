"use client";
// FB-07/08 (Customer Feedback 07/12/2569): ส่วนงานขายของใบเสนอราคา
//   รูปสินค้า (ไม่เกิน 6) · ลายเซ็นอิเล็กทรอนิกส์ของเซลล์ (รับรอง Revision/ยอด ณ เวลาลงนาม) · เปิดคิวจากใบที่ลูกค้าตอบรับ (ใบละหนึ่งคิว)
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { ApiError } from "@/lib/api";
import { contractQuoApi } from "@/lib/contractQuoApi";
import type { Quotation } from "@/lib/types";
import { useAuth } from "@/lib/AuthContext";
import { useSignOff } from "@/components/SignOffDialog";
import { useToast } from "@/components/Toast";
import { bangkokDateTime } from "@/lib/date";

const MAX_BYTES = 1_000_000;

export default function QuotationSalesPanel({ quotation: q, onChanged }: { quotation: Quotation; onChanged: (q: Quotation) => void }) {
  const { has } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const signOff = useSignOff();
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const canEdit = (has("quotations:edit") || has("quotations:create")) && q.status !== "CANCELLED";
  const canQueue = has("svcqueue:request") || has("svcqueue:admin");
  const images = q.images ?? [];
  const hasMachineSale = q.lines.some((l) => l.kind === "MACHINE_SALE");
  const queueOpen = !!q.queueId && !q.queueId.startsWith("CLAIMING:");

  const run = async (fn: () => Promise<Quotation>, ok: string) => {
    setBusy(true);
    try {
      onChanged(await fn());
      toast.success(ok);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "ดำเนินการไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };
  const pick = (f: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return toast.error("ใช้ได้เฉพาะรูป PNG / JPEG / WEBP");
    if (f.size > MAX_BYTES) return toast.error("รูปใหญ่เกิน 1 MB — ย่อรูปก่อนอัปโหลด");
    const r = new FileReader();
    r.onload = () => void run(() => contractQuoApi.addQuotationImage(q.id, String(r.result ?? ""), f.name.replace(/\.[^.]+$/, "").slice(0, 120)), "เพิ่มรูปสินค้าแล้ว");
    r.readAsDataURL(f);
  };
  const sign = async () => {
    const signature = await signOff.sign({
      title: `ลงนามใบเสนอราคา ${q.quotationNo}`,
      summary: (
        <Typography variant="body2">
          Revision {q.revision ?? 1} · ยอดรวม <strong>{(q as any).total?.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</strong> บาท — ถ้าแก้รายการ/ยอดภายหลัง ต้องลงนามใหม่
        </Typography>
      ),
      confirmLabel: "ลงนาม",
    });
    if (!signature) return;
    await run(() => contractQuoApi.salesSignQuotation(q.id, signature), "ลงนามแล้ว");
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, my: 2 }} data-testid="quotation-sales-panel">
      {signOff.element}
      <Typography component="h2" sx={{ fontWeight: 700, mb: 1 }}>
        รูปสินค้า · ลายเซ็นเซลล์ · เปิดคิว
      </Typography>

      {/* FB-07: เปิดคิวจากใบที่ลูกค้าตอบรับ — ข้อมูลลูกค้า/สาขา/รุ่นเครื่องเติมให้ */}
      {queueOpen ? (
        <Alert severity="success" sx={{ mb: 1.5 }} data-testid="quotation-queue-link">
          เปิดคิวจากใบเสนอราคานี้แล้ว: <Link href={`/service-queue/${q.queueId}`} className="code">{q.queueNo || q.queueId}</Link>
        </Alert>
      ) : q.status === "ACCEPTED" && canQueue ? (
        <Alert
          severity="info"
          sx={{ mb: 1.5 }}
          action={
            <Button color="inherit" variant="outlined" onClick={() => router.push(`/service-queue/new?quotationId=${encodeURIComponent(q.id)}`)} data-testid="quotation-open-queue">
              เปิดคิว{hasMachineSale ? "ติดตั้ง/ส่งเครื่อง" : ""}
            </Button>
          }
        >
          ลูกค้าตอบรับแล้ว — เปิดคิวต่อได้เลย ข้อมูลลูกค้า สาขา และรุ่นเครื่องจะเติมให้ (ใบเสนอราคาหนึ่งใบเปิดได้หนึ่งคิว)
        </Alert>
      ) : hasMachineSale && q.status !== "CANCELLED" ? (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          เปิดคิวติดตั้ง/ส่งเครื่องได้หลังลูกค้าตอบรับใบเสนอราคา
        </Typography>
      ) : null}

      {/* FB-08: ลายเซ็นเซลล์ */}
      <Box sx={{ mb: 1.5 }} data-testid="quotation-sales-sign">
        {q.salesSignoff && q.salesSignValid ? (
          <Typography variant="body2">
            ลงนามโดย <strong>{q.salesSignoff.userName}</strong> · {bangkokDateTime(q.salesSignoff.signedAt)} (Revision {q.salesSignoff.revision})
          </Typography>
        ) : q.salesSignoff ? (
          <Alert severity="warning" sx={{ mb: 1 }}>
            ลายเซ็นเดิม (Revision {q.salesSignoff.revision}) ไม่ตรงกับเนื้อหาปัจจุบัน — ลงนามใหม่ก่อนส่งลูกค้า
          </Alert>
        ) : (
          <Typography variant="body2" color="text.secondary">
            ยังไม่มีลายเซ็นเซลล์
          </Typography>
        )}
        {canEdit && !(q.salesSignoff && q.salesSignValid) ? (
          <Button size="small" variant="outlined" disabled={busy} onClick={() => void sign()} sx={{ mt: 0.5 }} data-testid="quotation-sales-sign-btn">
            ลงนามเซลล์
          </Button>
        ) : null}
      </Box>

      {/* FB-08: รูปสินค้า */}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap data-testid="quotation-images">
        {images.map((im) => (
          <Box key={im.id} sx={{ position: "relative", width: 140, border: 1, borderColor: "divider", borderRadius: 1, p: 0.5, bgcolor: "#fff" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={im.image} alt={im.caption || "รูปสินค้า"} style={{ width: "100%", height: 100, objectFit: "contain" }} />
            <Typography variant="caption" sx={{ display: "block", overflowWrap: "anywhere" }}>
              {im.caption}
            </Typography>
            {canEdit ? (
              <IconButton
                size="small"
                aria-label={`ลบรูป ${im.caption}`}
                disabled={busy}
                onClick={() => void run(() => contractQuoApi.removeQuotationImage(q.id, im.id), "ลบรูปแล้ว")}
                sx={{ position: "absolute", top: 2, right: 2, bgcolor: "rgba(255,255,255,.9)" }}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            ) : null}
          </Box>
        ))}
      </Stack>
      {canEdit && images.length < 6 ? (
        <>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} data-testid="quotation-image-file" />
          <Button size="small" disabled={busy} onClick={() => fileRef.current?.click()} sx={{ mt: 1 }}>
            + เพิ่มรูปสินค้า ({images.length}/6)
          </Button>
        </>
      ) : null}
    </Paper>
  );
}
