"use client";

import { useCallback, useEffect, useState } from "react";
import { fmtDate } from "@/lib/date";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, ApiError, request } from "@/lib/api";
import type { Quotation } from "@/lib/types";

import { bahtText } from "@/lib/baht";
import { useLetterhead } from "@/lib/company";
import { DocApprovalNotice, DocLetterhead } from "@/components/DocLetterhead";
import { quotationLineText } from "@/lib/contractQuoApi";
import { baht } from "@/lib/bahtFormat";

/** เอกสารการเงินที่พิมพ์ส่งลูกค้า: จำนวนเงิน 2 ตำแหน่งเสมอ (เช่น 12,345.50) */
const docMoney = (n: number | null | undefined) => baht(n ?? 0);

export default function QuotationDocumentPage() {
  const params = useParams<{ id: string }>();
  const head = useLetterhead();
  const id = params.id;
  const [x, setX] = useState<Quotation | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // QUO-02 / AT-10 — รหัสอะไหล่ใช้ "ลบออก" จากข้อความเท่านั้น เอกสารถึงลูกค้าแสดงชื่ออะไหล่
  const [partCodes, setPartCodes] = useState<Record<string, string>>({});
  // FB-08: ลายเซ็นเซลล์ (แสดงเมื่อยังใช้ได้กับ Revision/ยอดนี้)
  const [salesSig, setSalesSig] = useState<{ image: string; userName: string; signedAt: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const q = await api.getQuotation(id);
      setX(q);
      if (q.salesSignValid) {
        request<{ valid: boolean; image?: string; userName?: string; signedAt?: string }>(`/api/quotations/${encodeURIComponent(id)}/sales-signature`)
          .then((r) => setSalesSig(r.valid && r.image ? { image: r.image, userName: r.userName ?? "", signedAt: r.signedAt ?? "" } : null))
          .catch(() => setSalesSig(null));
      }
      if (q.lines.some((l) => l.partId)) {
        api
          .listParts()
          .then((r) => setPartCodes(Object.fromEntries(r.items.map((p) => [p.id, p.code]))))
          .catch(() => setPartCodes({}));
      }
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (err) return <div className="alert alert-error">{err}</div>;
  if (!x) return <div className="state">กำลังโหลด…</div>;

  return (
    <>
      <div className="doc-toolbar no-print">
        <Link href={`/quotations/${id}`} className="btn">← กลับ</Link>
        <button className="btn btn-primary" onClick={() => window.print()}>พิมพ์ / บันทึก PDF</button>
      </div>

      <div className="doc">
        <DocLetterhead head={head} />

        <h1 className="doc-title">ใบเสนอราคา</h1>

        <div className="doc-row-between">
          <div>เลขที่ {x.quotationNo}</div>
          <div>วันที่ {fmtDate(x.issueDate || "................")}</div>
        </div>

        <table className="doc-kv">
          <tbody>
            <tr><td className="doc-kv-key">เรียน</td><td>{x.customerName}</td></tr>
            {x.customerAddress ? <tr><td className="doc-kv-key">ที่อยู่</td><td>{x.customerAddress}</td></tr> : null}
            {x.customerPhone ? <tr><td className="doc-kv-key">โทร</td><td>{x.customerPhone}</td></tr> : null}
            {x.validUntil ? <tr><td className="doc-kv-key">ยืนราคาถึง</td><td>{x.validUntil}</td></tr> : null}
          </tbody>
        </table>

        <table className="doc-table">
          <thead>
            <tr>
              <th style={{ width: "8%" }}>ลำดับ</th>
              <th>รายการ</th>
              <th style={{ width: "12%", textAlign: "right" }}>จำนวน</th>
              <th style={{ width: "18%", textAlign: "right" }}>ราคา/หน่วย</th>
              <th style={{ width: "20%", textAlign: "right" }}>จำนวนเงิน</th>
            </tr>
          </thead>
          <tbody>
            {x.lines.map((l, i) => (
              <tr key={l.no}>
                <td style={{ textAlign: "center" }}>{l.no}</td>
                <td>
                  {quotationLineText(l, l.partId ? partCodes[l.partId] ?? "" : "")}
                  {l.serial ? <div style={{ fontSize: "0.85em" }}>เครื่อง SN {l.serial}</div> : null}
                </td>
                <td style={{ textAlign: "right" }}>{l.qty}</td>
                <td style={{ textAlign: "right" }}>{docMoney(l.unitPrice)}</td>
                <td style={{ textAlign: "right" }}>{docMoney(x.lineTotals[i] ?? 0)}</td>
              </tr>
            ))}
            {x.discount ? (
              <tr>
                <td colSpan={4} style={{ textAlign: "right" }}>ส่วนลดท้ายบิล</td>
                <td style={{ textAlign: "right" }}>{docMoney(x.discount)}</td>
              </tr>
            ) : null}
            <tr>
              <td colSpan={4} style={{ textAlign: "right" }}>ยอดรวมก่อนภาษี</td>
              <td style={{ textAlign: "right" }}>{docMoney(x.subtotal)}</td>
            </tr>
            <tr>
              <td colSpan={4} style={{ textAlign: "right" }}>ภาษีมูลค่าเพิ่ม {x.vatRate}%</td>
              <td style={{ textAlign: "right" }}>{docMoney(x.vatAmount)}</td>
            </tr>
            <tr>
              <td colSpan={4} style={{ textAlign: "right", fontWeight: 700 }}>ยอดรวมสุทธิ</td>
              <td style={{ textAlign: "right", fontWeight: 700 }}>{docMoney(x.total)}</td>
            </tr>
          </tbody>
        </table>

        <div className="doc-amount-words">({bahtText(x.total)})</div>

        {x.note ? <p className="doc-p"><b>หมายเหตุ:</b> {x.note}</p> : null}
        {/* FB-08: เงื่อนไขการรับประกัน · รูปสินค้า */}
        {x.warrantyTerms ? (
          <div className="doc-p" data-testid="doc-warranty-terms">
            <b>เงื่อนไขการรับประกัน</b>
            <div style={{ whiteSpace: "pre-wrap" }}>{x.warrantyTerms}</div>
          </div>
        ) : null}
        {(x.images ?? []).length ? (
          <div className="doc-images" data-testid="doc-images" style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "8px 0", breakInside: "avoid" }}>
            {(x.images ?? []).map((im) => (
              <figure key={im.id} style={{ margin: 0, width: 150, textAlign: "center" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={im.image} alt={im.caption || "รูปสินค้า"} style={{ width: "100%", height: 110, objectFit: "contain", border: "1px solid #ddd" }} />
                {im.caption ? <figcaption style={{ fontSize: "0.8em" }}>{im.caption}</figcaption> : null}
              </figure>
            ))}
          </div>
        ) : null}

        <div className="doc-signs">
          <div className="doc-sign" data-testid="doc-sales-sign">
            {salesSig ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={salesSig.image} alt={`ลายเซ็น ${salesSig.userName}`} style={{ height: 48, maxWidth: 180, objectFit: "contain", display: "block", margin: "0 auto" }} />
            ) : null}
            <div className="doc-sign-line">ลงชื่อ ........................................</div>
            <div>( {salesSig ? salesSig.userName : x.createdBy || "........................................"} )</div>
            <div>ผู้เสนอราคา{salesSig ? ` · ${fmtDate(salesSig.signedAt.slice(0, 10))}` : ""}</div>
          </div>
          <div className="doc-sign">
            <div className="doc-sign-line">ลงชื่อ ........................................</div>
            <div>( {x.customerName} )</div>
            <div>ผู้อนุมัติ / ลูกค้า</div>
          </div>
        </div>
        <DocApprovalNotice head={head} />
      </div>
    </>
  );
}
