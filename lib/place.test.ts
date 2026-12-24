import { inside, inJeddah, looksLikePlace, mapsUrl, metres, parseCoords, pointInUrl, shortAddress, shortInUrl, splLabel, splPoint } from './place';
let bad = 0;
const eq = (n: string, a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('FAIL', n, a, '!=', b); } };
const P = { lat: 21.5433, lng: 39.1728 };
for (const s of ['21.5433, 39.1728', '21.5433,39.1728', '(21.5433, 39.1728)', '21.5433 39.1728', '٢١٫٥٤٣٣، ٣٩٫١٧٢٨']) eq(s, parseCoords(s), P);
{ const d = parseCoords(`21°32'24.0"N 39°10'12.0"E`)!; eq('dms', [d.lat.toFixed(6), d.lng.toFixed(6)], ['21.540000', '39.170000']); }
for (const s of ['الروضة', '500 1000', '21, 39', '8228 12643', '']) eq(`not coords ${s}`, parseCoords(s), null);
const url = (s: string) => { const u = mapsUrl(s); return u && pointInUrl(u); };
for (const s of ['https://www.google.com/maps?q=21.5433,39.1728', 'https://maps.google.com/?q=loc:21.5433,39.1728', 'https://www.google.com/maps/search/21.5433,+39.1728?entry=tts',
  'https://www.google.com/maps/search/?api=1&query=21.5433%2C39.1728', 'موقع الأرض https://www.google.com/maps?q=21.5433,39.1728 شكرا',
  'https://www.google.com/maps/place/X/@21.1,39.9,17z/data=!3m1!4b1!4m6!3m5!8m2!3d21.5433!4d39.1728!16s']) eq(s, url(s), P);
eq('screen centre is not the pin', url('https://www.google.com/maps/@21.5433,39.1728,15z'), null);
for (const s of ['https://evil.com/maps?q=21.5,39.1', 'https://google.com.evil.com/maps', 'https://maps.app.goo.gl.evil.com/x', 'http://169.254.169.254/', 'https://goo.gl/abc', 'https://www.google.com:8080/maps', 'https://www.google.com@evil.com/maps']) eq(`refused ${s}`, mapsUrl(s)?.href ?? null, null);
eq('short link', mapsUrl('maps.app.goo.gl/abc')?.href, 'https://maps.app.goo.gl/abc');
for (const s of ['RAAA2919', 'raaa2919', 'RAAA 2919', 'raaa-٢٩١٩']) eq(s, shortAddress(s), 'RAAA2919');
for (const s of ['RAA2919', 'RAAA29190', 'الروضة']) eq(s, shortAddress(s), null);
eq('code in link', shortInUrl(mapsUrl('https://maps.google.com?q=RAAA2919%D8%8C+2919+x&ftid=0x1')!), 'RAAA2919'); eq('no code', shortInUrl(mapsUrl('https://maps.google.com?q=Mall')!), null);
eq('ad number', looksLikePlace('6995970'), false);
const row = { BuildingNumber: '8228', Street: 'king abdul aziz road', District: 'al amal', City: 'riyadh', PostCode: '12643', AdditionalNumber: '2121', ObjLatLng: '30829 46.71670870 24.65017630' };
eq('longitude first', splPoint(row), { lat: 24.6501763, lng: 46.7167087 });
eq('label', splLabel(row), '8228 king abdul aziz road، al amal، riyadh، 12643-2121');
eq('no position', splPoint({ BuildingNumber: '8080' }), null);
eq('riyadh', inJeddah(splPoint(row)!), false); eq('jeddah', inJeddah(P), true);
eq('1 km', Math.round(metres(P, { lat: P.lat + 0.009, lng: P.lng }) / 10), 100);
const sq = { type: 'Polygon', coordinates: [[[39, 21], [40, 21], [40, 22], [39, 22], [39, 21]], [[39.4, 21.4], [39.6, 21.4], [39.6, 21.6], [39.4, 21.6], [39.4, 21.4]]] };
eq('inside', inside(P, sq), true); eq('hole', inside({ lat: 21.5, lng: 39.5 }, sq), false); eq('outside', inside({ lat: 23, lng: 39.5 }, sq), false);
console.log(bad ? `${bad} failed` : 'place ok');
process.exit(bad ? 1 : 0);
