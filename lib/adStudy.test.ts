import assert from 'node:assert/strict';
import { cell, licenceNo, noPhones, peers, questions, saysMortgage, studyAd, tally, type Context, type StudyAd } from './adStudy';

const ad: StudyAd = { id: 'a', ptype: 'land', title: 'أرض سكنية للبيع في الرويس، جدة', notes: 'شارع 20 م، واجهة شمالية، 25 × 40، قطعة رقم 12', source: 'aqar', price_sar: 2_000_000, area_m2: 1000, district_id: 8, map_district_id: 8, loc_sure: true, seen_at: '2026-12-29', gp: 'i' };
const ctx: Context = { ar: true, ppm: 2000, doubt: false, loc: 'pin', deals: { n: 20, q1: 1800, med: 2000, q3: 2300 }, rules: '4 طوابق', today: '2026-12-30' };
const s = (o: Partial<StudyAd> = {}, c: Partial<Context> = {}) => Object.fromEntries(studyAd({ ...ad, ...o }, { ...ctx, ...c }).map((x) => [x.k, x.s]));

assert.deepEqual(s(), { price: 'ok', area: 'ok', loc: 'ok', rules: 'ask', facts: 'ok', lic: 'none', seen: 'ok' });
// outside the middle half of similar deals needs a question, either way
assert.equal(s({}, { ppm: 2400 }).price, 'ask'); assert.equal(s({}, { ppm: 1700 }).price, 'ask');
assert.equal(s({}, { deals: { n: 3 } }).price, 'none'); assert.equal(s({}, { deals: 'mixed' }).price, 'none');
// a plot behind a main road is read against the other ads there, never against deeds
const land = { b: { n: 3, lo: 1, hi: 1, p25: null, med: null, p75: null, ads: [2000, 1500, 2500].map((ppm, i) => ({ id: 'abc'[i], url: null, ppm, area: 1, seen: null })) } };
assert.deepEqual(peers(land, 'b', 'a'), { n: 2, lo: 1500, hi: 2500 });
assert.equal(peers(land, 'i', 'a'), null);
assert.equal(s({ gp: 'b' }, { land }).price, 'info'); assert.equal(s({ gp: 'b' }, { land, ppm: 2600 }).price, 'ask'); assert.equal(s({ gp: 'm' }, { land }).price, 'none');
assert.equal(s({ map_district_id: 9 }).loc, 'ask'); assert.equal(s({ loc_sure: false }).loc, 'ask'); assert.equal(s({}, { loc: 'district' }).loc, 'none');
assert.equal(s({ seen_at: '2026-12-21' }).seen, 'ask');
assert.equal(licenceNo('رقم ترخيص الإعلان: 7200123456'), '7200123456'); assert.equal(licenceNo('رخصة فال 1200012345'), null);
assert.equal(saysMortgage('العقار مرهون للبنك'), true); assert.equal(saysMortgage('الأرض غير مرهونة'), false);
assert.equal(noPhones('للتواصل 0501234567'), 'للتواصل'); assert.equal(noPhones('السعر 20,000,000'), 'السعر 20,000,000');
assert.equal(cell('=1+1'), `"'=1+1"`); assert.equal(cell('a"b'), '"a""b"');
const x = studyAd(ad, ctx), t = tally(x); assert.ok(t.ok === 5 && t.ask === 1 && t.none === 1); assert.equal(questions(x).length, 2);
