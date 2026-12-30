// Street names as the falcon page writes them. The open map (OpenStreetMap) was compared with the names printed on the
// municipality's Local Plan Atlas 1445H, street by street on the larger roads. Where the two differ, the name in use stays and the Atlas's follows in brackets.
const FIX = {
  'شارع الأمير سعود الفيصل': 'شارع الأمير سعود الفيصل (الروضة)',
  'شارع الأمير محمد الفيصل': 'شارع الأمير محمد الفيصل (النهضة)',
  'زيد بن عمرو': 'شارع زيد بن عمرو (المواكب)',
  'طريق مكة القديم': 'طريق مكة المكرمة القديم',
  'طريق المدينة': 'طريق المدينة المنورة',
  'شارع عبدالله سليمان': 'شارع عبدالله السليمان',
  'شارع الامير سلطان': 'طريق الأمير سلطان',
  'الأمير ماجد - السبعين': 'طريق الأمير ماجد (السبعين)', 'الامير ماجد - السبعين': 'طريق الأمير ماجد (السبعين)',
  'شارح حائل': 'شارع حائل', 'شار الذهب': 'شارع الذهب', 'شارح حمزة فتح الله': 'شارع حمزة فتح الله',
  'طريق الملك عبد العزيز': 'طريق الملك عبدالعزيز',
};
/** larger roads the open map names in English only */
const ARABIC = {
  'prince khalid bin abdullah road': 'طريق الأمير خالد بن عبدالله', 'medina road': 'طريق المدينة المنورة',
  'king fahd road': 'طريق الملك فهد', 'sari road': 'طريق صاري', 'prince naif street': 'شارع الأمير نايف', 'corniche road': 'طريق الكورنيش',
  'jeddah-makkah expressway': 'طريق جدة - مكة السريع', 'makkah-jeddah expressway': 'طريق جدة - مكة السريع', 'ali al-murtada st.': 'شارع علي مرتضى', 'zayd bn amro': 'شارع زيد بن عمرو',
  'dhahab street': 'شارع الذهب', 'zahab street': 'شارع الذهب', 'shujaa ibn wahb': 'شارع شجاع بن وهب', 'abdul malik bin marwan': 'شارع عبدالملك بن مروان', 'ibrahim sheaker street': 'شارع إبراهيم شاكر',
};
/** the Arabic name to write: mixed names lose their English half */
export function streetAr(name) {
  let n = (name || '').trim(); if (/[A-Za-z]/.test(n)) { const half = n.replace(/[A-Za-z][A-Za-z.'’-]*/g, ' ').replace(/^[\s,.-]+|[\s,.-]+$/g, '').replace(/\s+/g, ' '); n = /[\u0600-\u06ff]{2}/.test(half) ? half : ARABIC[n.toLowerCase()] ?? n; }
  return FIX[n] ?? n;
}
