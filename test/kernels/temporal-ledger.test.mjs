import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dayNumber,canonical,archiveRecords,summarizeArchive} from '../../site/temporal-archive.mjs';
import {digest,sealArchive,verifyArchive} from '../../site/temporal-receipt.mjs';
const river=JSON.parse(readFileSync(new URL('../../site/data/city.json',import.meta.url),'utf8')).river;
const fixture={station:{code:'033401'},source_url:'https://example.invalid/',record_hash:'a'.repeat(64),file_sha256:'b'.repeat(64),fetched_at:'2026-10-04T01:00:00Z',parser:'fixture',first_day:'2026-10-01',latest_day:'2026-10-04',series:[
 {date:'2026-10-01',level:5,forecast:[{lead:1,valid:'2026-10-02',level:4.8},{lead:2,valid:'2026-10-03',level:4.7}]},
 {date:'2026-10-02',level:4.9,forecast:[]},
 {date:'2026-10-04',level:4.6,forecast:[{lead:1,valid:'2026-10-05',level:4.5}]}
]};
test('resolved, missing and pending partition',()=>{const a=archiveRecords(fixture),s=summarizeArchive(a);assert.deepEqual([s.total,s.resolved,s.missing,s.pending],[3,1,1,1]);assert.equal(a.entries[0].absolute_error_cm,10);assert.equal(a.entries[0].persistence_error_cm,10);});
test('source dates do not fabricate issue time, cutoff or witness',()=>{const a=archiveRecords(fixture);assert.equal(a.entries[0].forecast.issue_time,null);assert.equal(a.entries[0].forecast.data_cutoff,null);assert.equal(a.source.individual_first_seen_at,null);assert.equal(a.source.witness,null);});
test('invalid dates and duplicate bulletin fail',()=>{assert.throws(()=>dayNumber('2026-02-30'));assert.throws(()=>archiveRecords({...fixture,series:[...fixture.series,fixture.series[0]]}));});
test('forecast lead mismatch and duplicate fail',()=>{const r=structuredClone(fixture);r.series[0].forecast[0].valid='2026-10-03';assert.throws(()=>archiveRecords(r));const q=structuredClone(fixture);q.series[0].forecast.push(q.series[0].forecast[0]);assert.throws(()=>archiveRecords(q));});
test('canonical key order and non-finite rejection',()=>{assert.equal(canonical({z:2,a:1}),'{"a":1,"z":2}');assert.throws(()=>canonical({a:NaN}));});
test('archive order does not affect root',()=>{assert.equal(sealArchive(fixture).integrity.root,sealArchive({...fixture,series:[...fixture.series].reverse()}).integrity.root);});
test('correct observation changes comparison but not original forecast id',()=>{const x=sealArchive(fixture),f=structuredClone(fixture);f.series[1].level=4.7;const y=sealArchive(f);assert.equal(x.entries[0].forecast_id,y.entries[0].forecast_id);assert.notEqual(x.entries[0].observation_id,y.entries[0].observation_id);assert.notEqual(x.entries[0].comparison_id,y.entries[0].comparison_id);});
test('external root required; tampering fails',()=>{const a=sealArchive(fixture),root=a.integrity.root;assert.equal(verifyArchive(a,root),true);assert.equal(verifyArchive(a),false);a.entries[0].forecast.estimate=42;assert.equal(verifyArchive(a,root),false);});
test('known SHA-256 vector',()=>{assert.equal(digest('abc'),'6cc43f858fbb763301637b5af970e2a46b46f461f27e5a0f41e009c59b827b25');});
test('actual archive partitions and seals',()=>{const a=sealArchive(river);assert.equal(a.summary.total,a.summary.resolved+a.summary.missing+a.summary.pending);assert.ok(a.entries.length>0);assert.equal(verifyArchive(a,a.integrity.root),true);});
test('unrelated archive revision changes root but preserves unchanged comparison identity',()=>{const x=sealArchive(fixture),y=sealArchive({...fixture,record_hash:'c'.repeat(64)});assert.notEqual(x.integrity.root,y.integrity.root);assert.equal(x.entries[0].comparison_id,y.entries[0].comparison_id);});
