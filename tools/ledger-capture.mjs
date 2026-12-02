#!/usr/bin/env node
// One local writer. No network, deployment, trusted timestamp or automatic scheduling.
import {readFileSync,writeFileSync,existsSync,mkdirSync,openSync,closeSync,unlinkSync,fsyncSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {sealArchive,verifyArchive} from '../site/temporal-receipt.mjs';
import {captureRecord,verifyCaptures,firstSeenForecasts} from '../site/temporal-capture.mjs';
const [command,dirArg,input]=process.argv.slice(2);
if(!['capture','verify'].includes(command)||!dirArg||!input)throw Error('Usage: node tools/ledger-capture.mjs capture <private-dir> <city.json> | verify <private-dir> <independently-held-head>');
const dir=resolve(dirArg),log=join(dir,'captures.jsonl'),objects=join(dir,'objects'),lock=join(dir,'.lock');
if(command==='capture'){mkdirSync(objects,{recursive:true});}
const load=()=>{
 const lines=existsSync(log)?readFileSync(log,'utf8').split('\n').filter(Boolean).map(JSON.parse):[];
 const archives=new Map();
 for(const c of lines){
  if(!/^[a-f0-9]{64}$/.test(c.archive_root))throw Error('Invalid archive id');
  if(!archives.has(c.archive_root))archives.set(c.archive_root,JSON.parse(readFileSync(join(objects,c.archive_root+'.json'),'utf8')));
 }
 return {lines,archives};
};
if(command==='verify'){
 const {lines,archives}=load();
 if(!verifyCaptures(lines,archives,input))throw Error('Verification failed');
 const forecasts=firstSeenForecasts(lines,archives,input);
 console.log(JSON.stringify({verified_integrity_against_supplied_head:input,captures:lines.length,first_seen:forecasts.length,before_target_by_operator_clock:forecasts.filter(f=>f.before_target_by_operator_clock).length,independent_witness_verified:false},null,2));
}else{
 const fd=openSync(lock,'wx',0o600);
 try{
  const {lines,archives}=load(),prior=lines.at(-1)||null;
  if(prior&&!verifyCaptures(lines,archives,prior.id))throw Error('Existing local chain fails integrity check');
  const inputData=JSON.parse(readFileSync(input,'utf8'));
  const a=sealArchive(inputData.river),root=a.integrity.root,path=join(objects,root+'.json');
  if(prior?.archive_root===root){console.log(JSON.stringify({unchanged:true,head:prior.id,independent_witness_verified:false}));}
  else{
   const record=captureRecord(prior,a,new Date().toISOString());
   if(existsSync(path)){if(!verifyArchive(JSON.parse(readFileSync(path,'utf8')),root))throw Error('Existing content-addressed object fails verification');}
   else{const file=openSync(path,'wx',0o600);try{writeFileSync(file,JSON.stringify(a)+'\n');fsyncSync(file);}finally{closeSync(file);}}
   const out=openSync(log,'a',0o600);try{writeFileSync(out,JSON.stringify(record)+'\n');fsyncSync(out);}finally{closeSync(out);}
   console.log(JSON.stringify({capture:record,independent_witness_verified:false},null,2));
  }
 }finally{closeSync(fd);unlinkSync(lock);}
}
