// Node build/verification only. A digest proves content integrity against a known root,
// not publication time, truth, authenticity, completeness or independent witnessing.
import {createHash} from 'node:crypto';
import {canonical,archiveRecords,summarizeArchive} from './temporal-archive.mjs';
export const digest = value => createHash('sha256').update(canonical(value),'utf8').digest('hex');
export function sealArchive(r){
  const archive=archiveRecords(r);
  const entries=archive.entries.map(e=>{
    // Identity survives unrelated additions to the archive. The enclosing root binds source revision.
    const forecast_id=digest(e.forecast), observation_id=e.observation?digest(e.observation):null;
    return {...e,forecast_id,observation_id,comparison_id:digest({forecast_id,observation_id,status:e.status,absolute_error_cm:e.absolute_error_cm,persistence_error_cm:e.persistence_error_cm})};
  });
  const body={...archive,entries,summary:summarizeArchive(archive)};
  return {...body,integrity:{algorithm:'sha256',canonicalization:'arun-sorted-json/1',root:digest(body),witness:null}};
}
// expectedRoot must come from a separate trusted channel; a root supplied with its own body cannot authenticate it.
export function verifyArchive(envelope,expectedRoot){
  if(!/^[a-f0-9]{64}$/.test(expectedRoot||''))return false;
  try{
    const {integrity,...body}=envelope;
    if(integrity.algorithm!=='sha256'||integrity.canonicalization!=='arun-sorted-json/1'||integrity.witness!==null||integrity.root!==expectedRoot||digest(body)!==expectedRoot)return false;
    return body.entries.every(e=>e.forecast_id===digest(e.forecast)&&e.observation_id===(e.observation?digest(e.observation):null)&&e.comparison_id===digest({forecast_id:e.forecast_id,observation_id:e.observation_id,status:e.status,absolute_error_cm:e.absolute_error_cm,persistence_error_cm:e.persistence_error_cm}));
  }catch{return false;}
}
