# BLUE ARCHIVE — CHARACTER DATABASE

ชุดข้อมูลที่จัดรูปแบบจากไฟล์ต้นฉบับของผู้ใช้

## ไฟล์หลัก
- `characters.json`: ตัวละครหลัก 141 รายการ
- `review_queue.json`: รายการที่พักไว้ตรวจสอบ ไม่ได้ลบข้อมูลต้นฉบับ
- `asset_manifest.json`: แผนผังการจับคู่ภาพต้นทางและปลายทาง
- `data_quality_report.md`: ผลการตรวจสอบและข้อจำกัด
- `source_original/`: สำเนา Text ต้นฉบับ

## โครงสร้างภาพ
ทุกตัวละครใช้ ID เช่น `STU_001` และเก็บภาพไว้ที่:
- `assets/characters/STU_001/icon.webp`
- `assets/characters/STU_001/portrait.webp`

ค่า `images.icon` และ `images.portrait` ใน JSON เป็น path แบบ relative จากโฟลเดอร์ชุดข้อมูลนี้

## รูปแบบข้อมูลที่สำคัญ
- `name.th`, `name.en`: ชื่อมาตรฐานที่ใช้แสดงผล
- `sourceValues`: ค่าที่อ่านมาจาก Text ต้นฉบับ เพื่อให้ตรวจย้อนหลังได้
- `age.years`, `height.cm`, `year.number`: ค่าตัวเลขสำหรับใช้กับเกม; เป็น `null` หากแปลงไม่ได้แน่ชัด
- `acceptedNames`: ชื่อที่ยอมรับในการตรวจคำตอบ
- `images.sourceFiles`: ชื่อไฟล์ภาพดั้งเดิมใน ZIP

## หมายเหตุ
ระเบียน 101 จากต้นฉบับถูกแยกไปไว้ใน `review_queue.json` เนื่องจากมีความขัดแย้งกับระเบียน 100 และ 105 ต้องยืนยันก่อนนำกลับเข้าฐานข้อมูลหลัก

ข้อมูลในชุดนี้ยังไม่ได้รับการยืนยันข้อเท็จจริงกับแหล่งทางการภายนอก อ่าน `data_quality_report.md` ก่อนใช้งานจริง
