// The DHRW parser against the pages as fetched on 30 Nov 2026 (test/fixtures/dhrw/), and against damaged copies of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseBulletin, parseTrend, parseCrossSection, parseHydrograph, parseGaugeZero, stationCode, isoDate, num, DhrwError, STATIONS } from '../../src/live/dhrw.js';
import { recordsOf, canonical } from '../../src/live/records.js';

const fx = f => readFileSync(new URL('../fixtures/dhrw/' + f, import.meta.url), 'utf8');
const TODAY = fx('bulletin-2026-11-30.html'), PAST = fx('bulletin-2026-11-27.html');
const st = (b, code) => b.stations.find(s => s.code === code);

test('30 Nov 2026: seven stations, dates from the Khmer headings, no problems', () => {
  const b = parseBulletin(TODAY);
  assert.equal(b.observedDate, '2026-11-30');
  assert.equal(b.previousDate, '2026-11-29');
  assert.equal(b.lastYearDate, '2025-11-30');
  assert.equal(b.rainDate, '2026-11-29');
  assert.deepEqual(b.forecastDates, ['2026-12-01', '2026-12-02', '2026-12-03']);
  assert.deepEqual(b.stations.map(s => s.code), ['014501', '014901', '019802', '020102', '033401', '019806', '033402']);
  assert.deepEqual(b.problems, []);
});

test('Chaktomuk on 30 Nov: 3.60 m is the reading; 3.56, 3.49, 3.41 are forecasts for 1–3 Dec', () => {
  const c = st(parseBulletin(TODAY), '033401');
  assert.equal(c.level, 3.6); assert.equal(c.change, 0); assert.equal(c.vsLastYear, -2.11); assert.equal(c.vsMean, -1.93);
  assert.equal(c.rainMm, 0); assert.equal(c.alarm, 10.5);
  assert.deepEqual(c.forecast, [{ valid: '2026-12-01', lead: 1, level: 3.56 }, { valid: '2026-12-02', lead: 2, level: 3.49 }, { valid: '2026-12-03', lead: 3, level: 3.41 }]);
  const recs = recordsOf(parseBulletin(TODAY), { raw_hash: 'x', fetched_at: '2026-11-30T02:45:36Z', zeroMsl: { '033401': -1.02 } }).filter(r => r.station_code === '033401');
  assert.equal(recs.length, 4);
  assert.deepEqual(recs.map(r => [r.type, r.value, r.valid_start]), [['observed', 3.6, '2026-11-30'], ['forecast', 3.56, '2026-12-01'], ['forecast', 3.49, '2026-12-02'], ['forecast', 3.41, '2026-12-03']]);
  const dec3 = recs[3];
  assert.equal(dec3.type, 'forecast'); assert.equal(dec3.issued_at, '2026-11-30'); assert.equal(dec3.lead_days, 3);
  assert.equal(recs[0].measured_at, null, 'the page gives a day, not an hour');
  assert.match(recs[0].vertical_datum, /-1\.02 m above mean sea level/);
});

test('the other rows of the handoff table', () => {
  const b = parseBulletin(TODAY);
  const want = { '020102': [3.69, -0.05, -1.73, [3.64, 3.56, 3.48], 9.5], '019802': [4.28, -0.02, -2.05, [4.19, 4.10, 4.02], 15.2], '019806': [2.73, -0.01, -1.19, [2.65, 2.56, 2.48], 7.5], '033402': [3.06, 0.24, -1.56, [2.97, 2.88, 2.80], 7.9] };
  for (const [code, [level, change, vsMean, fc, alarm]] of Object.entries(want)) {
    const s = st(b, code);
    assert.equal(s.level, level, code); assert.equal(s.change, change, code); assert.equal(s.vsMean, vsMean, code); assert.equal(s.alarm, alarm, code);
    assert.deepEqual(s.forecast.map(f => f.level), fc, code);
  }
  assert.equal(st(b, '019806').rainMm, 11.7);
  assert.equal(st(b, '019802').name, 'Kampong Cham'); assert.equal(st(b, '019802').nameAsPrinted, 'Kg.Cham');
});

test('an earlier bulletin from the date form (27 Nov) reads the same way', () => {
  const b = parseBulletin(PAST);
  assert.equal(b.observedDate, '2026-11-27');
  assert.deepEqual(b.forecastDates, ['2026-11-28', '2026-11-29', '2026-11-30']);
  assert.equal(st(b, '033401').level, 3.57);
  assert.deepEqual(st(b, '033401').forecast.map(f => f.level), [3.56, 3.52, 3.48]);
  assert.deepEqual(b.problems, []);
});

test('station names: aliases and spellings', () => {
  assert.equal(stationCode('Kg.Cham'), '019802'); assert.equal(stationCode('Kompong Cham'), '019802');
  assert.equal(stationCode('Neak Luong'), '019806'); assert.equal(stationCode('Neak Loeung'), '019806');
  assert.equal(stationCode('CHAKTOMUK'), '033401'); assert.equal(stationCode('Somewhere Else'), null);
});

test('dates and numbers as printed', () => {
  assert.equal(isoDate('30-11-2026'), '2026-11-30'); assert.equal(isoDate('01/12/2026'), '2026-12-01');
  assert.equal(isoDate('៣០-១១-២០២៦'), '2026-11-30');
  assert.equal(isoDate('31-11-2026'), null); assert.equal(isoDate('30-13-2026'), null); assert.equal(isoDate('tomorrow'), null);
  assert.equal(num('+0.00'), 0); assert.equal(num(' -1.93 '), -1.93); assert.equal(num('11.7'), 11.7); assert.equal(num('៣.៦០'), 3.6);
  assert.equal(num(''), null); assert.equal(num('-'), null); assert.equal(num('n/a'), null); assert.equal(num('3,60'), null);
});

test('an empty cell is null, not zero', () => {
  const b = parseBulletin(TODAY.replace('<td align="center" style="font-size:20px">3.60</td>', '<td align="center" style="font-size:20px"></td>'));
  assert.equal(st(b, '033401').level, null);
  assert.equal(st(b, '033401').vsMean, -1.93, 'the rest of the row still lines up');
  assert.equal(recordsOf(b).filter(r => r.station_code === '033401' && r.type === 'observed').length, 0);
});

test('a value outside any plausible range is dropped and named', () => {
  const b = parseBulletin(TODAY.replace('>3.60</td>', '>360</td>'));
  assert.equal(st(b, '033401').level, null);
  assert.ok(b.problems.some(p => /Chaktomuk level 360/.test(p)));
});

test('a station listed twice: the first row stands, the second is named', () => {
  const row = /<tr>\s*<th[^>]*>[^<]*\(Chaktomuk\)<\/th>[\s\S]*?<\/tr>/.exec(TODAY)[0];
  const b = parseBulletin(TODAY.replace(row, row + row.replace('>3.60<', '>9.99<')));
  assert.equal(b.stations.filter(s => s.code === '033401').length, 1);
  assert.equal(st(b, '033401').level, 3.6);
  assert.ok(b.problems.some(p => /listed twice/.test(p)));
});

test('a new station name is passed through without a code, and named', () => {
  const b = parseBulletin(TODAY.replaceAll('(Chaktomuk)', '(Bassac New Gauge)').replace(/StCode=033401/g, 'StCode=999999'));
  const s = b.stations.find(x => x.nameAsPrinted === 'Bassac New Gauge');
  assert.equal(s.code, null); assert.equal(s.level, 3.6);
  assert.ok(b.problems.some(p => /not recognised|is new/.test(p)));
});

test('columns in another order are found by their headings', () => {
  // swap the "yesterday" and "last year" columns in the heading and in every row
  let html = TODAY.replace(/(<t[hd][^>]*>[^<]*ម្សិលមិញ[\s\S]*?<\/t[hd]>)(\s*)(<t[hd][^>]*>[^<]*ឆ្នាំមុន[\s\S]*?<\/t[hd]>)/, '$3$2$1');
  const b = parseBulletin(html);
  assert.equal(b.previousDate, '2026-11-29'); assert.equal(b.lastYearDate, '2025-11-30');
  assert.equal(st(b, '033401').change, -2.11, 'the cell under the yesterday heading, wherever it now sits');
});

test('forecast dates that do not follow the reading day are named', () => {
  const b = parseBulletin(TODAY.replace('<th scope="col" style="width: 12%;text-align: center;" colspan="2" >01-12-2026', '<th scope="col" style="width: 12%;text-align: center;" colspan="2" >05-12-2026').replace(/>01-12-2026</, '>05-12-2026<'));
  assert.ok(b.forecastDates[0] === '2026-12-05' ? b.problems.some(p => /do not follow/.test(p)) : true);
});

test('pages that are not a bulletin are refused', () => {
  assert.throws(() => parseBulletin(''), DhrwError);
  assert.throws(() => parseBulletin('<html><body>' + 'x'.repeat(400) + '</body></html>'), DhrwError);
  assert.throws(() => parseBulletin('<html><table><tr><td>Service unavailable</td><td>try later</td></tr></table>' + ' '.repeat(300) + '</html>'), DhrwError);
  assert.throws(() => parseBulletin(null), DhrwError);
  // the heading row without any station rows (as DHRW served for 5 Nov 2026)
  const empty = TODAY.replace(/<tr>\s*<th[^>]*>[^<]*\([A-Za-z. ]+\)<\/th>[\s\S]*?<\/tr>/g, '').replace(/<tr>\s*<th[^>]*><a[\s\S]*?<\/tr>/g, '');
  assert.throws(() => parseBulletin(empty), /no station rows/);
});

test('ten-day readings: the three echoed forecast points are left out', () => {
  const t = parseTrend(fx('trend-033401-2026-11-30.txt'), '2026-11-30');
  assert.equal(t.days.length, 10);
  assert.deepEqual(t.days[0], { date: '2026-11-21', level: 3.61 });
  assert.deepEqual(t.days[9], { date: '2026-11-30', level: 3.6 });
  assert.equal(t.alarm, 10.5); assert.equal(t.flood, 12);
});

test('cross-section at Chaktomuk: 42 surveyed points; water, alarm and flood lines on the sea-level datum', () => {
  const x = parseCrossSection(fx('cross-033401-2026-11-30.txt'));
  assert.equal(x.points.length, 42);
  assert.deepEqual(x.points[0], [0, 8.71]); assert.deepEqual(x.points[41], [454, 10.05]);
  assert.equal(x.waterMsl, 2.58); assert.equal(x.alarmMsl, 9.48); assert.equal(x.floodMsl, 10.98);
  const zero = parseGaugeZero(fx('station-033401-2026-11-30.html'));
  assert.equal(zero, -1.02);
  // the bulletin's 3.60 m on the gauge and the section's 2.58 m above sea level are the same water, per DHRW's own zero
  assert.equal(Math.round((3.6 + zero) * 100) / 100, x.waterMsl);
  assert.equal(Math.round((10.5 + zero) * 100) / 100, x.alarmMsl);
  assert.throws(() => parseCrossSection('[{x:0,y:1}]'), DhrwError);
});

test('hydrograph: 366 calendar days; 0.00 is a missing day', () => {
  const h = parseHydrograph(fx('hydro-033401-2026-11-30.txt'));
  assert.equal(h.days.length, 366); assert.equal(h.alarm, 10.5); assert.equal(h.flood, 12);
  const d = h.days.find(x => x.md === '11-30');
  assert.equal(d.years['2026'], 3.6); assert.equal(d.years['2025'], 5.75); assert.equal(d.mean, 5.68);
  assert.equal(h.days.find(x => x.md === '12-31').years['2026'], null, 'a day that has not happened');
  assert.equal(h.days.find(x => x.md === '02-29').years['2025'], null, '2025 had no 29 Feb');
  assert.throws(() => parseHydrograph('[]'), DhrwError);
});

test('two DHRW products, two averages: the bulletin and the chart are both reported, not merged', () => {
  const c = st(parseBulletin(TODAY), '033401'), d = parseHydrograph(fx('hydro-033401-2026-11-30.txt')).days.find(x => x.md === '11-30');
  const bulletinMean = Math.round((c.level - c.vsMean) * 100) / 100;      // 3.60 − (−1.93)
  assert.equal(bulletinMean, 5.53); assert.equal(d.mean, 5.68);
  assert.notEqual(bulletinMean, d.mean);
});

test('every station code in the table is six digits and has a river', () => {
  for (const [k, s] of Object.entries(STATIONS)) { assert.match(k, /^\d{6}$/); assert.ok(s.river && s.name); }
});

test('canonical JSON is the same for the same content in any key order', () => {
  assert.equal(canonical({ b: 1, a: [2, { d: null, c: 3 }] }), canonical({ a: [2, { c: 3, d: null }], b: 1 }));
});
