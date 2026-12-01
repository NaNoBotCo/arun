// Synthetic research fixture, not a forecast or operational advice.
// Each scenario is paired across all candidate actions. No population locations.
export const VERSION='horizon-fixture-0.1.0';
export const ACTIONS=Object.freeze([
 {id:'buffer',name:'Increase reserve capacity',duration:5,cost:1200,lossAvoid:9500,serviceGain:70},
 {id:'supplier',name:'Arrange alternative supplier',duration:9,cost:1800,lossAvoid:15000,serviceGain:110},
 {id:'backup',name:'Prepare backup service',duration:3,cost:900,lossAvoid:6000,serviceGain:45},
 {id:'maintenance',name:'Complete preventive maintenance',duration:14,cost:2800,lossAvoid:23000,serviceGain:170},
 {id:'staff',name:'Arrange additional staffing',duration:7,cost:1300,lossAvoid:10500,serviceGain:75}
]);
export function scenarioSet(seed=173,n=240){
 if(!Number.isInteger(seed)||!Number.isInteger(n)||n<1||n>100000)throw Error('invalid seed/count');
 let x=seed>>>0;const rand=()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296};
 return Array.from({length:n},(_,i)=>({id:i,disruptionHour:12+24*rand(),severity:.5+rand(),setupFactor:.8+.4*rand()}));
}
export function evaluate(action,scenarios,start){
 if(!Number.isFinite(start)||start<0||!scenarios.length)throw Error('invalid time or empty scenarios');
 let complete=0,avoided=0,service=0;
 for(const s of scenarios){const ready=start+action.duration*s.setupFactor<=s.disruptionHour;if(ready){complete++;avoided+=action.lossAvoid*s.severity;service+=action.serviceGain*s.severity}}
 const n=scenarios.length;return {id:action.id,success:complete/n,expectedAvoided:avoided/n,net:avoided/n-action.cost,serviceHours:service/n,attemptCost:action.cost};
}
export function snapshot({actions=ACTIONS,scenarios=scenarioSet(),start=0,threshold=.8,budget=3000}={}){
 if(!Number.isFinite(threshold)||threshold<=0||threshold>1||!Number.isFinite(budget)||budget<0)throw Error('invalid threshold/budget');
 const rows=actions.map(a=>({...a,...evaluate(a,scenarios,start),latestStart:latestStart(a,scenarios,threshold),feasible:a.cost<=budget&&evaluate(a,scenarios,start).success>=threshold}));
 return {start,threshold,budget,rows,available:rows.filter(r=>r.feasible).length};
}
// Empirical latest-start quantile; exact boundary, no optimistic interpolation.
export function latestStart(action,scenarios,threshold){
 if(!scenarios.length||!(threshold>0&&threshold<=1))throw Error('invalid scenarios/threshold');
 const deadlines=scenarios.map(s=>s.disruptionHour-action.duration*s.setupFactor).sort((a,b)=>b-a);
 return deadlines[Math.ceil(threshold*deadlines.length)-1];
}
export function compare({actions=ACTIONS,scenarios=scenarioSet(),late=12,lead=6,threshold=.8,budget=3000}={}){
 if(!Number.isFinite(lead)||lead<0||!Number.isFinite(late)||late<0)throw Error('invalid lead/late');
 const early=Math.max(0,late-lead);const base=snapshot({actions,scenarios,start:late,threshold,budget});const alt=snapshot({actions,scenarios,start:early,threshold,budget});
 const choose=s=>s.rows.filter(r=>r.feasible&&r.net>0).sort((a,b)=>b.net-a.net||a.id.localeCompare(b.id))[0]||null;
 const b=choose(base),a=choose(alt);return {early,late,actualLead:late-early,base,alt,baseChoice:b,altChoice:a,incrementalNet:(a?.net??0)-(b?.net??0),additionalOptions:alt.available-base.available,serviceChange:(a?.serviceHours??0)-(b?.serviceHours??0)};
}
