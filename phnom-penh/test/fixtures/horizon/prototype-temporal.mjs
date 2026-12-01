// Minimal temporal evidence contract. A local hash is integrity evidence, not trusted timestamping.
export function canonical(v){
 if(v===null||typeof v==='boolean'||typeof v==='string')return JSON.stringify(v);
 if(typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(v&&Object.getPrototypeOf(v)===Object.prototype)return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 throw Error('non-JSON value');
}
function instant(x){if(typeof x!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(x)||!Number.isFinite(Date.parse(x)))throw Error('invalid offset-aware timestamp');return Date.parse(x)}
export function knownAt(records,cutoff){const t=instant(cutoff);return records.filter(r=>instant(r.availableAt)<=t&&instant(r.ingestedAt)<=t)}
export function forecastRecord({issuedAt,targetAt,modelVersion,seed,inputs,prediction,kind='synthetic'}){
 if(instant(targetAt)<=instant(issuedAt))throw Error('target must follow issue');
 if(!['synthetic','forecast'].includes(kind)||typeof modelVersion!=='string'||!modelVersion||!Number.isInteger(seed))throw Error('invalid metadata');
 if(!Array.isArray(inputs)||inputs.some(i=>instant(i.availableAt)>instant(issuedAt)||instant(i.ingestedAt)>instant(issuedAt)))throw Error('future input leakage');
 const rec={schema:'arun.temporal.forecast.v0.1',issuedAt,targetAt,modelVersion,seed,inputs,prediction,kind};canonical(rec);return rec;
}
export async function digest(record){const bytes=new TextEncoder().encode(canonical(record));const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('')}
