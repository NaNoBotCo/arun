// ARUN planetary portal. Existing, independently tested kernels; no fake live readings.
import {createGlobe} from '../src/viz/globe.js';
import * as solar from '../src/kernels/e01.js';
import * as loom from '../src/kernels/e03.js';
import * as sense from '../src/kernels/e04.js';
import * as garden from '../src/kernels/e12.js';
import * as time from '../src/kernels/e11.js';
import {shadowFromSolar,decodePublicContext} from './discovery.js';
const $=id=>document.getElementById(id), root=$('home');
const seed=20261202, schema='arun-portal/1', G=32;
let archive={series:[]};try{archive=JSON.parse($('p-history-data').textContent);}catch{}const archiveBy=new Map(archive.series.map(x=>[x.d,x.v]));const playable=archive.series.filter(x=>Number.isFinite(x.v)&&x.f.some(y=>Number.isFinite(y.v)&&Number.isFinite(archiveBy.get(y.d))));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const defaults=()=>({schema,mode:'loom',epoch:Date.now(),offset:0,lat:11.56,lon:104.93,viewLat:14,viewLon:105,eff:40,year:30,path:0,noise:5,sensors:[9*G+8,22*G+20],angle:garden.GOLDEN_ANGLE_DEG,petals:0,r:3.52,iteration:180,historyIndex:Math.max(0,playable.length-1),historyDate:playable.at(-1)?.d||'',reveal:0});
const cfg=defaults();
const numeric={epoch:[Date.UTC(2000,0,1),Date.UTC(2100,0,1)],offset:[-24,24],lat:[-90,90],lon:[-180,180],viewLat:[-80,80],viewLon:[-180,180],eff:[0,100],year:[0,30],path:[0,999],noise:[0,30],angle:[0,360],petals:[0,90],r:[2.5,4],iteration:[0,300],historyIndex:[0,Math.max(0,playable.length-1)],reveal:[0,1]};
let frozen=false;
let dateTyping=false; // a half-typed or out-of-range date is left alone until the field is left; the instant does not change
try{const raw=new URL(location.href).searchParams.get('p');if(raw&&raw.length<2200){const p=JSON.parse(raw);if(p.schema===schema){for(const [k,[lo,hi]] of Object.entries(numeric))if(typeof p[k]==='number'&&Number.isFinite(p[k]))cfg[k]=clamp(p[k],lo,hi);for(const k of ['year','path','iteration','eff','noise','petals'])cfg[k]=Math.round(cfg[k]);if(['loom','sense','garden','time','history','planet'].includes(p.mode))cfg.mode=p.mode;if(typeof p.historyDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(p.historyDate)){const i=playable.findIndex(x=>x.d===p.historyDate);if(i>=0){cfg.historyIndex=i;cfg.historyDate=p.historyDate;}else if(p.mode==='history'){cfg.historyDate=p.historyDate;cfg.historyMissing=true;}}if(Array.isArray(p.sensors))cfg.sensors=[...new Set(p.sensors.filter(x=>Number.isInteger(x)&&x>=0&&x<G*G))].slice(0,12);frozen=true;}}}catch{}
const lang=()=>document.documentElement.dataset.lang||'en';
const L=(en,th,km)=>({en,th,km})[lang()]||en;
const fmt=(x,n=1)=>Number(x).toLocaleString(lang(),{maximumFractionDigits:n,minimumFractionDigits:n});
const usd=x=>new Intl.NumberFormat('en',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(x);
let globe=null, drawReq=0, globeActive=true;
const el=$('p-globe'), sky=el.parentElement;
function placeMarker(){
 const w=el.clientWidth,h=el.clientHeight,rad=Math.min(w,h)*.46, d=Math.PI/180;
 const a=cfg.lat*d, b=(cfg.lon-cfg.viewLon)*d, c=cfg.viewLat*d;
 const x=Math.cos(a)*Math.sin(b), y=Math.sin(a)*Math.cos(c)-Math.cos(a)*Math.cos(b)*Math.sin(c), z=Math.sin(a)*Math.sin(c)+Math.cos(a)*Math.cos(b)*Math.cos(c);
 const m=$('p-marker');m.hidden=z<=0||!globe;if(!m.hidden){m.style.left=(w/2+x*rad)+'px';m.style.top=(h/2-y*rad)+'px';}
 const region=$('p-region'),ra=12.5*d,rb=(105-cfg.viewLon)*d,rx=Math.cos(ra)*Math.sin(rb),ry=Math.sin(ra)*Math.cos(c)-Math.cos(ra)*Math.cos(rb)*Math.sin(c),rz=Math.sin(ra)*Math.sin(c)+Math.cos(ra)*Math.cos(rb)*Math.cos(c);region.hidden=rz<.1||!globe;region.style.left=clamp(w/2+rx*rad,0,Math.max(0,w-98))+'px';region.style.top=(h/2-ry*rad)+'px';
}
function planet(){
 const date=new Date(cfg.epoch+cfg.offset*3600000),day=Math.min(365,solar.dayOfYearUTC(date)),u=date.getUTCHours()+date.getUTCMinutes()/60+date.getUTCSeconds()/3600;
 if(globe){globe.setView(cfg.viewLon,cfg.viewLat);globe.setTime(day,u);globe.setMarker({lat:cfg.lat,lon:cfg.lon});if(globeActive)globe.draw();placeMarker();}
 const elevation=solar.sunElevationDeg(cfg.lat,cfg.lon,day,u), hrs=solar.daylightHours(cfg.lat,day),flux=solar.toaFlux(cfg.lat,day,solar.localSolarHour(u,cfg.lon));
 $('p-daylight').textContent=fmt(hrs)+' h';$('p-elevation').textContent=fmt(elevation)+'°';$('p-flux').textContent=fmt(flux,0)+' W/m²';
 const iso=date.toISOString(),picker=$('p-date');
 if(!dateTyping&&picker.value!==iso.slice(0,10))picker.value=iso.slice(0,10);
 picker.setAttribute('aria-label',L('Date (UTC)','วันที่ (UTC)','កាលបរិច្ឆេទ (UTC)'));
 $('p-clock').textContent=iso.slice(11,16)+' UTC';
 $('p-offset').textContent=cfg.offset===0?(frozen?L('Saved instant','เวลาที่บันทึก','ពេលបានរក្សាទុក'):L('Now','ตอนนี้','ឥឡូវនេះ')):(cfg.offset>0?'+':'')+fmt(cfg.offset,2)+' h';
 $('p-coords').textContent=fmt(Math.abs(cfg.lat),2)+'° '+(cfg.lat>=0?'N':'S')+' · '+fmt(Math.abs(cfg.lon),2)+'° '+(cfg.lon>=0?'E':'W');
 const sh=shadowFromSolar(cfg.lat,solar.declinationDeg(day),solar.localSolarHour(u,cfg.lon));
 const result=sh.status==='night'?L('Sun below horizon','ดวงอาทิตย์อยู่ใต้ขอบฟ้า','ព្រះអាទិត្យនៅក្រោមជើងមេឃ'):sh.status==='low-sun'?L('Sun too low for a reliable length','ดวงอาทิตย์ต่ำเกินกว่าจะประมาณความยาว','ព្រះអាទិត្យទាបពេកសម្រាប់ប៉ាន់ប្រមាណប្រវែង'):sh.status==='overhead'?L('Shadow nearly zero','เงาเกือบเป็นศูนย์','ស្រមោលជិតសូន្យ'):L('1 m upright object: ','วัตถุตั้งตรง 1 ม.: ','វត្ថុបញ្ឈរ 1 ម៉ែត្រ៖ ')+fmt(sh.metres,1)+' m · '+fmt((Math.round(sh.bearing)%360),0)+'° '+L('from north','จากทิศเหนือ','ពីទិសជើង');
 $('p-place').textContent=result+' · '+L('Approximate solar geometry, level ground and direct sun; not a weather forecast.','คำนวณจากตำแหน่งดวงอาทิตย์โดยประมาณ พื้นราบและแดดตรง ไม่ใช่พยากรณ์อากาศ','ធរណីមាត្រព្រះអាទិត្យប្រហាក់ប្រហែល ដីរាប និងពន្លឺផ្ទាល់ មិនមែនការព្យាករណ៍អាកាសធាតុ។');
}
function schedulePlanet(){if(!drawReq)drawReq=requestAnimationFrame(()=>{drawReq=0;planet();});}
window.addEventListener('arun:public-place',e=>{const place=decodePublicContext(e.detail);if(!place)return;Object.assign(cfg,{lat:place.lat,lon:place.lon,viewLat:place.lat,viewLon:place.lon,epoch:place.epoch,offset:0});frozen=true;$('p-time').value=0;schedulePlanet();});
try{
 globe=createGlobe(el,{lon0:cfg.viewLon,lat0:cfg.viewLat,spinDegPerSec:0,streamlines:false,particles:0,quality:.85,maxRes:640,scale:1});
 requestAnimationFrame(()=>{if(globe){globe.draw();$('p-loading').hidden=true;}});
 new ResizeObserver(()=>schedulePlanet()).observe(el);
 new IntersectionObserver(es=>{globeActive=es[0].isIntersecting;if(globeActive)schedulePlanet();}).observe(el);
}catch(e){$('p-loading').querySelector('.p-loadtext').textContent=L('Globe unavailable. Solar calculations still work.','ไม่สามารถแสดงโลก แต่ยังคำนวณแสงได้','មិនអាចបង្ហាញផែនដី ប៉ុន្តែអាចគណនាពន្លឺបាន។');console.warn(e);}
$('p-time').value=cfg.offset;
$('p-time').addEventListener('input',e=>{dateTyping=false;const proposed=Number(e.target.value);const lo=(Date.UTC(2000,0,1)-cfg.epoch)/3600000,hi=(Date.UTC(2099,11,31,23,59,59,999)-cfg.epoch)/3600000;cfg.offset=clamp(proposed,lo,hi);e.target.value=cfg.offset;schedulePlanet();});
$('p-date').addEventListener('change',e=>{
 const picker=e.target,old=new Date(cfg.epoch+cfg.offset*3600000).toISOString(),d=picker.value;
 const next=Date.parse(d+'T'+old.slice(11));
 if(!picker.validity.valid||!Number.isFinite(next)||new Date(next).toISOString().slice(0,10)!==d||next<Date.UTC(2000,0,1)||next>=Date.UTC(2100,0,1)){dateTyping=true;return;}
 dateTyping=false;cfg.epoch=next;cfg.offset=0;frozen=true;$('p-time').value=0;schedulePlanet();
});
$('p-date').addEventListener('blur',()=>{dateTyping=false;schedulePlanet();});
$('p-now').onclick=()=>{frozen=false;cfg.epoch=Date.now();cfg.offset=0;$('p-time').value=0;schedulePlanet();};
$('p-region').onclick=()=>{$('p-worlds').scrollIntoView({block:'start',behavior:'auto'});};
$('p-asia').onclick=()=>{Object.assign(cfg,{lat:11.56,lon:104.93,viewLat:14,viewLon:105});schedulePlanet();};
function rotate(dx,dy=0){cfg.viewLon=solar.wrapLon(cfg.viewLon+dx);cfg.viewLat=clamp(cfg.viewLat+dy,-80,80);schedulePlanet();}
$('p-left').onclick=()=>rotate(-15);$('p-right').onclick=()=>rotate(15);
let drag=null;
el.addEventListener('pointerdown',e=>{if(!globe||!e.isPrimary||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,lon:cfg.viewLon,lat:cfg.viewLat,moved:false};try{el.setPointerCapture(e.pointerId);}catch{}});
el.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.moved=true;if(drag.moved){const scale=150/Math.max(150,el.clientWidth);cfg.viewLon=solar.wrapLon(drag.lon-dx*scale);cfg.viewLat=clamp(drag.lat+dy*scale,-80,80);schedulePlanet();}});
el.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;if(!drag.moved){const p=globe.pick(e.clientX,e.clientY);if(p){cfg.lat=p.lat;cfg.lon=p.lon;schedulePlanet();}}drag=null;});
el.addEventListener('pointercancel',()=>drag=null);
el.addEventListener('keydown',e=>{const d={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,10],ArrowDown:[0,-10]};if(d[e.key]){e.preventDefault();rotate(...d[e.key]);}else if(e.key==='Enter'||e.key===' '){e.preventDefault();cfg.lat=cfg.viewLat;cfg.lon=cfg.viewLon;schedulePlanet();}});
setInterval(()=>{if(!frozen&&cfg.offset===0&&!document.hidden){cfg.epoch=Date.now();schedulePlanet();}},60000);
planet();
const canvas=$('p-canvas'), ctx=canvas.getContext('2d'), W=canvas.width,H=canvas.height;
let active=cfg.mode==='planet'?'loom':cfg.mode, visible=false, pending=0, result=null, lastLoomKey='', pendingKey='', loomResult=null, worker=null, version=0, request=0;
const baseLoom=()=>({paths:1000,horizon_y:30,freq_per_y:2,severity:1,variability:.65,correlation:.35,efficacy:cfg.eff/100,capex_usd:1800000,opex_usd_y:12000,discount:.05,exposedValue_usd:500000,downtime_usd_h:1500});
const sCfg=()=>({G,L:5,sigmaB:12,sigmaAssumed:cfg.noise,sigmaActual:5,bias:-8,errAmp:12,hour:8,sensors:cfg.sensors,method:'oi'});
function field(id,name,val,min,max,step,display){$(id+'-name').textContent=name;$(id).min=min;$(id).max=max;$(id).step=step;$(id).value=val;$(id+'-value').textContent=display;}
const setText=(id,x)=>$(id).textContent=x;
function controls(){
 for(const b of root.querySelectorAll('[data-p-mode]'))b.setAttribute('aria-pressed',String(b.dataset.pMode===active));
 $('p-field2').hidden=false;$('p-action').hidden=false;
 const e=$('p-evidence');$('p-legend').textContent=active==='loom'?L('Gold: selected future and median · teal: positive at year 30 · rose: non-positive at year 30','ทอง: อนาคตที่เลือกและค่ากลาง · เขียว: บวกปี 30 · ชมพู: ไม่บวกปี 30','មាស៖ អនាគតដែលជ្រើស និងមេដ្យាន · បៃតង៖ វិជ្ជមានឆ្នាំ 30 · ផ្កាឈូក៖ មិនវិជ្ជមានឆ្នាំ 30'):'';
 if(active==='loom'){
 setText('p-exp-title',L('Probability Loom','กี่ทอความน่าจะเป็น','ត្បាញប្រូបាប៊ីលីតេ'));setText('p-exp-intro',L('One thousand paired futures. Change how effective a protective investment is; touch a thread to inspect its storms.','อนาคตคู่เปรียบเทียบหนึ่งพันแบบ ปรับประสิทธิผลการป้องกัน แตะเส้นเพื่อดูพายุ','អនាគតប្រៀបធៀបមួយពាន់។ ប្តូរប្រសិទ្ធភាពការពារ និងប៉ះខ្សែដើម្បីមើលព្យុះ។'));
 field('p-param',L('Intervention efficacy','ประสิทธิผล','ប្រសិទ្ធភាព'),cfg.eff,0,100,1,cfg.eff+'%');field('p-param2',L('Inspect year','เลือกปี','ជ្រើសឆ្នាំ'),cfg.year,0,30,1,String(cfg.year));setText('p-action',L('Next future','อนาคตถัดไป','អនាគតបន្ទាប់'));$('p-deeper').href='laboratory/#e03';e.textContent=L('Synthetic · paired Monte Carlo · fictional USD','จำลอง · มอนติคาร์โล · เงินสมมติ','ក្លែងធ្វើ · Monte Carlo · ប្រាក់ប្រឌិត');
 }else if(active==='sense'){
 setText('p-exp-title',L('The Invisible World','โลกที่มองไม่เห็น','ពិភពមើលមិនឃើញ'));setText('p-exp-intro',L('Tap the map to place or remove a rain gauge. Watch the estimated field and its uncertainty change.','แตะแผนที่เพื่อเพิ่มหรือลบเซนเซอร์ฝน ดูการประมาณและความไม่แน่นอน','ប៉ះផែនទីដើម្បីដាក់ ឬដកឧបករណ៍វាស់ភ្លៀង។ មើលការប៉ាន់ស្មាន និងភាពមិនប្រាកដ។'));
 field('p-param',L('Assumed sensor noise (mm)','สัญญาณรบกวนที่สมมติ (มม.)','សំឡេងរំខានសន្មត (មម)'),cfg.noise,0,30,1,String(cfg.noise));$('p-field2').hidden=true;setText('p-action',L('Add gauge','เพิ่มเซนเซอร์','បន្ថែមឧបករណ៍'));$('p-deeper').href='laboratory/#e04';e.textContent=L('Synthetic · optimal interpolation · held-out scoring','จำลอง · การประมาณค่า · ตรวจด้วยข้อมูลที่กันไว้','ក្លែងធ្វើ · អន្តរប៉ូល · វាស់លើទិន្នន័យមិនបានប្រើ');
 }else if(active==='garden'){
 setText('p-exp-title',L('Mathematical Blossoms','ดอกไม้คณิตศาสตร์','ផ្កាគណិតវិទ្យា'));setText('p-exp-intro',L('Change the angle between successive seeds. Order emerges or breaks apart.','เปลี่ยนมุมระหว่างเมล็ด ลวดลายจะเกิดขึ้นหรือสลาย','ប្តូរមុំរវាងគ្រាប់។ លំនាំកើតឡើង ឬបែកចេញ។'));
 field('p-param',L('Golden angle','มุมทองคำ','មុំមាស'),cfg.angle,0,360,.001,fmt(cfg.angle,3)+'°');field('p-param2',L('Petal modulation','การปรับกลีบ','កែសម្រួលផ្កា'),cfg.petals,0,90,1,cfg.petals+'%');setText('p-action',L('Find golden angle','หามุมทองคำ','រកមុំមាស'));$('p-deeper').href='laboratory/#e12';e.textContent=L('Mathematical · phyllotaxis · 1,600 points','คณิตศาสตร์ · การเรียงเมล็ด · 1,600 จุด','គណិតវិទ្យា · លំនាំគ្រាប់ · 1,600 ចំណុច');
 }else if(active==='history'){
 setText('p-exp-title',L('Hindsight · Chaktomuk','ย้อนเวลา · จตุมุข','មើលអតីតកាល · ចតុមុខ'));setText('p-exp-intro',L('Choose a past bulletin. See only the observations and forecast available then; reveal what actually followed.','เลือกประกาศในอดีต ดูข้อมูลและคำพยากรณ์ในเวลานั้น แล้วเปิดดูผลจริง','ជ្រើសព្រឹត្តិបត្រពីមុន។ មើលការវាស់ និងព្យាករណ៍នាពេលនោះ រួចបង្ហាញលទ្ធផលពិត។'));field('p-param',L('Bulletin date','วันที่ประกาศ','ថ្ងៃព្រឹត្តិបត្រ'),cfg.historyIndex,0,Math.max(0,playable.length-1),1,playable[cfg.historyIndex]?.d||'—');$('p-field2').hidden=true;setText('p-action',cfg.reveal?L('Hide outcome','ซ่อนผลจริง','លាក់លទ្ធផល'):L('Reveal what happened','เปิดดูผลจริง','បង្ហាញលទ្ធផល'));$('p-deeper').href='observatory/#river';e.textContent=L('Recorded and forecast · DHRW archive, not live','บันทึกและพยากรณ์ · คลัง DHRW ไม่ใช่ข้อมูลสด','កំណត់ត្រា និងព្យាករណ៍ · បណ្ណសារ DHRW មិនមែនទិន្នន័យផ្ទាល់');$('p-legend').textContent=L('Teal: measured before bulletin · dashed gold: issued forecast · white: later observations','เขียว: ค่าที่วัดก่อนประกาศ · ทองเส้นประ: พยากรณ์ · ขาว: ค่าที่วัดภายหลัง','បៃតង៖ ការវាស់ពីមុន · មាសដាច់ៗ៖ ការព្យាករណ៍ · ស៖ ការវាស់ក្រោយមក');
 }else{
 setText('p-exp-title',L('The Chamber of Time','ห้องแห่งเวลา','បន្ទប់ពេលវេលា'));setText('p-exp-intro',L('Move the growth parameter through stable cycles and chaos. The same rule produces radically different behavior.','ปรับพารามิเตอร์ผ่านวงจรคงที่และความโกลาหล กฎเดียวให้พฤติกรรมต่างกัน','ប្តូរប៉ារ៉ាម៉ែត្រឆ្លងកាត់វដ្ត និងភាពវឹកវរ។ ច្បាប់ដូចគ្នាផ្តល់លទ្ធផលខុសគ្នា។'));
 field('p-param','r',cfg.r,2.5,4,.001,fmt(cfg.r,3));field('p-param2',L('Iteration','รอบ','ជុំ'),cfg.iteration,0,300,1,String(cfg.iteration));setText('p-action',L('Next regime','รูปแบบถัดไป','ទម្រង់បន្ទាប់'));$('p-deeper').href='laboratory/#e11';e.textContent=L('Mathematical · logistic map · not a physical time crystal','คณิตศาสตร์ · แผนที่ลอจิสติก · ไม่ใช่ผลึกเวลาจริง','គណិតវិទ្យា · ផែនទី logistic · មិនមែនគ្រីស្តាល់ពេលវេលាពិត');
 }
}
function clear(){ctx.fillStyle='#091624';ctx.fillRect(0,0,W,H);ctx.lineWidth=1;ctx.strokeStyle='#203747';for(let x=30;x<W;x+=60){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}for(let y=30;y<H;y+=60){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}}
function label(x,y,s,color='#a5becb',size=15){ctx.fillStyle=color;ctx.font=size+'px system-ui';ctx.fillText(s,x,y);}
function line(x1,y1,x2,y2,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
let loomScale=null;
function showLoom(r){
 if(!r)return;$('p-export').disabled=false;result={model:loom.METHOD_VERSION,inputs:baseLoom(),summary:r.stats,selectedPath:cfg.path,selectedYear:cfg.year};
 clear();const stride=r.horizon+1;let lo=0,hi=0;for(const v of r.cum){lo=Math.min(lo,v);hi=Math.max(hi,v);}const pad=Math.max(1,(hi-lo)*.05);lo-=pad;hi+=pad;
 const X=t=>54+t*(W-84)/30,Y=v=>H-40-(v-lo)/(hi-lo)*(H-70);loomScale={X,Y};
 line(54,Y(0),W-30,Y(0),'#8c9ca6',1);label(8,Y(0)-6,'$0');
 const path=(i,color,width)=>{ctx.beginPath();for(let j=0;j<stride;j++){const x=X(j),y=Y(r.cum[i*stride+j]);if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();};
 for(let i=0;i<r.paths;i++)path(i,r.nb[i]>0?'rgba(101,213,190,.075)':'rgba(235,126,148,.075)',.8);
 ctx.beginPath();r.band.forEach((b,i)=>{if(!i)ctx.moveTo(X(b[0]),Y(b[2]));else ctx.lineTo(X(b[0]),Y(b[2]));});ctx.strokeStyle='#ffd48c';ctx.lineWidth=2;ctx.stroke();
 path(cfg.path,'#f8d790',2.5);line(X(cfg.year),20,X(cfg.year),H-40,'#f4cc8e',1.4);
 const yv=r.cum[cfg.path*stride+cfg.year];ctx.fillStyle='#fff3ce';ctx.beginPath();ctx.arc(X(cfg.year),Y(yv),5,0,7);ctx.fill();
 label(54,H-12,'0');label(W-91,H-12,'30 y');label(60,25,'1,000 × 30 years','#b8e2dc');
 const inspect=loom.simulatePath(baseLoom(),seed,cfg.path,null,true),event=inspect.events[cfg.year-1];result.selectedValue=inspect.cum[cfg.year];result.selectedEvent=event||null;
 setText('p-result',fmt(100*r.stats.pPositive,1)+'% '+L('positive net benefit','ผลตอบแทนสุทธิเป็นบวก','ផលចំណេញសុទ្ធវិជ្ជមាន'));
 setText('p-detail',L('Median at year 30: ','ค่ากลางปี 30: ','មេដ្យានឆ្នាំ 30: ')+usd(r.stats.median)+' · #'+(cfg.path+1)+' / '+L('year ','ปี ','ឆ្នាំ ')+cfg.year+': '+usd(yv)+(event?' · '+event.storms.length+' '+L('storms','พายุ','ព្យុះ')+' · '+L('avoided loss ','ลดความเสียหาย ','ការខាតបង់ដែលជៀសបាន ')+usd(event.lossBase-event.lossAlt):''));
}
function requestLoom(){
 const key=String(cfg.eff);if(loomResult&&lastLoomKey===key){if(worker){worker.terminate();worker=null;request++;version++;}pendingKey='';showLoom(loomResult);return;}if(pendingKey===key)return;pendingKey=key;result=null;$('p-export').disabled=true;
 const id=++request,v=++version,input=baseLoom();setText('p-result',L('Computing 1,000 futures…','กำลังคำนวณ 1,000 อนาคต…','កំពុងគណនាអនាគត 1,000…'));
 if(worker){worker.terminate();worker=null;}
 const accept=r=>{if(id!==request||v!==version||active!=='loom')return;pendingKey='';lastLoomKey=key;loomResult=r;showLoom(r);};
 const fallback=()=>{setTimeout(()=>{if(id!==request||v!==version||active!=='loom')return;try{accept(loom.runLoom(input,seed));}catch(err){pendingKey='';setText('p-result',String(err.message));}},0);};
 try{worker=new Worker(new URL('./portal.worker.js',import.meta.url),{type:'module'});worker.onmessage=e=>{if(id!==request)return;worker.terminate();worker=null;if(e.data.error){pendingKey='';setText('p-result',e.data.error);return;}accept(e.data.result);};worker.onerror=()=>{if(id!==request)return;if(worker)worker.terminate();worker=null;fallback();};worker.postMessage({input,seed});}catch{fallback();}
}
function showSense(){
 const c=sCfg(),r=sense.run(c,seed);$('p-export').disabled=false;result={model:sense.METHOD_VERSION,inputs:c,summary:{rmseBackground:r.rmseBackground,rmseAnalysis:r.rmseAnalysis,heldOut:r.heldOut}};
 clear();const size=12,ox=40,oy=34;for(let j=0;j<G;j++)for(let i=0;i<G;i++){const k=j*G+i,v=clamp(r.xa[k]/65,0,1),sd=clamp(r.sd[k]/12,0,1);ctx.fillStyle='hsl('+(204-v*145)+' '+(55+v*22)+'% '+(18+v*43)+'%)';ctx.fillRect(ox+i*size,oy+j*size,size+1,size+1);ctx.fillStyle='hsl('+(215-sd*42)+' '+(40+sd*26)+'% '+(18+sd*38)+'%)';ctx.fillRect(ox+430+i*size,oy+j*size,size+1,size+1);}
 for(const k of c.sensors){const x=ox+(k%G+.5)*size,y=oy+(Math.floor(k/G)+.5)*size;for(const dx of [0,430]){ctx.fillStyle='#ffe0a0';ctx.beginPath();ctx.arc(x+dx,y,4.8,0,7);ctx.fill();ctx.strokeStyle='#172537';ctx.stroke();}}
 label(ox,23,L('Estimated rain (mm)','ฝนที่ประมาณ (มม.)','ភ្លៀងប៉ាន់ស្មាន (មម)'),'#b5dfe5');label(ox+430,23,L('Uncertainty (brighter = higher)','ความไม่แน่นอน (สว่าง = สูง)','ភាពមិនប្រាកដ (ភ្លឺ = ខ្ពស់)'),'#b5dfe5');
 setText('p-result',fmt(r.rmseAnalysis,2)+' mm '+L('held-out error','ความคลาดเคลื่อน','កំហុស'));
 setText('p-detail',L('Before sensors: ','ก่อนเซนเซอร์: ','មុនឧបករណ៍: ')+fmt(r.rmseBackground,2)+' mm · '+c.sensors.length+'/12 '+L('gauges · tap either field','เซนเซอร์ · แตะแผนที่','ឧបករណ៍ · ប៉ះផែនទី')+'.');
}
function showGarden(){
 const input={N:1600,angle_deg:cfg.angle,amp:cfg.petals/100,sym:5,jitter:0,scale_mm:1},r=garden.phyllotaxis(input,seed);$('p-export').disabled=false;result={model:'E12 phyllotaxis',inputs:input};
 clear();let max=1;for(let i=0;i<r.N;i++)max=Math.max(max,Math.hypot(r.x[i],r.y[i]));const scale=H*.43/max;
 for(let i=0;i<r.N;i++){const x=W/2+r.x[i]*scale,y=H/2+r.y[i]*scale;ctx.fillStyle='hsl('+(35+i%8*5+cfg.petals*.3)+' 75% '+(48+35*i/r.N)+'%)';ctx.beginPath();ctx.arc(x,y,1.6+1.1*i/r.N,0,7);ctx.fill();}
 ctx.strokeStyle='#a5becb33';ctx.beginPath();ctx.arc(W/2,H/2,H*.44,0,7);ctx.stroke();
 setText('p-result',fmt(cfg.angle,3)+'°');setText('p-detail',L('Golden angle: ','มุมทองคำ: ','មុំមាស: ')+fmt(garden.GOLDEN_ANGLE_DEG,6)+'° · '+L('1,600 generated points. Tap the pattern to restore natural packing.','1,600 จุด แตะเพื่อคืนมุมทองคำ','1,600 ចំណុច។ ប៉ះដើម្បីត្រឡប់ទៅមុំមាស។'));
}
let bif=null;
function showTime(){
 const input={r:cfg.r,x0:.4,n:420},a=time.logisticOrbit(cfg.r,.4,420),period=time.logisticPeriod(cfg.r,.4),ly=time.logisticLyapunov(cfg.r,.4,2500,500);$('p-export').disabled=false;result={model:'E11 logistic map',inputs:input,summary:{period,lyapunov:ly},iteration:cfg.iteration};
 clear();if(!bif)bif=time.logisticBifurcation({nR:320,nTransient:350,nKeep:36},seed);
 const Bx=r=>35+(r-2.5)/1.5*400, Y=v=>H-35-v*(H-78), X=i=>478+i*392/119;
 ctx.fillStyle='rgba(135,218,199,.40)';for(let i=0;i<bif.r.length;i++){for(let k=0;k<bif.nKeep;k++)ctx.fillRect(Bx(bif.r[i]),Y(bif.x[i*bif.nKeep+k]),1.5,1.5);}
 line(Bx(cfg.r),34,Bx(cfg.r),H-35,'#f7d291',2);line(454,28,454,H-30,'#426074',1);
 const start=clamp(cfg.iteration,0,300);ctx.beginPath();for(let i=0;i<120;i++){if(!i)ctx.moveTo(X(i),Y(a[start+i]));else ctx.lineTo(X(i),Y(a[start+i]));}ctx.strokeStyle='#a6dce8';ctx.lineWidth=1.6;ctx.stroke();
 for(let i=0;i<120;i++){ctx.fillStyle='#f9d38d';ctx.beginPath();ctx.arc(X(i),Y(a[start+i]),2,0,7);ctx.fill();}
 label(35,24,L('Bifurcation · touch here','การแยกแขนง · แตะที่นี่','ការបែកសាខា · ប៉ះទីនេះ'),'#b5dfe5');label(478,24,'x(n+1) = r · x(n) · (1 − x(n))','#d1c5ef');
 label(35,H-10,'r = 2.5');label(390,H-10,'4.0');label(478,H-10,'n = '+start);label(W-110,H-10,'n = '+(start+119));
 setText('p-result',L('Lyapunov exponent: ','เลขชี้กำลังไลอาพูนอฟ: ','និទស្សន្ត Lyapunov: ')+fmt(ly,3));setText('p-detail',L('Touch the left field to find a periodic island or chaos. Positive exponent indicates sensitivity to initial conditions; this is not a physical time crystal.','แตะภาพซ้ายเพื่อหาวงจรหรือความโกลาหล ค่าบวกคือความไวต่อค่าเริ่มต้น ไม่ใช่ผลึกเวลาจริง','ប៉ះខាងឆ្វេងដើម្បីរកវដ្ត ឬភាពវឹកវរ។ តម្លៃវិជ្ជមានបង្ហាញភាពរសើបនឹងលក្ខខណ្ឌដំបូង មិនមែនគ្រីស្តាល់ពេលវេលាពិត។'));
}
function showHistory(){
 clear();const item=playable[Math.round(cfg.historyIndex)];if(!item||cfg.historyMissing){result=null;$('p-export').disabled=true;setText('p-result',L('Requested bulletin is unavailable','ไม่มีประกาศที่เลือก','មិនមានព្រឹត្តិបត្រដែលបានជ្រើស'));setText('p-detail',L('Choose another recorded date.','เลือกวันที่อื่น','ជ្រើសថ្ងៃផ្សេង'));return;}
 cfg.historyDate=item.d;const issue=Date.parse(item.d+'T00:00:00Z'), day=86400000, dateAt=i=>new Date(issue+i*day).toISOString().slice(0,10);
 const past=Array.from({length:10},(_,i)=>({i:i-9,v:archiveBy.get(dateAt(i-9))})),fc=item.f.filter(x=>x.lead>=1&&x.lead<=3&&Number.isFinite(x.v)).map(x=>({i:x.lead,v:x.v})),obs=fc.map(x=>({i:x.i,v:archiveBy.get(dateAt(x.i))}));
 const vals=[...past,...fc,...(cfg.reveal?obs:[])].map(x=>x.v).filter(Number.isFinite),lo=Math.min(...vals)-.1,hi=Math.max(...vals)+.1;
 const X=i=>60+(i+9)*65,Y=v=>H-45-(v-lo)/(hi-lo)*(H-90);
 ctx.fillStyle='#162536';ctx.fillRect(X(0),20,W-X(0)-20,H-65);for(let k=0;k<4;k++){const v=lo+(hi-lo)*k/3;line(55,Y(v),W-35,Y(v),'#365365');label(5,Y(v)+5,v.toFixed(2));}
 function draw(points,color,dashed){ctx.beginPath();let prev=null;for(const p of points){if(!Number.isFinite(p.v)){prev=null;continue;}if(prev!==null&&p.i===prev+1)ctx.lineTo(X(p.i),Y(p.v));else ctx.moveTo(X(p.i),Y(p.v));prev=p.i;}ctx.strokeStyle=color;ctx.lineWidth=3;ctx.setLineDash(dashed?[9,7]:[]);ctx.stroke();ctx.setLineDash([]);for(const p of points)if(Number.isFinite(p.v)){ctx.fillStyle=color;ctx.beginPath();ctx.arc(X(p.i),Y(p.v),4,0,7);ctx.fill();}}
 draw(past,'#6dd6c3',false);draw([{i:0,v:item.v},...fc],'#f5c77e',true);if(cfg.reveal)draw([{i:0,v:item.v},...obs],'#f4f5f7',false);
 line(X(0),20,X(0),H-45,'#f6d9a1',1);label(60,H-15,dateAt(-9));label(X(0)-45,H-15,item.d,'#f7ce86');label(X(3)-75,H-15,dateAt(3));
 const errors=fc.map((x,i)=>Number.isFinite(obs[i].v)?Math.abs(x.v-obs[i].v)*100:null).filter(Number.isFinite);
 const err=errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null;
 setText('p-result',cfg.reveal&&err!==null?fmt(err,1)+' cm '+L('mean absolute miss','ความคลาดเคลื่อนเฉลี่ย','កំហុសដាច់ខាតមធ្យម'):item.v.toFixed(2)+' m · '+item.d);
 setText('p-detail',cfg.reveal?L('Observed outcomes revealed only where a recorded value exists. This is an archived official forecast, not a new forecast.','แสดงผลจริงเฉพาะวันที่มีข้อมูล เป็นพยากรณ์เก่า ไม่ใช่พยากรณ์ใหม่','បង្ហាញលទ្ធផលពិតតែថ្ងៃមានទិន្នន័យ។ នេះជាការព្យាករណ៍ក្នុងបណ្ណសារ មិនមែនថ្មី។'):L('The days to the right have not happened yet in this replay. Gold is the forecast issued then.','ในการย้อนเวลานี้ วันทางขวายังมาไม่ถึง เส้นทองคือพยากรณ์ในตอนนั้น','នៅក្នុងការចាក់ឡើងវិញ ថ្ងៃខាងស្តាំមិនទាន់កើត។ មាសគឺការព្យាករណ៍នាពេលនោះ។'));
 result={model:'DHRW archived bulletin replay',source:archive.source,archiveRecord:archive.record,date:item.d,observed:item.v,forecast:item.f,revealed:!!cfg.reveal,actual:cfg.reveal?obs:null,meanAbsoluteMissCm:cfg.reveal?err:null};$('p-export').disabled=false;
}
function render(){controls();if(!visible||!ctx)return;try{if(active==='loom')requestLoom();else if(active==='sense')showSense();else if(active==='garden')showGarden();else if(active==='history')showHistory();else showTime();}catch(e){setText('p-result',String(e.message));}}
function schedule(){if(pending)cancelAnimationFrame(pending);pending=requestAnimationFrame(()=>{pending=0;render();});}
function choose(mode){if(mode===active)return;if(worker){worker.terminate();worker=null;}request++;version++;active=mode;cfg.mode=mode;result=null;pendingKey='';$('p-export').disabled=true;setText('p-result','—');if(ctx)clear();schedule();}
for(const b of root.querySelectorAll('[data-p-mode]'))b.onclick=()=>choose(b.dataset.pMode);
$('p-param').oninput=e=>{$('p-export').disabled=true;const v=Number(e.target.value);if(active==='loom')cfg.eff=v;else if(active==='sense')cfg.noise=v;else if(active==='garden')cfg.angle=v;else if(active==='history'){cfg.historyIndex=Math.round(v);cfg.reveal=0;cfg.historyMissing=false;}else cfg.r=v;schedule();};
$('p-param2').oninput=e=>{$('p-export').disabled=true;const v=Number(e.target.value);if(active==='loom')cfg.year=v;else if(active==='garden')cfg.petals=v;else if(active==='time')cfg.iteration=v;schedule();};
function addSensor(){if(cfg.sensors.length>=12)return;let i=0;while(cfg.sensors.includes((i*137+431)%1024))i++;cfg.sensors.push((i*137+431)%1024);}
$('p-action').onclick=()=>{if(active==='loom')cfg.path=(cfg.path+1)%1000;else if(active==='sense')addSensor();else if(active==='garden')cfg.angle=garden.GOLDEN_ANGLE_DEG;else if(active==='history'){cfg.reveal=cfg.reveal?0:1;}else{const a=[2.8,3.2,3.52,3.57,3.9];cfg.r=a.find(x=>x>cfg.r+.0001)||a[0];}schedule();};
$('p-reset').onclick=()=>{const d=defaults();for(const k of ['eff','year','path','noise','sensors','angle','petals','r','iteration','historyIndex','historyDate','reveal'])cfg[k]=d[k];cfg.historyMissing=false;schedule();};
canvas.addEventListener('pointerup',e=>{const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*W/b.width,y=(e.clientY-b.top)*H/b.height;if(active==='loom'&&loomResult&&loomScale&&lastLoomKey===String(cfg.eff)){const t=clamp(Math.round((x-54)*30/(W-84)),0,30);let best=0,dist=Infinity;for(let i=0;i<loomResult.paths;i++){const d=Math.abs(loomScale.Y(loomResult.cum[i*31+t])-y);if(d<dist){dist=d;best=i;}}cfg.path=best;cfg.year=t;}else if(active==='sense'){const xx=x>=470?x-470:x-40,yy=y-34;if(xx<0||xx>=384||yy<0||yy>=384)return;const k=Math.floor(yy/12)*G+Math.floor(xx/12),i=cfg.sensors.indexOf(k);if(i>=0)cfg.sensors.splice(i,1);else if(cfg.sensors.length<12)cfg.sensors.push(k);}else if(active==='garden')cfg.angle=garden.GOLDEN_ANGLE_DEG;else if(active==='time'&&x<454)cfg.r=clamp(2.5+(x-35)/400*1.5,2.5,4);else if(active==='history')cfg.reveal=cfg.reveal?0:1;schedule();});
canvas.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('p-action').click();}});
function shareURL(mode){const u=new URL(location.href);u.searchParams.set('lang',lang());u.searchParams.set('p',JSON.stringify({...cfg,mode,epoch:Math.round(cfg.epoch),historyDate:cfg.historyDate}));u.hash='home';return u.href;}
async function share(mode){const url=shareURL(mode),box=$('p-share-url');box.value=url;box.hidden=false;try{await navigator.clipboard.writeText(url);setText('p-share-status',L('Discovery link copied.','คัดลอกลิงก์แล้ว','បានចម្លងតំណ។'));}catch{box.focus();box.select();setText('p-share-status',L('Copy this link.','คัดลอกลิงก์นี้','ចម្លងតំណនេះ។'));}if(mode==='planet'){$('p-share-url').scrollIntoView({block:'nearest',behavior:'instant'});}}
$('p-share').onclick=()=>share(active);$('p-share-planet').onclick=()=>share('planet');
$('p-export').onclick=()=>{if(!result||$('p-export').disabled)return;const data={schema,state:{...cfg,mode:active},seed,result,qualification:active==='loom'||active==='sense'?'synthetic; not a real-world forecast':active==='history'?'recorded observations and historical forecasts; no new forecast':'mathematical experiment',url:shareURL(active)};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='arun-discovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
function mini(){try{const c=$('p-mini').getContext('2d'),r=loom.runLoom({...baseLoom(),paths:64,efficacy:.4},seed);let lo=0,hi=0;for(const v of r.cum){lo=Math.min(lo,v);hi=Math.max(hi,v);}c.clearRect(0,0,360,120);const X=j=>8+j*344/30,Y=v=>112-(v-lo)/(hi-lo||1)*104;c.strokeStyle='#65828c';c.beginPath();c.moveTo(8,Y(0));c.lineTo(352,Y(0));c.stroke();for(let i=0;i<64;i++){c.beginPath();for(let j=0;j<=30;j++){const x=X(j),y=Y(r.cum[i*31+j]);if(!j)c.moveTo(x,y);else c.lineTo(x,y);}c.strokeStyle=r.nb[i]>0?'rgba(109,211,193,.23)':'rgba(239,137,153,.23)';c.lineWidth=1;c.stroke();}c.beginPath();r.band.forEach((b,i)=>{if(!i)c.moveTo(X(b[0]),Y(b[2]));else c.lineTo(X(b[0]),Y(b[2]));});c.strokeStyle='#f5cf89';c.lineWidth=2;c.stroke();}catch{}}
$('p-preview').addEventListener('click',()=>choose('loom'));requestAnimationFrame(mini);

/* Five miniature views use the same mathematical kernels as the full instrument.
 * They are static computed snapshots until the user selects a mode; no decorative loops. */
function paintSpectra(){
 const tabs=[...root.querySelectorAll('[data-p-preview]')];
 for(const can of tabs){
  const g=can.getContext('2d');if(!g)continue;const w=can.width,h=can.height,mode=can.dataset.pPreview;
  g.fillStyle='#0a1723';g.fillRect(0,0,w,h);
  const trace=(points,color,width=1)=>{g.beginPath();let pen=false;for(const p of points){if(!Number.isFinite(p[1])){pen=false;continue;}if(!pen)g.moveTo(p[0],p[1]);else g.lineTo(p[0],p[1]);pen=true;}g.strokeStyle=color;g.lineWidth=width;g.stroke();};
  try{
   if(mode==='loom'){
    const r=loom.runLoom({...baseLoom(),paths:64,efficacy:.4},seed);let lo=0,hi=0;for(const v of r.cum){lo=Math.min(lo,v);hi=Math.max(hi,v);}const X=j=>6+j*(w-12)/30,Y=v=>h-6-(v-lo)/(hi-lo||1)*(h-12);
    trace([[6,Y(0)],[w-6,Y(0)]],'#6c8795');for(let i=0;i<64;i++)trace(Array.from({length:31},(_,j)=>[X(j),Y(r.cum[i*31+j])]),r.nb[i]>0?'#70d5bb30':'#f392a130');trace(r.band.map(b=>[X(b[0]),Y(b[2])]),'#f2c579',1.5);
   }else if(mode==='sense'){
    const c={...sCfg(),G:16,L:3,sensors:[55,184]},r=sense.run(c,seed),size=h/16;
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){const k=y*16+x,v=clamp(r.xa[k]/65,0,1),sd=clamp(r.sd[k]/12,0,1);g.fillStyle='hsl('+(210-v*150)+' 70% '+(18+v*40)+'%)';g.fillRect(10+x*size,y*size,size+1,size+1);g.fillStyle='hsl(195 55% '+(12+sd*42)+'%)';g.fillRect(w/2+10+x*size,y*size,size+1,size+1);}
    for(const k of c.sensors){g.fillStyle='#f2c579';for(const off of [10,w/2+10]){g.beginPath();g.arc(off+(k%16+.5)*size,(Math.floor(k/16)+.5)*size,2.5,0,7);g.fill();}}
   }else if(mode==='garden'){
    const r=garden.phyllotaxis({N:500,angle_deg:garden.GOLDEN_ANGLE_DEG,amp:0,sym:5,jitter:0,scale_mm:1},seed);for(let i=0;i<r.N;i++){g.fillStyle=i%3===0?'#f2c579':'#80bda8';g.fillRect(w/2+r.x[i]*1.65,h/2+r.y[i]*1.65,1.6,1.6);}
   }else if(mode==='time'){
    g.fillStyle='#8adbc080';for(let i=0;i<180;i++){const rate=2.5+i/179*1.5,a=time.logisticOrbit(rate,.4,300);for(let j=260;j<300;j++)g.fillRect(6+i/179*(w-12),h-4-a[j]*(h-8),1.1,1.1);}
    trace([[6+(3.52-2.5)/1.5*(w-12),4],[6+(3.52-2.5)/1.5*(w-12),h-4]],'#f2c579');
   }else if(mode==='history'){
    const s=archive.series,tail=s.slice(-26),vals=tail.map(x=>x.v).filter(Number.isFinite);if(vals.length<2)continue;const lo=Math.min(...vals)-.05,hi=Math.max(...vals)+.05;
    trace(tail.map((x,i)=>[6+i*(w-12)/(tail.length-1),Number.isFinite(x.v)?h-6-(x.v-lo)/(hi-lo)*(h-12):NaN]),'#6dd6c3',1.8);
   }
  }catch(e){console.warn('Portal preview:',mode,e.message);}
 }
}
const order=['loom','sense','garden','time','history'];
$('p-next').onclick=()=>choose(order[(order.indexOf(active)+1)%order.length]);
let spectraPainted=false;
const spectraObserver=new IntersectionObserver(es=>{if(es[0].isIntersecting&&!spectraPainted){spectraPainted=true;paintSpectra();spectraObserver.disconnect();}},{rootMargin:'200px'});
spectraObserver.observe(root.querySelector('.p-tabs'));

controls();
new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible)schedule();else if(worker){worker.terminate();worker=null;request++;version++;pendingKey='';}},{rootMargin:'150px'}).observe(canvas);
new MutationObserver(()=>{schedulePlanet();schedule();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-lang']});
if(frozen){requestAnimationFrame(()=>$((cfg.mode==='planet'?'p-planet':'p-discovery')).scrollIntoView({block:'start',behavior:'instant'}));}
