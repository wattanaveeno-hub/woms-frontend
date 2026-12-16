"use client";

// 16 ธ.ค. 2569: นำเข้ารุ่นเครื่อง (ข้อมูลหลัก) จาก Excel — ขั้นตอนเดียวกับหน้านำเข้าลูกค้า
import ImportWizard from "@/components/import/ImportWizard";
import { serverImport } from "@/components/import/serverImport";

const H = serverImport({
  unit: "รุ่นเครื่อง",
  path: "/api/equipment-models/import",
  templatePath: "/api/equipment-models/import/template.xlsx",
  templateName: "woms-equipment-models-template.xlsx",
  logsPath: "/api/equipment-models/imports",
});

export default function EquipmentModelsImportPage() {
  return (
    <ImportWizard
      testId="equipment-models-import"
      title="นำเข้ารุ่นเครื่อง"
      subtitle="นำเข้าประเภท หมวดหมู่ และรุ่นเครื่องจากไฟล์ Excel ระบบจะให้ตรวจทุกรายการก่อนบันทึก"
      perm="master:manage"
      back={{ href: "/master/equipment-models", label: "รุ่นเครื่อง" }}
      unit="รุ่นเครื่อง"
      instructions={
        <>ใช้เทมเพลตของระบบ กรอกหนึ่งแถวต่อรุ่น (ประเภท + หมวดหมู่ + รุ่น) · รุ่นที่มีในระบบแล้วจะถูกข้าม · ต้นทุนมาตรฐานยังไม่มีผลจนกว่า Manager อนุมัติ · สูงสุด 1,000 แถวต่อไฟล์</>
      }
      {...H}
    />
  );
}
