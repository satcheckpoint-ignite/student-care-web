export const verbalTags = new Map([
  [
    "Information and Ideas",
    [
      "Central Ideas and Details",
      "Command of Evidence",
      "Inferences"
    ]
  ],
  [
    "Craft and Structure",
    [
      "Words in Context",
      "Text Structure and Purpose",
      "Cross-Text Connections"
    ]
  ],
  [
    "Expression of Ideas",
    [
      "Rhetorical Synthesis",
      "Transitions"
    ]
  ],
  [
    "Standard English Conventions",
    [
      "Boundaries",
      "Form, Structure, and Sense"
    ]
  ]
]);
export const domains = [...verbalTags.keys()];
export const skills = [...verbalTags.values()].flat();
export const domain = i => domains.findIndex(name => verbalTags.get(name).includes(skills[i]));
export const tips = [
  'สรุปประเด็นหลักก่อนเทียบตัวเลือก','เลือกหลักฐานที่ตรงกับข้อสรุป','อนุมานจากข้อมูลที่โจทย์ให้',
  'ลองแทนคำในประโยคแล้วอ่านอีกครั้ง','ระบุหน้าที่ของแต่ละประโยค','เปรียบเทียบมุมมองของทั้งสองบทอ่าน',
  'เลือกข้อมูลให้ตรงกับจุดประสงค์','ดูความสัมพันธ์ของประโยคก่อนเลือกคำเชื่อม',
  'แยกประโยคหลักก่อนเลือกเครื่องหมายวรรคตอน','ตรวจประธาน กริยา และส่วนขยาย'
];
