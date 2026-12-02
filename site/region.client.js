// Regional compute instrument. Counts represent an invented workload, never real customer demand.
import {compare,publicArm} from '../src/kernels/scale.js';
import * as solar from '../src/kernels/e01.js';
import {CITY_POINTS,publicContext,shadowFromSolar} from './discovery.mjs';
const $=id=>document.getElementById(id),root=$('r-region'),L=(en,th,km)=>({en,th,km})[document.documentElement.dataset.lang]||en;
const canvas=$('r-queue'),ctx=canvas.getContext('2d');
let n=3,nodes=8,selected=0,frame=0;
const nf=n=>Number(n).toLocaleString(document.documentElement.dataset.lang||'en');
const proof=document.createElement('div');proof.id='r-shadow-proof';proof.className='r-city';proof.setAttribute('role','group');let proofEpoch=Date.now();
const proofText=document.createElement('div'),proofTitle=document.createElement('strong'),proofNote=document.createElement('p'),proofLink=document.createElement('a');
proofText.append(proofTitle,proofNote);proofLink.href='#p-planet';proof.append(proofText,proofLink);root.querySelector('.r-head').after(proof);
function shadowProof(){
 const city=CITY_POINTS[selected],date=new Date(),day=Math.min(365,solar.dayOfYearUTC(date)),utc=date.getUTCHours()+date.getUTCMinutes()/60+date.getUTCSeconds()/3600;
 proofEpoch=date.getTime();
 const sh=shadowFromSolar(city.lat,solar.declinationDeg(day),solar.localSolarHour(utc,city.lon));
 const fmt=x=>new Intl.NumberFormat(document.documentElement.dataset.lang||'en',{maximumFractionDigits:1}).format(x);
 const name=$('r-city-data').content.children[selected].dataset.name;
 const result=sh.status==='night'?L('Sun below horizon','ดวงอาทิตย์อยู่ใต้ขอบฟ้า','ព្រះអាទិត្យនៅក្រោមជើងមេឃ'):sh.status==='low-sun'?L('Sun too low for a reliable shadow length','ดวงอาทิตย์ต่ำเกินกว่าจะประมาณความยาวเงา','ព្រះអាទិត្យទាបពេកសម្រាប់ប៉ាន់ប្រមាណប្រវែងស្រមោល'):sh.status==='overhead'?L('Shadow nearly zero','เงาเกือบเป็นศูนย์','ស្រមោលជិតសូន្យ'):L('1 m upright object casts ','วัตถุตั้งตรง 1 ม. ให้เงา ','វត្ថុបញ្ឈរ 1 ម៉ែត្រមានស្រមោល ')+fmt(sh.metres)+' m · '+(Math.round(sh.bearing)%360)+'° '+L('from north','จากทิศเหนือ','ពីទិសជើង');
 proofTitle.textContent=name+' · '+result;
 proofNote.textContent=L('Calculated · approximate city centre, direct sun, level ground','คำนวณ · ใจกลางเมืองโดยประมาณ แดดตรง พื้นราบ','គណនា · កណ្ដាលក្រុងប្រហាក់ប្រហែល ពន្លឺផ្ទាល់ ដីរាប')+' · '+date.toISOString().slice(0,16).replace('T',' ')+' UTC';
 proofLink.textContent=L('Move through time','เลื่อนเวลา','ផ្លាស់ទីតាមពេលវេលា')+' →';
}
proofLink.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('arun:public-place',{detail:publicContext(CITY_POINTS[selected].id,proofEpoch)})));

const select=i=>{selected=i;const data=$('r-city-data').content.children[i];$('r-city-name').textContent=data.dataset.name;$('r-city-detail').replaceChildren(...Array.from(data.childNodes).map(x=>x.cloneNode(true)));const a=$('r-city-open');a.hidden=!data.dataset.href;if(data.dataset.href){const u=new URL(data.dataset.href,location.href);u.searchParams.set('lang',document.documentElement.dataset.lang||'en');a.href=u.href;}for(const b of root.querySelectorAll('[data-r-city]'))b.setAttribute('aria-pressed',String(Number(b.dataset.rCity)===i));};
function render(){
 const r=compare(n,nodes),a=r.arms.map(publicArm);$('r-cities-v').textContent=n;$('r-nodes-v').textContent=nodes;
 $('r-one').textContent=nf(a[0].completed)+' / '+nf(a[0].waiting);$('r-many').textContent=nf(a[1].completed)+' / '+nf(a[1].waiting);
 $('r-summary').textContent=L('Same ','คำขอเหมือนกัน ','សំណើដូចគ្នា ')+nf(a[0].arrived)+L(' simulated requests. Shared pool completes ',' คำขอจำลอง กลุ่มร่วมทำเสร็จเพิ่ม ',' សំណើសាកល្បង។ អាងរួមបញ្ចប់បន្ថែម ')+nf(a[1].completed-a[0].completed)+L(' more in 24 h.',' งานใน 24 ชม.',' ក្នុង 24 ម៉ោង។');
 if(!ctx)return;
 const W=720,H=320,x=t=>44+t/24*650,ymax=Math.max(1,...a.flatMap(r=>r.queue.map(p=>p.queued))),y=q=>H-34-q/ymax*252;
 ctx.fillStyle='#0a1926';ctx.fillRect(0,0,W,H);ctx.font='14px system-ui';ctx.lineWidth=1;
 function line(x1,y1,x2,y2,c){ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
 for(let i=0;i<=4;i++){const q=ymax*i/4;line(44,y(q),694,y(q),'#31505d');ctx.fillStyle='#a4c4c8';ctx.fillText(String(Math.round(q)),4,y(q)+5);}
 for(const t of [0,6,12,18,24]){line(x(t),34,x(t),H-34,'#31505d');ctx.fillStyle='#a4c4c8';ctx.fillText(t+'h',x(t)-8,H-12);}
 function trace(queue,c,fill){ctx.beginPath();queue.forEach((p,i)=>i?ctx.lineTo(x(p.t),y(p.queued)):ctx.moveTo(x(p.t),y(p.queued)));if(fill){ctx.lineTo(x(24),y(0));ctx.lineTo(x(0),y(0));ctx.closePath();ctx.fillStyle=fill;ctx.fill();}ctx.beginPath();queue.forEach((p,i)=>i?ctx.lineTo(x(p.t),y(p.queued)):ctx.moveTo(x(p.t),y(p.queued)));ctx.strokeStyle=c;ctx.lineWidth=2.7;ctx.stroke();}
 trace(a[0].queue,'#87b7cd','#6aacc633');trace(a[1].queue,'#f5ce88','#e8b86c22');
}
function schedule(){if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;try{render();}catch(e){$('r-summary').textContent=e.message;}});}
for(const b of root.querySelectorAll('[data-r-city]'))b.onclick=()=>{select(Number(b.dataset.rCity));shadowProof();window.dispatchEvent(new CustomEvent('arun:public-place',{detail:publicContext(CITY_POINTS[selected].id,proofEpoch)}));};
$('r-cities').oninput=e=>{n=Number(e.target.value);schedule();};$('r-nodes').oninput=e=>{nodes=Number(e.target.value);schedule();};
for(const b of root.querySelectorAll('[data-r-discovery]'))b.onclick=()=>{const target=document.querySelector('[data-p-mode="'+b.dataset.rDiscovery+'"]');if(target)target.click();$('p-discovery').scrollIntoView({block:'start',behavior:'auto'});};
$('r-resilience').addEventListener('click',()=>$('x-net-tab').click());
new MutationObserver(()=>{select(selected);shadowProof();schedule();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-lang']});
select(0);shadowProof();render();
setInterval(()=>{if(!document.hidden)shadowProof();},60000);
