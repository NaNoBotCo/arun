// Prototype capture chain. Not a trusted timestamp service. The operator can rewrite
// unanchored history; an independently obtained checkpoint is required to detect this.
import {digest,verifyArchive} from './temporal-receipt.mjs';
const iso=t=>typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(t)&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function captureRecord(previous,envelope,capturedAt){
  const root=envelope?.integrity?.root;
  if(!verifyArchive(envelope,root)||!iso(capturedAt)||Date.parse(capturedAt)<Date.parse(envelope.source.retrieved_at))throw Error('Invalid archive or capture clock');
  if(previous&&(!hex(previous.id)||!Number.isSafeInteger(previous.sequence)||previous.sequence<1||!iso(previous.captured_at)||capturedAt<=previous.captured_at))throw Error('Invalid or nonmonotonic previous capture');
  const body={schema:'arun.capture/1',sequence:previous?previous.sequence+1:1,previous:previous?previous.id:null,archive_root:root,captured_at:capturedAt,clock:'operator-asserted-utc',witness:null};
  return {...body,id:digest(body)};
}
export function verifyCaptures(captures,archives,expectedHead){
  if(!Array.isArray(captures)||!captures.length||!hex(expectedHead)||captures.at(-1)?.id!==expectedHead)return false;
  try{
    let prior=null;
    for(const c of captures){
      const a=archives.get(c.archive_root);
      if(!a)return false;
      const rebuilt=captureRecord(prior,a,c.captured_at);
      if(digest(c)!==digest(rebuilt))return false;
      prior=c;
    }
    return true;
  }catch{return false;}
}
// Eligibility for a future independent witness is not proof that it happened.
// DHRW daily target starts at 00:00 ICT (UTC+07); no invented issue/cutoff clock.
export function firstSeenForecasts(captures,archives,expectedHead){
  if(!verifyCaptures(captures,archives,expectedHead))throw Error('Capture chain does not verify against checkpoint');
  const seen=new Map();
  for(const c of captures){
    const a=archives.get(c.archive_root);
    for(const e of a.entries){
      if(seen.has(e.forecast_id))continue;
      const targetStart=Date.parse(e.forecast.target_day+'T00:00:00+07:00');
      seen.set(e.forecast_id,{forecast_id:e.forecast_id,issue_day:e.forecast.issue_day,target_day:e.forecast.target_day,capture_id:c.id,first_seen_at:c.captured_at,before_target_by_operator_clock:Date.parse(c.captured_at)<targetStart,witness:null});
    }
  }
  return [...seen.values()];
}
