import Link from 'next/link';

/** Where a figure comes from, shown as a small line next to it. Keep the wording honest:
 *  moj   = counted directly from Ministry of Justice sale deeds
 *  calc  = calculated by the platform from those deeds (median, share, change)
 *  score = the platform's own scoring method, not official data
 *  asm   = an editable assumption, not data
 *  geo   = district boundaries (National Address data, unofficial copy) */
export type SrcKind = 'moj' | 'calc' | 'score' | 'asm' | 'geo';

const TXT: Record<SrcKind, [string, string]> = {
  moj: ['المصدر: وزارة العدل، صكوك البيع', 'Source: Ministry of Justice sale deeds'],
  calc: ['محسوب من صكوك وزارة العدل', 'Calculated from Ministry of Justice deeds'],
  score: ['منهجية المنصة، وليست بيانات رسمية، مبنية على صكوك وزارة العدل', 'Platform method, not official data; built on Ministry of Justice deeds'],
  asm: ['افتراض قابل للتعديل، وليس بيانات رسمية', 'Editable assumption, not official data'],
  geo: ['حدود الأحياء: بيانات العنوان الوطني (نسخة غير رسمية)', 'District boundaries: National Address data (unofficial copy)'],
};

export default function Src({ k, ar, how, via }: { k: SrcKind; ar: boolean; how?: string; via?: string }) {
  return (
    <Link href="/data" className={`src src-${k}`} title={ar ? 'تفاصيل المصادر' : 'Source details'}>
      <i aria-hidden="true" />{TXT[k][ar ? 0 : 1]}{how ? ` · ${how}` : ''}{via ? ` · ${via}` : ''}
    </Link>
  );
}
