// Words for the control-room layout of 7 Dec 2026 (Wai Tun's UX review): five modes, the alert list, the camera grid,
// the status pill, the folding time bar. English, Khmer and Thai; the Khmer and Thai wait for a native reader (ARUN-T03).
import { WORDS } from './words.js';

// stylecheck: allow-start — alerts and warnings are what this mode shows (her word 1 Dec: "see how alerts work, early warning systems")

Object.assign(WORDS.en, {
  mMap: 'Map', mAlerts: 'Alerts', mCams: 'Cameras', mWeather: 'Weather', mSim: 'Simulate', modesA: 'Modes',
  uxMapSub: 'The city now', uxFind: 'Find a place or camera', uxFindNone: 'Nothing by that name.',
  uxHowH: 'How to move',
  uxHowT: 'Drag to move. Pinch to zoom where your fingers are. Twist two fingers to turn. Touch a dot, a name or a building to open it.',
  uxHowTM: 'Drag to move. The wheel zooms where you point. Right-drag to turn. Click a dot, a name or a building to open it.',
  uxTourB: 'Take the tour',
  alSubT: 'What the sensors and forecasts say now', alSubS: 'In the simulated storm',
  alNone: 'No alerts at this time.', alDismiss: 'Dismiss', alHidden: '{n} dismissed · show again',
  alHowH: 'How warnings work',
  alHowT: 'Air sensors report every hour and a weather model forecasts rain. An alert shows when a reading or a forecast passes a set line.',
  camsSub: '{n} corners', camOk: 'OK', camWarn: 'Warned', camAlert: 'Alert', camRain: 'Rain', camAir: 'Bad air', camPhoto: 'Photo',
  camsBack: '‹ All cameras',
  wxSub: 'Measured and forecast', wxRain: 'Rain', wxA: 'Weather',
  pillLive: 'Live · measured', pillSim: 'Simulated', pillRain: 'raining', pillFlood: 'flooding', pillJam: 'traffic jams', pillAir: 'bad air',
  simBand: 'A simulated storm on the real map. The numbers are made up.', backLive: 'Back to live',
  tbOpen: 'Open the time bar', tbClose: 'Close the time bar',
  skip: 'Skip',
  lNames: 'Place names', lBusesZoom: 'Buses (zoom in)', lLang: 'Language',
  sheetA: 'Panel size',
});

Object.assign(WORDS.km, {
  mMap: 'ផែនទី', mAlerts: 'ការព្រមាន', mCams: 'កាមេរ៉ា', mWeather: 'អាកាសធាតុ', mSim: 'ពិសោធន៍', modesA: 'របៀប',
  uxMapSub: 'ទីក្រុងឥឡូវនេះ', uxFind: 'ស្វែងរកទីកន្លែង ឬកាមេរ៉ា', uxFindNone: 'រកមិនឃើញឈ្មោះនេះទេ។',
  uxHowH: 'របៀបផ្លាស់ទី',
  uxHowT: 'អូសដើម្បីផ្លាស់ទី។ ច្បិចដើម្បីពង្រីកត្រង់ម្រាមដៃ។ បង្វិលម្រាមដៃពីរដើម្បីបង្វិល។ ប៉ះចំណុច ឈ្មោះ ឬអគារ ដើម្បីបើក។',
  uxHowTM: 'អូសដើម្បីផ្លាស់ទី។ កង់កណ្ដុរពង្រីកត្រង់កន្លែងដែលអ្នកចង្អុល។ អូសដោយប៊ូតុងស្ដាំដើម្បីបង្វិល។ ចុចចំណុច ឈ្មោះ ឬអគារ ដើម្បីបើក។',
  uxTourB: 'ដើរមើលជាមួយការណែនាំ',
  alSubT: 'អ្វីដែលឧបករណ៍វាស់ និងការព្យាករណ៍បង្ហាញឥឡូវនេះ', alSubS: 'ក្នុងព្យុះក្លែងធ្វើ',
  alNone: 'មិនមានការព្រមាននៅពេលនេះទេ។', alDismiss: 'បិទ', alHidden: 'បានបិទ {n} · បង្ហាញវិញ',
  alHowH: 'របៀបដែលការព្រមានដំណើរការ',
  alHowT: 'ឧបករណ៍វាស់ខ្យល់រាយការណ៍រៀងរាល់ម៉ោង ហើយគំរូអាកាសធាតុព្យាករណ៍ភ្លៀង។ ការព្រមានលេចឡើង ពេលការវាស់ ឬការព្យាករណ៍លើសកម្រិតដែលបានកំណត់។',
  camsSub: 'ផ្លូវបំបែក {n}', camOk: 'ធម្មតា', camWarn: 'បានព្រមាន', camAlert: 'ព្រមាន', camRain: 'ភ្លៀង', camAir: 'ខ្យល់មិនល្អ', camPhoto: 'រូបថត',
  camsBack: '‹ កាមេរ៉ាទាំងអស់',
  wxSub: 'បានវាស់ និងព្យាករណ៍', wxRain: 'ភ្លៀង', wxA: 'អាកាសធាតុ',
  pillLive: 'ផ្ទាល់ · បានវាស់', pillSim: 'ក្លែងធ្វើ', pillRain: 'កំពុងភ្លៀង', pillFlood: 'ទឹកលិច', pillJam: 'ស្ទះចរាចរណ៍', pillAir: 'ខ្យល់មិនល្អ',
  simBand: 'ព្យុះក្លែងធ្វើលើផែនទីពិត។ លេខទាំងនេះត្រូវបានបង្កើតឡើង។', backLive: 'ត្រឡប់ទៅផ្ទាល់',
  tbOpen: 'បើករបារពេលវេលា', tbClose: 'បិទរបារពេលវេលា',
  skip: 'រំលង',
  lNames: 'ឈ្មោះទីកន្លែង', lBusesZoom: 'ឡានក្រុង (ពង្រីកមើល)', lLang: 'ភាសា',
  sheetA: 'ទំហំផ្ទាំង',
});

Object.assign(WORDS.th, {
  mMap: 'แผนที่', mAlerts: 'แจ้งเตือน', mCams: 'กล้อง', mWeather: 'สภาพอากาศ', mSim: 'จำลอง', modesA: 'โหมด',
  uxMapSub: 'เมืองตอนนี้', uxFind: 'ค้นหาสถานที่หรือกล้อง', uxFindNone: 'ไม่พบชื่อนี้',
  uxHowH: 'วิธีเลื่อนดู',
  uxHowT: 'ลากเพื่อเลื่อน บีบเพื่อซูมตรงนิ้ว บิดสองนิ้วเพื่อหมุน แตะจุด ชื่อ หรืออาคารเพื่อเปิด',
  uxHowTM: 'ลากเพื่อเลื่อน ล้อเมาส์ซูมตรงที่ชี้ ลากด้วยปุ่มขวาเพื่อหมุน คลิกจุด ชื่อ หรืออาคารเพื่อเปิด',
  uxTourB: 'ดูทัวร์',
  alSubT: 'สิ่งที่เซ็นเซอร์และการพยากรณ์บอกตอนนี้', alSubS: 'ในพายุจำลอง',
  alNone: 'ตอนนี้ไม่มีการแจ้งเตือน', alDismiss: 'ปิด', alHidden: 'ปิดไว้ {n} · แสดงอีกครั้ง',
  alHowH: 'การแจ้งเตือนทำงานอย่างไร',
  alHowT: 'เซ็นเซอร์วัดอากาศรายงานทุกชั่วโมง และแบบจำลองสภาพอากาศพยากรณ์ฝน การแจ้งเตือนจะขึ้นเมื่อค่าที่วัดหรือค่าพยากรณ์เกินเส้นที่ตั้งไว้',
  camsSub: '{n} ทางแยก', camOk: 'ปกติ', camWarn: 'เตือนแล้ว', camAlert: 'เตือน', camRain: 'ฝนตก', camAir: 'อากาศแย่', camPhoto: 'ภาพถ่าย',
  camsBack: '‹ กล้องทั้งหมด',
  wxSub: 'วัดจริงและพยากรณ์', wxRain: 'ฝน', wxA: 'สภาพอากาศ',
  pillLive: 'สด · วัดจริง', pillSim: 'จำลอง', pillRain: 'ฝนตก', pillFlood: 'น้ำท่วม', pillJam: 'รถติด', pillAir: 'อากาศแย่',
  simBand: 'พายุจำลองบนแผนที่จริง ตัวเลขเป็นค่าสมมติ', backLive: 'กลับไปข้อมูลสด',
  tbOpen: 'เปิดแถบเวลา', tbClose: 'ปิดแถบเวลา',
  skip: 'ข้าม',
  lNames: 'ชื่อสถานที่', lBusesZoom: 'รถเมล์ (ซูมเข้า)', lLang: 'ภาษา',
  sheetA: 'ขนาดแผง',
});
// stylecheck: allow-end
