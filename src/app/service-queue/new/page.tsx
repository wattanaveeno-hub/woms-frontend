"use client";

// เปิดคิวใหม่ (QUEUE 01) — เซลล์เปิดให้ตนเอง · Admin เปิดแทนโดยเลือกเซลล์เจ้าของงาน
// บันทึกแล้วได้เลขคิว (ยังไม่มี JN) และระบบส่งการ์ดคิวเข้ากลุ่มเช็คคิวให้อัตโนมัติ
// D-05: "บันทึกร่าง" (ต้องมีแค่ประเภทงาน) แยกจาก "ส่งคิว" (ต้องครบ + หน้าตรวจทานก่อนยืนยัน)
import { queueJobNameFromQuotation } from "@/lib/textLimit";
import { useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Button from "@mui/material/Button";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { api, ApiError } from "@/lib/api";
import { useToast } from "@/components/Toast";
import { WomsPageHeader, WomsPermissionGate } from "@/components/woms";
import QueueForm, { EMPTY_QUEUE } from "@/components/serviceQueue/QueueForm";
import { sqApi, type QueueFormValues } from "@/lib/serviceQueueApi";
import { queueToFormValues } from "@/lib/serviceQueueRules";
import { WomsLoadingState } from "@/components/woms";
import { PendingSitePhotos, uploadPendingSitePhotos, type PendingPhoto } from "@/components/serviceQueue/QueueSitePhotos";

export default function NewServiceQueuePage() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  // UAT2-08: รูปหน้างาน — อัปโหลดหลังได้เลขคิว
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  // MOM-18: เปิดคิวใหม่จากคิวที่ยกเลิก (?from=<id>) — เติมค่าจากคิวเดิม แก้ได้ทุกช่อง · ส่งเป็นคิวใหม่ (ไม่ผูกรหัสรายการ/รูปเดิม)
  // อ่าน ?from= หลัง mount (หน้าเป็น static — ไม่อ่าน URL ตอน render ฝั่ง server เพื่อไม่ให้ hydration ไม่ตรง)
  const [fromId, setFromId] = useState<string | null>(null);
  const [initial, setInitial] = useState<QueueFormValues | undefined>(undefined);
  const [fromInfo, setFromInfo] = useState<string | null>(null);
  const [fromLoading, setFromLoading] = useState(true);
  // FB-07 (07/12/69): เปิดคิวจากใบเสนอราคาที่ตอบรับแล้ว (?quotationId=) — เติมลูกค้า/สาขา/รุ่นเครื่องที่ขาย · ใบละหนึ่งคิว (backend ตรวจ)
  const [quotationId, setQuotationId] = useState("");
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const qid = sp.get("quotationId") ?? "";
    setQuotationId(qid);
    setFromId(qid ? "" : sp.get("from") ?? "");
    if (!qid) return;
    setFromLoading(true);
    api
      .getQuotation(qid)
      .then(async (q) => {
        // E2E 08/12/69: เติมผู้ติดต่อ/เบอร์/ที่อยู่จากสาขาในใบเสนอราคา (เดิมเซลล์ต้องพิมพ์ซ้ำทั้งที่สาขามีข้อมูลแล้ว)
        const site =
          q.partnerId && q.siteId
            ? await api
                .listCustomerSites(q.partnerId)
                .then((r) => r.items.find((x) => x.id === q.siteId) ?? null)
                .catch(() => null)
            : null;
        const sale = q.lines.filter((l) => l.kind === "MACHINE_SALE");
        const items = sale.flatMap((l, li) =>
          Array.from({ length: Math.max(1, Math.min(50, Math.trunc(Number(l.qty) || 1))) }, () => ({
            machineType: l.machineType ?? "",
            model: l.model ?? "",
            serial: "",
            note: "",
            ...(l.modelMasterId ? { modelMasterId: l.modelMasterId } : {}),
            requestGroup: `${q.quotationNo}-${li + 1}`,
          }))
        );
        setInitial({
          ...EMPTY_QUEUE,
          jobType: sale.length ? "INSTALL_SALE" : "",
          jobName: queueJobNameFromQuotation(q.customerName), // QA-026: ไม่เกินเพดานคิว (200)
          customerId: q.partnerId ?? "",
          siteId: q.siteId ?? "",
          address: q.customerAddress || site?.addressFull || site?.address || "",
          phone: q.customerPhone || site?.phone || "",
          contactName: site?.contactPerson || "",
          note: `อ้างอิงใบเสนอราคา ${q.quotationNo}`,
          items: items.slice(0, 50),
        });
        setFromInfo(`เปิดคิวจากใบเสนอราคา ${q.quotationNo} — เติมลูกค้า สาขา และรุ่นเครื่องที่ขายให้แล้ว ตรวจ/เติมผู้ติดต่อและวันที่ต้องการก่อนส่ง`);
      })
      .catch((e) => setFromInfo(e instanceof ApiError ? `โหลดใบเสนอราคาไม่สำเร็จ — ${e.message}` : "โหลดใบเสนอราคาไม่สำเร็จ"))
      .finally(() => setFromLoading(false));
  }, []);
  useEffect(() => {
    if (fromId === null) return;
    if (!fromId) {
      if (!quotationId) setFromLoading(false);
      return;
    }
    let alive = true;
    sqApi
      .get(fromId)
      .then((r) => {
        if (!alive) return;
        const q = r.queue;
        setInitial(queueToFormValues(q as any, { clone: true }));
        setFromInfo(`เติมข้อมูลจากคิว ${q.queueNo || fromId}${q.status === "CANCELLED" ? " (ยกเลิกแล้ว)" : ""} — ตรวจและแก้ได้ทุกช่องก่อนส่ง · เครื่องจากคลังจะถูกตรวจว่ายังว่างอยู่ตอนส่ง`);
      })
      .catch(() => alive && setFromInfo("โหลดคิวเดิมไม่สำเร็จ — กรอกใหม่ได้ตามปกติ"))
      .finally(() => alive && setFromLoading(false));
    return () => {
      alive = false;
    };
  }, [fromId, quotationId]);
  const afterCreate = async (id: string) => {
    const warn = await uploadPendingSitePhotos(id, photos);
    if (warn) toast.error(warn);
  };

  return (
    <WomsPermissionGate anyOf={["svcqueue:request", "svcqueue:admin"]}>
      <WomsPageHeader
        title="เปิดคิวช่าง"
        subtitle="เซลล์ส่งคำขอ แอดมินจัดช่างและนัดลูกค้าให้ · ช่องที่มี * ต้องครบก่อนส่ง · ยังไม่ต้องมี SN ช่าง หรือวันนัดจริง"
        back={{ href: "/service-queue", label: "คิวช่าง" }}
      />
      {fromInfo ? (
        <Alert severity="info" sx={{ mb: 2 }} data-testid="queue-from-info">
          {fromInfo}
        </Alert>
      ) : null}
      {fromLoading ? (
        <WomsLoadingState rows={4} />
      ) : (
      <QueueForm
        key={initial ? `from-${fromId || quotationId}` : "blank"}
        initial={initial}
        review
        submitLabel="ส่งคำขอคิว"
        busy={busy}
        error={error}
        extraSection={<PendingSitePhotos value={photos} onChange={setPhotos} disabled={busy} />}
        // D-05: บันทึกร่าง — ยังไม่ส่งเข้ากลุ่มเช็คคิว ไม่แจ้ง Admin เห็นเฉพาะผู้สร้าง
        onSaveDraft={async (values) => {
          setBusy(true);
          setError(null);
          try {
            const q = await sqApi.create(values, { draft: true });
            await afterCreate(q.id);
            toast.success("บันทึกร่างแล้ว — กลับมาแก้และส่งคิวได้จากรายการ “ร่างของฉัน”");
            router.push(`/service-queue/${q.id}`);
          } catch (e) {
            setError(e instanceof ApiError ? { field: e.field, message: e.message } : { message: "บันทึกร่างไม่สำเร็จ" });
            setBusy(false);
          }
        }}
        onSubmit={async (values) => {
          setBusy(true);
          setError(null);
          try {
            const q = await sqApi.create(quotationId ? ({ ...values, quotationId } as typeof values) : values);
            await afterCreate(q.id);
            toast.success(`เปิดคิว ${q.queueNo} แล้ว — รอ Admin จัดช่าง`);
            // FB-12: คิวที่อาจซ้ำ (ประเภทงานเดียวกัน ลูกค้า/สาขา/เครื่องเดียวกัน) — ไม่บล็อก แจ้งให้ตรวจ
            const dup = (q as any).possibleDuplicates as string[] | undefined;
            if (dup?.length) toast.error(`คิวนี้อาจซ้ำกับ ${dup.join(", ")} — ตรวจแล้วยกเลิกคิวที่ไม่ต้องใช้`);
            window.dispatchEvent(new Event("woms:queue-changed"));
            router.push(`/service-queue/${q.id}`);
          } catch (e) {
            setError(e instanceof ApiError ? { field: e.field, message: e.message } : { message: "บันทึกไม่สำเร็จ" });
            setBusy(false);
          }
        }}
      />
      )}
    </WomsPermissionGate>
  );
}
