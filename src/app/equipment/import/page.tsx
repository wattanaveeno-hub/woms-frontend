"use client";

// 16 ธ.ค. 2569: นำเข้าเครื่องเข้าคลังจาก Excel — ขั้นตอนเดียวกับหน้านำเข้าลูกค้า (เดิมเป็นหน้าต่าง popup ในหน้าคลังเครื่อง)
import ImportWizard from "@/components/import/ImportWizard";
import { serverImport } from "@/components/import/serverImport";

const H = serverImport({
  unit: "เครื่อง",
  path: "/api/equipment/import",
  templatePath: "/api/equipment/import/template.xlsx",
  templateName: "woms-equipment-template.xlsx",
  logsPath: "/api/equipment/imports",
});

export default function EquipmentImportPage() {
  return (
    <ImportWizard
      testId="equipment-import"
      title="นำเข้าเครื่องเข้าคลัง"
      subtitle="นำเข้าเครื่องจากไฟล์ Excel ระบบจะให้ตรวจทุกรายการก่อนบันทึก"
      perm="equipment:create"
      back={{ href: "/equipment", label: "คลังเครื่อง" }}
      unit="เครื่อง"
      instructions={
        <>ใช้เทมเพลตของระบบ กรอกหนึ่งแถวต่อเครื่องหนึ่งเครื่อง · Serial ที่มีในระบบแล้วจะถูกข้าม ไม่แก้ทับ · สูงสุด 2,000 แถวต่อไฟล์ ไฟล์ไม่เกิน 6 MB</>
      }
      {...H}
    />
  );
}
