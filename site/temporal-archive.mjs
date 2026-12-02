// P0: ARUN temporal archive. Pure projection; date-only source never upgraded to exact issue time.
export function dayNumber(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('Invalid calendar date');
 const t=Date.parse(s+'T00:00:00Z');
 if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s)throw Error('Invalid calendar date');
 return t/86400000;
}

export function canonical(x){
 if(x===null||typeof x==='boolean'||typeof x==='string')return JSON.stringify(x);
 if(typeof x==='number'&&Number.isFinite(x))return JSON.stringify(x);
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
 if(x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype)return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
 throw Error('Noncanonical value');
}

export function archiveRecords(r){
 if(!r||r.station?.code!=='033401'||!Array.isArray(r.series)||!/^[a-f0-9]{64}$/.test(r.record_hash||'')||!/^[a-f0-9]{64}$/.test(r.file_sha256||'')||!Number.isFinite(Date.parse(r.fetched_at)))throw Error('Invalid river archive');
 const last=dayNumber(r.latest_day),first=dayNumber(r.first_day);
 if(first>last)throw Error('Invalid archive span');
 const by=new Map();
 for(const row of r.series){
   const d=dayNumber(row.date);
   if(d<first||d>last||by.has(row.date)||!(row.level===null||Number.isFinite(row.level))||!Array.isArray(row.forecast))throw Error('Invalid or duplicate bulletin');
   by.set(row.date,row);
 }
 const entries=[];
 for(const row of [...by.values()].sort((a,b)=>a.date.localeCompare(b.date))){
   const issued=dayNumber(row.date),seen=new Set();
   for(const f of [...row.forecast].sort((a,b)=>a.lead-b.lead)){
     if(![1,2,3].includes(f.lead)||dayNumber(f.valid)!==issued+f.lead||seen.has(f.lead))throw Error('Invalid or duplicate forecast');
     seen.add(f.lead);
     if(f.level===null)continue;
     if(!Number.isFinite(f.level))throw Error('Invalid forecast value');
     const actual=by.get(f.valid)?.level??null;
     const forecast={schema:'arun.forecast/1',kind:'point',provider:'DHRW',station:'033401',metric:'river_gauge_height',unit:'m',issue_day:row.date,target_day:f.valid,lead_days:f.lead,estimate:f.level,calendar_zone:'Asia/Phnom_Penh',issue_time:null,data_cutoff:null};
     const observation=actual===null?null:{schema:'arun.observation/1',provider:'DHRW',station:'033401',metric:'river_gauge_height',unit:'m',day:f.valid,value:actual,calendar_zone:'Asia/Phnom_Penh',observed_time:null};
     entries.push({forecast,observation,status:observation?'resolved':dayNumber(f.valid)>last?'pending-in-snapshot':'missing-observation',absolute_error_cm:observation?Math.round(Math.abs(f.level-actual)*10000)/100:null,persistence_error_cm:observation&&Number.isFinite(row.level)?Math.round(Math.abs(row.level-actual)*10000)/100:null});
   }
 }
 return {schema:'arun.temporal-archive/1',trust:'retrospective-source-attributed',source:{url:r.source_url,archive_revision:r.record_hash,file_sha256:r.file_sha256,retrieved_at:r.fetched_at,parser:r.parser,first_day:r.first_day,last_day:r.latest_day,individual_first_seen_at:null,witness:null},entries};
}

export function summarizeArchive(a){
 const rows=a.entries, resolved=rows.filter(x=>x.status==='resolved');
 return {total:rows.length,resolved:resolved.length,pending:rows.filter(x=>x.status==='pending-in-snapshot').length,missing:rows.filter(x=>x.status==='missing-observation').length,by_lead:[1,2,3].map(lead=>{const same=resolved.filter(x=>x.forecast.lead_days===lead&&x.persistence_error_cm!==null);return {lead,n:same.length,forecast_mae_cm:same.length?same.reduce((s,x)=>s+x.absolute_error_cm,0)/same.length:null,persistence_mae_cm:same.length?same.reduce((s,x)=>s+x.persistence_error_cm,0)/same.length:null};})};
}
