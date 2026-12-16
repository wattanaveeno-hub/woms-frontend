"use client";

import { WomsPermissionGate } from "@/components/woms/WomsPermissionGate";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import type { Partner, QuotationFormValues } from "@/lib/types";
import QuotationForm from "@/components/QuotationForm";
import { useToast } from "@/components/Toast";
import Link from "next/link";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { WomsPageHeader } from "@/components/woms";
import Alert from "@mui/material/Alert";

// FB-06 (07/12/69): ร่างที่ยังไม่บันทึกเก็บในแท็บนี้ (sessionStorage) — ออกไปเพิ่มลูกค้า/รีเฟรชแล้วกลับมาทำต่อได้
const DRAFT_KEY = "woms:quotation-new-draft";
function readDraft(): QuotationFormValues | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    const v = raw ? (JSON.parse(raw) as QuotationFormValues) : null;
    // ฟอร์มว่าง (ยังไม่ได้กรอกอะไร) ไม่นับเป็นร่าง
    // E2E 08/12/69: ช่องข้อความอื่น (เบอร์ ที่อยู่ หมายเหตุ เงื่อนไขรับประกัน) นับเป็นร่างด้วย — เดิมพิมพ์แค่เงื่อนไขรับประกันแล้วกลับมาหาย
    const filled =
      !!v &&
      (!!v.partnerId ||
        [v.customerName, v.customerPhone, v.customerAddress, v.note, v.warrantyTerms].some((x) => !!x?.trim()) ||
        (v.lines ?? []).some((l) => !!l.description?.trim() || !!l.unitPrice));
    return filled ? v : null;
  } catch {
    return null;
  }
}

function NewQuotationPageInner() {
  const router = useRouter();
  const toast = useToast();
  const [partners, setPartners] = useState<Partner[]>([]);
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<{ field?: string; message: string } | null>(null);
  const [draft, setDraft] = useState<{ ready: boolean; values: QuotationFormValues | null; key: number }>({ ready: false, values: null, key: 0 });
  useEffect(() => setDraft({ ready: true, values: readDraft(), key: 1 }), []);
  const saveDraft = useCallback((v: QuotationFormValues) => {
    try {
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(v));
    } catch {
      /* เบราว์เซอร์ไม่ให้เก็บ — ไม่กระทบการบันทึกจริง */
    }
  }, []);

  useEffect(() => {
    // PERF-01: ไม่โหลดลูกค้าทั้งระบบ — ฟอร์มเลือกลูกค้าผ่านช่องค้นหา (CustomerSitePicker ค้นที่เซิร์ฟเวอร์)
  }, []);

  const submit = async (values: QuotationFormValues) => {
    setBusy(true);
    setFieldError(null);
    try {
      const x = await api.createQuotation(values);
      try {
        window.sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      toast.success(`สร้างใบเสนอราคา ${x.quotationNo} แล้ว`);
      router.push(`/quotations/${x.id}`);
    } catch (e) {
      if (e instanceof ApiError) {
        setFieldError({ field: e.field, message: e.message });
        toast.error(e.message);
      } else {
        setFieldError({ message: "บันทึกไม่สำเร็จ" });
        toast.error("บันทึกไม่สำเร็จ");
      }
      setBusy(false);
    }
  };

  return (
    <>
      <WomsPageHeader
        title="สร้างใบเสนอราคา"
        subtitle="ระบบจะออกเลขที่และคำนวณ VAT/ยอดรวมให้อัตโนมัติ"
        back={{ href: "/quotations", label: "ใบเสนอราคา" }}
      />
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        {draft.values ? (
          <Alert
            severity="info"
            sx={{ mb: 2 }}
            data-testid="quo-draft-restored"
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => {
                  try {
                    window.sessionStorage.removeItem(DRAFT_KEY);
                  } catch {
                    /* ignore */
                  }
                  setDraft((d) => ({ ready: true, values: null, key: d.key + 1 }));
                }}
              >
                เริ่มใหม่
              </Button>
            }
          >
            กู้ข้อมูลที่กรอกค้างไว้ (ยังไม่ได้บันทึก) ให้แล้ว
          </Alert>
        ) : null}
        {draft.ready ? (
          <QuotationForm
            key={draft.key}
            partners={partners}
            initial={draft.values ?? undefined}
            submitLabel="สร้างใบเสนอราคา"
            busy={busy}
            fieldError={fieldError}
            onSubmit={submit}
            onChangeValues={saveDraft}
          />
        ) : null}
      </Paper>
    </>
  );
}

// เปิด URL ตรงโดยไม่มีสิทธิ์ → แสดงข้อความแทนฟอร์มที่บันทึกไม่ได้ (backend บังคับสิทธิ์อีกชั้นเสมอ)
export default function NewQuotationPage() {
  return (
    <WomsPermissionGate perm="quotations:create" backHref="/quotations">
      <NewQuotationPageInner />
    </WomsPermissionGate>
  );
}
