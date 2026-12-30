import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import OfferRules from '../app/map/OfferRules';
(globalThis as { React?: typeof React }).React = React;
// No cap on floors: the tile says so and still gives the floors at the base coverage
const o = { ptype: 'land', area_m2: 4780, street_w: 65, zone: 'th1', gx: 'cor_t1' } as unknown as Parameters<typeof OfferRules>[0]['o'];
const html = renderToStaticMarkup(<OfferRules ar o={o} />);
assert.ok(html.includes('بلا حد') && html.includes('9 بنسبة 60%') && html.includes('25,812'));
console.log('offer rules: all checks passed');
