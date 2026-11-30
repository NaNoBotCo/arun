// The exhibits by what they show, for the laboratory's catalogue and the platform pages.
// Ids E01–E21 are the registry's and do not change. Each exhibit has one home topic and may carry more tags.
// Nothing here alters an exhibit's meta, kernel, method or saved-run format: this file is presentation.
//
// q        the plain question a visitor brings, in en / km / th
// level    1 touch and watch · 2 change a few settings · 3 read the method first
// city     where the city page touches the same subject, or null. `same` says whether the city page runs this
//          exhibit's own model. It does not for any of them today: each link is to a subject, not to shared code.
// research true where the exhibit is mathematics with no city use shown

export const TOPICS = [
  { id: 'earth', label: { en: 'Earth, water and sky', km: 'ផែនដី ទឹក និង​មេឃ', th: 'โลก น้ำ และท้องฟ้า' }, lede: { en: 'Sun, rain, air and the ground they fall on.', km: 'ព្រះអាទិត្យ ភ្លៀង ខ្យល់ និង​ដី​ដែល​វា​ធ្លាក់​លើ។', th: 'ดวงอาทิตย์ ฝน อากาศ และพื้นดินที่รองรับ' } },
  { id: 'signals', label: { en: 'Signals and sensing', km: 'សញ្ញា និង​ការ​វាស់', th: 'สัญญาณและการวัด' }, lede: { en: 'What a few sensors can and cannot tell you.', km: 'អ្វី​ដែល​ឧបករណ៍​វាស់​ពីរបី​អាច​ប្រាប់ និង​មិន​អាច​ប្រាប់។', th: 'สิ่งที่เซนเซอร์ไม่กี่ตัวบอกได้และบอกไม่ได้' } },
  { id: 'futures', label: { en: 'Possible futures', km: 'អនាគត​ដែល​អាច​កើត', th: 'อนาคตที่เป็นไปได้' }, lede: { en: 'Many runs of one choice, set side by side.', km: 'ជម្រើស​មួយ រត់​ច្រើន​ដង ដាក់​ទន្ទឹម​គ្នា។', th: 'ทางเลือกเดียว จำลองหลายรอบ วางเทียบกัน' } },
  { id: 'trust', label: { en: 'Trust and resilience', km: 'ទំនុក​ចិត្ត និង​ភាព​ធន់', th: 'ความไว้วางใจและความทนทาน' }, lede: { en: 'Privacy, failure, capacity and sharing.', km: 'ឯកជនភាព ការ​ខូច សមត្ថភាព និង​ការ​ចែក​រំលែក។', th: 'ความเป็นส่วนตัว ความขัดข้อง กำลังการคำนวณ และการแบ่งปัน' } },
  { id: 'curiosities', label: { en: 'Mathematical curiosities', km: 'គណិតវិទ្យា​គួរ​ឲ្យ​ចង់​ដឹង', th: 'คณิตศาสตร์ชวนสงสัย' }, lede: { en: 'Mathematics to play with. Research only: no city use is shown for these.', km: 'គណិតវិទ្យា​សម្រាប់​លេង។ សម្រាប់​ស្រាវជ្រាវ​ប៉ុណ្ណោះ៖ មិន​មាន​ការ​ប្រើ​ក្នុង​ទីក្រុង​បង្ហាញ​សម្រាប់​របស់​ទាំងនេះ​ទេ។', th: 'คณิตศาสตร์ให้ลองเล่น เพื่อการวิจัยเท่านั้น ยังไม่มีการใช้งานกับเมืองแสดงไว้' } },
];

export const EXHIBIT_TOPICS = {
  E01: { topic: 'earth', tags: [], level: 1, q: { en: 'Where is it morning right now?', km: 'ឥឡូវ​នេះ ទី​ណា​ជា​ពេល​ព្រឹក?', th: 'ตอนนี้ที่ไหนเป็นเวลาเช้า' }, city: { subject: 'sun', same: false, note: { en: 'The city page turns building shadows with the same sun geometry, in its own code.', km: 'ទំព័រ​ទីក្រុង​បង្វិល​ស្រមោល​អគារ​ដោយ​ធរណីមាត្រ​ព្រះអាទិត្យ​ដូច​គ្នា ក្នុង​កូដ​របស់​វា​ផ្ទាល់។', th: 'หน้าเมืองหมุนเงาอาคารด้วยเรขาคณิตดวงอาทิตย์แบบเดียวกัน ในโค้ดของตัวเอง' } } },
  E02: { topic: 'earth', tags: ['futures'], level: 2, q: { en: 'Where does the water go when it rains hard?', km: 'ពេល​ភ្លៀង​ខ្លាំង ទឹក​ហូរ​ទៅ​ណា?', th: 'ฝนตกหนักแล้วน้ำไปทางไหน' }, city: { subject: 'flood', same: false, note: { en: 'A fictional valley and a different water model from the city page’s street water.', km: 'ជ្រលង​ភ្នំ​ប្រឌិត និង​គំរូ​ទឹក​ខុស​ពី​ទឹក​ផ្លូវ​របស់​ទំព័រ​ទីក្រុង។', th: 'หุบเขาสมมติ และแบบจำลองน้ำคนละแบบกับน้ำบนถนนในหน้าเมือง' } } },
  E13: { topic: 'earth', tags: ['signals'], level: 2, q: { en: 'How do you map ground you cannot see?', km: 'តើ​គូរ​ផែនទី​ដី​ដែល​មើល​មិន​ឃើញ​ដោយ​របៀប​ណា?', th: 'ทำแผนที่พื้นดินที่มองไม่เห็นได้อย่างไร' }, city: null },
  E14: { topic: 'earth', tags: [], level: 1, q: { en: 'Where does the wind carry smoke?', km: 'ខ្យល់​នាំ​ផ្សែង​ទៅ​ណា?', th: 'ลมพาควันไปทางไหน' }, city: { subject: 'air', same: false, note: { en: 'A made-up wind field. The city page’s 48 hours of air are a separate simulation.', km: 'វាល​ខ្យល់​ប្រឌិត។ ខ្យល់ ៤៨ ម៉ោង​របស់​ទំព័រ​ទីក្រុង​ជា​ការ​ក្លែង​ធ្វើ​ដាច់​ដោយ​ឡែក។', th: 'สนามลมสมมติ อากาศ 48 ชั่วโมงในหน้าเมืองเป็นการจำลองแยกต่างหาก' } } },
  E15: { topic: 'earth', tags: ['signals'], level: 3, q: { en: 'What changed on the ground since last year?', km: 'អ្វី​បាន​ផ្លាស់​ប្ដូរ​លើ​ដី​តាំង​ពី​ឆ្នាំ​មុន?', th: 'พื้นดินเปลี่ยนไปอย่างไรตั้งแต่ปีที่แล้ว' }, city: null },

  E04: { topic: 'signals', tags: ['earth'], level: 2, q: { en: 'Can a few rain gauges fix a wrong forecast?', km: 'តើ​ឧបករណ៍​វាស់​ភ្លៀង​ពីរបី​អាច​កែ​ការ​ព្យាករ​ខុស​បាន​ទេ?', th: 'เครื่องวัดฝนไม่กี่ตัวแก้พยากรณ์ที่ผิดได้ไหม' }, city: { subject: 'station', same: false, note: { en: 'The storm sandbox places gauges on the mapped city with its own forecast code.', km: 'កន្លែង​សាកល្បង​ព្យុះ​ដាក់​ឧបករណ៍​វាស់​លើ​ទីក្រុង​ក្នុង​ផែនទី ដោយ​កូដ​ព្យាករ​របស់​វា​ផ្ទាល់។', th: 'สนามทดลองพายุวางเครื่องวัดบนแผนที่เมือง ด้วยโค้ดพยากรณ์ของตัวเอง' } } },
  E16: { topic: 'signals', tags: ['trust'], level: 3, q: { en: 'Can totals alone show a region slowing down?', km: 'តើ​តួ​លេខ​សរុប​តែ​ឯង​អាច​បង្ហាញ​តំបន់​មួយ​កំពុង​យឺត​បាន​ទេ?', th: 'ยอดรวมอย่างเดียวบอกได้ไหมว่าภูมิภาคกำลังชะลอ' }, city: null },
  E18: { topic: 'signals', tags: ['trust'], level: 2, q: { en: 'What happens when sensors drift and go quiet?', km: 'មាន​អ្វី​កើត​ឡើង​ពេល​ឧបករណ៍​វាស់​ល្អៀង ហើយ​ស្ងាត់?', th: 'เกิดอะไรขึ้นเมื่อเซนเซอร์คลาดเคลื่อนและเงียบไป' }, city: { subject: 'sensor failure', same: false, note: { en: 'Simulated sensors. The city page marks a reading that did not arrive as “No recent data”.', km: 'ឧបករណ៍​វាស់​ក្លែង​ធ្វើ។ ទំព័រ​ទីក្រុង​សម្គាល់​តម្លៃ​ដែល​មិន​បាន​មក​ដល់​ថា «គ្មាន​ទិន្នន័យ​ថ្មី»។', th: 'เซนเซอร์จำลอง หน้าเมืองติดป้ายค่าที่ไม่มาถึงว่า “ไม่มีข้อมูลล่าสุด”' } } },

  E03: { topic: 'futures', tags: [], level: 2, q: { en: 'Is this worth building, across a thousand futures?', km: 'តើ​នេះ​សម​នឹង​សាង​សង់​ទេ ក្នុង​អនាគត​មួយ​ពាន់?', th: 'คุ้มที่จะสร้างไหม เมื่อดูอนาคตพันแบบ' }, city: { subject: 'scenario', same: false, note: { en: 'Fictional money on a fictional valley. The city page’s higher river is a what-if, not a forecast.', km: 'លុយ​ប្រឌិត​លើ​ជ្រលង​ភ្នំ​ប្រឌិត។ ទន្លេ​ខ្ពស់​របស់​ទំព័រ​ទីក្រុង​ជា «ចុះ​បើ» មិន​មែន​ជា​ការ​ព្យាករណ៍​ទេ។', th: 'เงินสมมติบนหุบเขาสมมติ แม่น้ำที่สูงขึ้นในหน้าเมืองเป็น “ถ้าสมมติ” ไม่ใช่พยากรณ์' } } },
  E06: { topic: 'futures', tags: [], level: 3, q: { en: 'Which options does nothing else beat?', km: 'ជម្រើស​ណា​ដែល​គ្មាន​អ្វី​ផ្សេង​ឈ្នះ?', th: 'ตัวเลือกไหนที่ไม่มีอะไรดีกว่าในทุกด้าน' }, city: null },
  E21: { topic: 'futures', tags: [], level: 2, q: { en: 'Which idea comes first when your priorities change?', km: 'គំនិត​ណា​មក​មុន ពេល​អាទិភាព​របស់​អ្នក​ប្ដូរ?', th: 'เมื่อลำดับความสำคัญเปลี่ยน ไอเดียไหนมาก่อน' }, city: null },

  E05: { topic: 'trust', tags: ['signals'], level: 2, q: { en: 'How much can you learn without seeing anyone’s record?', km: 'តើ​អ្នក​អាច​រៀន​បាន​ប៉ុន្មាន ដោយ​មិន​ឃើញ​កំណត់​ត្រា​របស់​នរណា​ម្នាក់?', th: 'เรียนรู้ได้แค่ไหนโดยไม่เห็นข้อมูลของใครเลย' }, city: { subject: 'privacy', same: false, note: { en: 'Synthetic records. The city page’s cameras are drawn sending counts, not pictures; that is a demonstration, not a deployed system.', km: 'កំណត់​ត្រា​សំយោគ។ កាមេរ៉ា​របស់​ទំព័រ​ទីក្រុង​ត្រូវ​បាន​គូរ​ថា​ផ្ញើ​ចំនួន មិន​មែន​រូបភាព​ទេ៖ នេះ​ជា​ការ​បង្ហាញ មិន​មែន​ប្រព័ន្ធ​ដែល​បាន​ដំឡើង​ទេ។', th: 'ข้อมูลสังเคราะห์ กล้องในหน้าเมืองวาดให้ส่งตัวเลข ไม่ใช่ภาพ เป็นการสาธิต ไม่ใช่ระบบที่ติดตั้งแล้ว' } } },
  E17: { topic: 'trust', tags: [], level: 2, q: { en: 'What still works when one facility fails?', km: 'អ្វី​នៅ​តែ​ដំណើរការ ពេល​កន្លែង​មួយ​ខូច?', th: 'เมื่อจุดหนึ่งล่ม อะไรยังทำงานอยู่' }, city: { subject: 'reliability', same: false, note: { en: 'A fictional network. The resilience simulator asks the same question of water, cold rooms, power and links.', km: 'បណ្ដាញ​ប្រឌិត។ កម្មវិធី​ក្លែង​ធ្វើ​ភាព​ធន់​សួរ​សំណួរ​ដូច​គ្នា​អំពី​ទឹក បន្ទប់​ត្រជាក់ អគ្គិសនី និង​តំណ។', th: 'เครือข่ายสมมติ ตัวจำลองความทนทานถามคำถามเดียวกันกับน้ำ ห้องเย็น ไฟฟ้า และการเชื่อมต่อ' } } },
  E19: { topic: 'trust', tags: ['futures'], level: 2, q: { en: 'How long do jobs wait for a machine?', km: 'តើ​ការងារ​រង់ចាំ​ម៉ាស៊ីន​យូរ​ប៉ុណ្ណា?', th: 'งานต้องรอเครื่องนานแค่ไหน' }, city: { subject: 'capacity', same: false, note: { en: 'Machines you describe. The city page’s shared-computing card uses measured laptop speed and arithmetic.', km: 'ម៉ាស៊ីន​ដែល​អ្នក​រៀបរាប់។ កាត​កុំព្យូទ័រ​រួម​របស់​ទំព័រ​ទីក្រុង​ប្រើ​ល្បឿន​កុំព្យូទ័រ​យួរ​ដៃ​ដែល​វាស់​បាន និង​នព្វន្ធ។', th: 'เครื่องที่คุณกำหนดเอง การ์ดการคำนวณร่วมในหน้าเมืองใช้ความเร็วแล็ปท็อปที่วัดได้กับการคำนวณ' } } },
  E20: { topic: 'trust', tags: ['futures'], level: 2, q: { en: 'Who gets the water, the power and the money?', km: 'នរណា​បាន​ទឹក អគ្គិសនី និង​លុយ?', th: 'ใครได้น้ำ ไฟฟ้า และเงิน' }, city: null },
  E07: { topic: 'trust', tags: [], level: 3, destination: 'report', q: { en: 'What does a report built from these runs look like?', km: 'តើ​របាយការណ៍​ដែល​ធ្វើ​ពី​ការ​រត់​ទាំងនេះ​មាន​រូបរាង​យ៉ាង​ណា?', th: 'รายงานที่สร้างจากผลจำลองเหล่านี้หน้าตาเป็นอย่างไร' }, city: null },

  E08: { topic: 'curiosities', tags: [], level: 1, research: true, q: { en: 'How do spots and stripes make themselves?', km: 'តើ​ចំណុច និង​ឆ្នូត​កើត​ឡើង​ដោយ​ខ្លួន​ឯង​យ៉ាង​ណា?', th: 'จุดและลายเกิดขึ้นเองได้อย่างไร' }, city: null },
  E09: { topic: 'curiosities', tags: [], level: 1, research: true, q: { en: 'Why do two near-identical starts drift apart?', km: 'ហេតុ​អ្វី​ការ​ចាប់​ផ្ដើម​ស្ទើរ​តែ​ដូច​គ្នា​ពីរ​រសាត់​ចេញ​ពី​គ្នា?', th: 'ทำไมจุดเริ่มที่แทบเหมือนกันสองจุดจึงแยกจากกัน' }, city: null },
  E10: { topic: 'curiosities', tags: [], level: 1, research: true, q: { en: 'How do many rhythms fall into step?', km: 'តើ​ចង្វាក់​ច្រើន​ចូល​ជំហាន​គ្នា​យ៉ាង​ណា?', th: 'จังหวะมากมายเข้าจังหวะเดียวกันได้อย่างไร' }, city: null },
  E11: { topic: 'curiosities', tags: [], level: 3, research: true, q: { en: 'Can something answer a steady beat at half its rate?', km: 'តើ​អ្វី​មួយ​អាច​ឆ្លើយ​ចង្វាក់​ថេរ​ដោយ​ល្បឿន​ពាក់​កណ្ដាល​បាន​ទេ?', th: 'มีสิ่งใดตอบจังหวะคงที่ด้วยอัตราครึ่งหนึ่งได้ไหม' }, city: null },
  E12: { topic: 'curiosities', tags: [], level: 1, research: true, q: { en: 'Why do sunflower seeds pack so evenly?', km: 'ហេតុ​អ្វី​គ្រាប់​ផ្កា​ឈូករ័ត្ន​រៀប​ស្មើ​យ៉ាង​នេះ?', th: 'ทำไมเมล็ดทานตะวันเรียงตัวได้สม่ำเสมอ' }, city: null },
};

// canonical order inside each topic follows the object above
export function exhibitsByTopic() {
  return TOPICS.map((t) => ({ ...t, ids: Object.keys(EXHIBIT_TOPICS).filter((id) => EXHIBIT_TOPICS[id].topic === t.id) }));
}

export const LEVELS = {
  1: { en: 'Touch and watch', km: 'ប៉ះ ហើយ​មើល', th: 'แตะแล้วดู' },
  2: { en: 'Change a few settings', km: 'ប្ដូរ​ការ​កំណត់​ពីរបី', th: 'ปรับค่าสองสามอย่าง' },
  3: { en: 'Read the method first', km: 'អាន​វិធីសាស្ត្រ​ជា​មុន', th: 'อ่านวิธีการก่อน' },
};

// A check for the tests and the status page: every registry id has exactly one home topic.
export function auditTaxonomy(ids) {
  const problems = [];
  const topicIds = new Set(TOPICS.map((t) => t.id));
  for (const id of ids) {
    const e = EXHIBIT_TOPICS[id];
    if (!e) { problems.push(`${id}: no topic`); continue; }
    if (!topicIds.has(e.topic)) problems.push(`${id}: unknown topic ${e.topic}`);
    for (const g of e.tags) if (!topicIds.has(g)) problems.push(`${id}: unknown tag ${g}`);
    for (const l of ['en', 'km', 'th']) if (!e.q[l]) problems.push(`${id}: question missing in ${l}`);
    if (![1, 2, 3].includes(e.level)) problems.push(`${id}: level must be 1, 2 or 3`);
  }
  for (const id of Object.keys(EXHIBIT_TOPICS)) if (!ids.includes(id)) problems.push(`${id}: in the taxonomy but not in the registry`);
  return problems;
}
