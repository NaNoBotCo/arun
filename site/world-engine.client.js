// ARUN / The Possible Worlds Engine. Deterministic toy worlds using existing kernels.
import {createSim} from '../src/kernels/e08.js';
import * as net from '../src/kernels/e17.js';
const $=id=>document.getElementById(id), root=$('x-worlds');
const L=(en,th,km)=>({en,th,km})[document.documentElement.dataset.lang]||en;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const N=96, maxT=1200, original={N,F:.0367,k:.0649,spots:13,noise:.01};
const fresh=()=>({v:1,mode:'life',seed:2570,t:420,fork:120,F:.03,k:.055,plants:[],red:50,storm:36,day:0,demand:80,pin:null});
let s=fresh(),playing=false,active=true;
try{const raw=new URL(location.href).searchParams.get('world');if(raw&&raw.length<1800){const x=JSON.parse(raw);if(x.v===1){for(const [k,lo,hi] of [['seed',0,4294967295],['t',0,maxT],['fork',0,maxT],['F',.012,.07],['k',.045,.075],['red',0,100],['storm',0,90],['day',0,13],['demand',40,140]])if(Number.isFinite(x[k]))s[k]=clamp(x[k],lo,hi);for(const k of ['seed','t','fork','day'])s[k]=Math.round(s[k]);s.red=Math.round(s.red/5)*5;s.storm=Math.round(s.storm/3)*3;s.demand=Math.round(s.demand/10)*10;if(x.pin&&Number.isFinite(x.pin.red)&&Number.isFinite(x.pin.storm)&&Number.isFinite(x.pin.demand))s.pin={red:clamp(x.pin.red,0,100),storm:clamp(x.pin.storm,0,90),demand:clamp(x.pin.demand,40,140)};if(x.mode==='net')s.mode='net';if(Array.isArray(x.plants))s.plants=x.plants.filter(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isInteger)&&p[0]>=0&&p[0]<=maxT&&p[1]>=0&&p[1]<N&&p[2]>=0&&p[2]<N).slice(0,20);}}}catch{}
const lifeCanvas=$('x-life-canvas'),lifeCtx=lifeCanvas.getContext('2d'),map=$('x-map'),mc=map.getContext('2d'),network=$('x-network'),nc=network.getContext('2d');
const bitmap=document.createElement('canvas');bitmap.width=N;bitmap.height=N;const bc=bitmap.getContext('2d');
const colorStops=[[8,15,28],[16,44,64],[23,77,96],[35,110,118],[71,157,145],[143,196,161],[214,216,165],[245,207,134],[255,237,191]];
function color(v){const x=clamp(v/.42,0,1)*8,i=Math.min(7,Math.floor(x)),f=x-i;return colorStops[i].map((c,j)=>Math.round(c+(colorStops[i+1][j]-c)*f));}
let pair=null,key='',last=0,frame=0,drawVersion=0;
function construct(){const A=createSim(original,s.seed),B=createSim(original,s.seed);return {A,B,t:0,forkApplied:false,applied:new Set()};}
function stepTo(target){
 const nextKey=JSON.stringify([s.seed,s.fork,s.F,s.k,s.plants]);
 if(!pair||key!==nextKey||target<pair.t){pair=construct();key=nextKey;}
 const p=pair;
 function events(){if(!p.forkApplied&&p.t===s.fork){p.B.setParams({F:s.F,k:s.k});p.forkApplied=true;}s.plants.forEach((v,i)=>{if(v[0]===p.t&&!p.applied.has(i)){p.B.plant(v[1],v[2],4);p.applied.add(i);}});}
 while(p.t<target){events();const upcoming=[target,s.fork,...s.plants.map(v=>v[0])].filter(t=>t>p.t);const n=Math.min(24,Math.min(...upcoming)-p.t);const a=p.A.step(n),b=p.B.step(n);if(!a.ok||!b.ok)throw Error('Numerical simulation stopped');p.t+=n;}
 events();return p;
}
function drawField(values,x,y,size){const img=bc.createImageData(N,N);for(let i=0;i<values.length;i++){const c=color(values[i]),j=i*4;img.data[j]=c[0];img.data[j+1]=c[1];img.data[j+2]=c[2];img.data[j+3]=255;}bc.putImageData(img,0,0);lifeCtx.imageSmoothingEnabled=true;lifeCtx.drawImage(bitmap,x,y,size,size);}
function life(){
 const p=stepTo(s.t),a=p.A.snapshot().v,b=p.B.snapshot().v;
 lifeCtx.fillStyle='#080f1c';lifeCtx.fillRect(0,0,960,480);drawField(a,0,0,480);drawField(b,480,0,480);
 lifeCtx.strokeStyle='#f3cb84';lifeCtx.lineWidth=1.5;lifeCtx.beginPath();lifeCtx.moveTo(480,0);lifeCtx.lineTo(480,480);lifeCtx.stroke();
 let d=0;for(let i=0;i<a.length;i++)d+=Math.abs(a[i]-b[i]);$('x-life-d').textContent=(d/a.length).toFixed(4);
 $('x-life-t').textContent=s.t;$('x-fork-v').textContent=s.fork;$('x-life-time').value=s.t;$('x-life-time-v').textContent=s.t;$('x-feed').value=s.F;$('x-feed-v').textContent=s.F.toFixed(4);$('x-kill').value=s.k;$('x-kill-v').textContent=s.k.toFixed(4);
 root.querySelector('.x-poster').hidden=true;
}
function renderLife(){const version=++drawVersion;requestAnimationFrame(()=>{if(version!==drawVersion||s.mode!=='life')return;try{life();}catch(e){$('x-status').textContent=e.message;stop();}});}
function stop(){playing=false;if(frame)cancelAnimationFrame(frame);frame=0;$('x-play').setAttribute('aria-pressed','false');$('x-play').textContent=L('Play ▶','เล่น ▶','លេង ▶');}
function tick(ts){if(!playing)return;if(ts-last>=75){last=ts;s.t=Math.min(maxT,s.t+10);try{life();}catch(e){$('x-status').textContent=e.message;stop();return;}if(s.t>=maxT){stop();return;}}frame=requestAnimationFrame(tick);}
$('x-play').onclick=()=>{if(playing){stop();return;}if(s.t>=maxT){s.t=0;pair=null;}playing=true;last=0;$('x-play').setAttribute('aria-pressed','true');$('x-play').textContent=L('Pause Ⅱ','หยุด Ⅱ','ផ្អាក Ⅱ');frame=requestAnimationFrame(tick);};
$('x-life-time').oninput=e=>{stop();s.t=Number(e.target.value);renderLife();};
function updateLaw(){stop();s.F=Number($('x-feed').value);s.k=Number($('x-kill').value);renderLife();}
$('x-feed').oninput=updateLaw;$('x-kill').oninput=updateLaw;
$('x-fork').onclick=()=>{stop();s.fork=s.t;s.plants=[];s.F=original.F;s.k=original.k;pair=null;renderLife();$('x-status').textContent=L('Fork set at step '+s.fork+'. Change B’s laws, then advance time.','แยกที่ขั้น '+s.fork+' เปลี่ยนกฎ B แล้วเดินเวลา','បំបែកនៅជំហាន '+s.fork+'។ ប្តូរច្បាប់ B រួចទៅមុខ។');};
function plant(x,y){stop();if(s.plants.length>=20){$('x-status').textContent=L('20 disturbances reached; fork or reset to continue.','ครบ 20 การรบกวน เริ่มแยกใหม่','គ្រប់ 20 ការរំខាន។ បំបែក ឬកំណត់ឡើងវិញ។');return;}s.plants.push([s.t,clamp(Math.floor(x),0,N-1),clamp(Math.floor(y),0,N-1)]);s.t=Math.min(maxT,s.t+20);renderLife();}
lifeCanvas.addEventListener('pointerup',e=>{const b=lifeCanvas.getBoundingClientRect(),x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height;if(x>=.5)plant((x-.5)*2*N,y*N);});
lifeCanvas.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();plant(N/2,N/2);}});
$('x-plant').onclick=()=>plant(N/2,N/2);
$('x-new').onclick=()=>{stop();s={...fresh(),seed:(s.seed+1)>>>0};pair=null;renderLife();};
$('x-reset').onclick=()=>{stop();s=fresh();pair=null;renderLife();};
const reds=Array.from({length:21},(_,i)=>i*5),storms=Array.from({length:31},(_,i)=>i*3);
const config=(red,storm,demand=s.demand)=>({...net.DEFAULTS,demandScale:demand/100,redundancy:red/100,weatherReduction:storm/100,outages:['H1'],repairBudget_usd:120000});
const minZone=state=>Math.min(...Object.values(state.zoneServed).map(z=>z.served/z.demand));
let atlas=null,atlasBuilding=false,atlasDemand=null,generation=0;
function buildAtlas(){
 if((atlas||atlasBuilding)&&atlasDemand===s.demand)return;atlas=null;atlasBuilding=true;atlasDemand=s.demand;const rows=[];let j=0;const token=++generation,demand=s.demand;
 function chunk(){if(token!==generation)return;for(let n=0;n<65&&j<651;n++,j++){const x=j%21,y=Math.floor(j/21),c=config(reds[x],storms[y],demand),r=net.solveState(c,new Set(c.outages),c.weatherReduction>0);rows.push({red:reds[x],storm:storms[y],worst:minZone(r),served:r.served/r.demand});}
 $('x-viable').textContent=L('Computing ','กำลังคำนวณ ','កំពុងគណនា ')+j+'/651';if(j<651){setTimeout(chunk,0);return;}atlas=rows;atlasBuilding=false;if(s.mode==='net')drawNet();}
 chunk();
}
const rect={x:53,y:24,w:637,h:400};
const pos=(red,storm)=>[rect.x+(red/5+.5)*rect.w/21,rect.y+(30-storm/3+.5)*rect.h/31];
function txt(g,x,y,t,c='#a4c4c8',size=14){g.fillStyle=c;g.font=size+'px system-ui';g.fillText(t,x,y);}
function path(g,points,color,width=1){g.beginPath();points.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.strokeStyle=color;g.lineWidth=width;g.stroke();}
function circle(g,x,y,r,fill,stroke){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=2;g.stroke();}}
function drawAtlas(){
 mc.fillStyle='#091824';mc.fillRect(0,0,720,480);
 if(atlas){const cw=rect.w/21,ch=rect.h/31;for(const z of atlas){const x=Math.round(z.red/5),y=Math.round(z.storm/3),v=clamp(z.worst,0,1);mc.fillStyle=v>=.9-1e-9?'#dfb76d':'hsl('+(225-v*65)+' 57% '+(16+v*38)+'%)';mc.fillRect(rect.x+x*cw,rect.y+(30-y)*ch,cw-.7,ch-.7);}
 $('x-viable').textContent=atlas.filter(z=>z.worst>=.9-1e-9).length+'/651';
 }else txt(mc,200,240,L('Solving 651 worlds…','กำลังแก้ 651 โลก…','កំពុងគណនា 651 ពិភព…'),'#f5ce88',21);
 for(let i=0;i<=4;i++){const x=rect.x+rect.w*i/4;path(mc,[[x,rect.y],[x,rect.y+rect.h]],'#9ac0c030');txt(mc,x-10,451,Math.round(i*25)+'%');}
 for(let i=0;i<=3;i++){const y=rect.y+rect.h*(1-i/3);path(mc,[[rect.x,y],[rect.x+rect.w,y]],'#9ac0c030');txt(mc,5,y+4,i*30+'%');}
 txt(mc,rect.x,16,L('Storm loss ↑','พายุ ↑','ព្យុះ ↑'));txt(mc,rect.x+190,472,L('Standby capacity →','ความจุสำรอง →','សមត្ថភាពបម្រុង →'));
 const [x,y]=pos(s.red,s.storm);circle(mc,x,y,6,'#111a22','#fff0ba');path(mc,[[x-12,y],[x+12,y]],'#fff0ba');path(mc,[[x,y-12],[x,y+12]],'#fff0ba');
 if(s.pin){const [px,py]=pos(s.pin.red,s.pin.storm);circle(mc,px,py,8,'#0b202c','#8ddfd2');}
}
function current(){const c=config(s.red,s.storm),r=net.simulateEvent(c);return net.stateAt(r,s.day);}
function stateFrom(r){return r.state||r;}
function drawNet(){
 drawAtlas();const st=stateFrom(current()),P=n=>[24+n.x*485,26+n.y*300],nodes=new Map(net.NODES.map(n=>[n.id,n]));
 nc.fillStyle='#091824';nc.fillRect(0,0,540,360);
 for(let i=0;i<net.EDGES.length;i++){const e=net.EDGES[i],a=P(nodes.get(e.u)),b=P(nodes.get(e.v)),f=st.edgeFlow[i],cap=st.edgeCap[i];if(e.backup)nc.setLineDash([5,4]);path(nc,[a,b],f>1e-8?'#77ccb0':'#314758',f>1e-8?1+5*f/Math.max(1,cap):.8);nc.setLineDash([]);}
 for(const n of net.NODES){const [x,y]=P(n),offline=st.offline.includes(n.id),v=n.kind==='zone'?st.zoneServed[n.id].served/st.zoneServed[n.id].demand:1;circle(nc,x,y,8,offline?'#c76b7c':n.kind==='zone'?(v>=.9?'#dfb76d':'#32788c'):'#8ac9c2','#18303c');txt(nc,x-12,y-13,n.id,'#e0e8e7',12);if(n.kind==='zone')txt(nc,x-12,y+23,Math.round(v*100)+'%','#f5ce88',12);}
 $('x-served').textContent=(100*st.served/st.demand).toFixed(1)+'%';$('x-worst').textContent=(100*minZone(st)).toFixed(1)+'%';
 for(const [id,v] of [['x-red',s.red],['x-storm',s.storm],['x-day',s.day],['x-demand',s.demand]]){$(id).value=v;$(id+'-v').textContent=v+(id==='x-day'?'':'%');}
 let detail=L('Solid lines carry flow; dashed lines are standby links.','เส้นทึบแสดงการไหล เส้นประคือทางสำรอง','បន្ទាត់ជាប់បង្ហាញលំហូរ បន្ទាត់ដាច់ជាផ្លូវបម្រុង។');
 if(s.pin){const p=stateFrom(net.stateAt(net.simulateEvent(config(s.pin.red,s.pin.storm,s.pin.demand)),s.day)),d=100*(minZone(st)-minZone(p));detail+=' '+L('Pinned comparison: least-served zone changes by ','เทียบโลกที่เก็บ: พื้นที่ต่ำสุดเปลี่ยน ','ប្រៀបធៀបពិភពរក្សា៖ តំបន់ទាបបំផុតប្រែប្រួល ')+(d>=0?'+':'')+d.toFixed(1)+' pp.';}
 $('x-net-note').textContent=detail;
}
function netRender(){if(s.mode==='net'){try{drawNet();}catch(e){$('x-status').textContent=e.message;}}}
function select(mode){stop();s.mode=mode;$('x-life').hidden=mode!=='life';$('x-net').hidden=mode!=='net';$('x-life-tab').setAttribute('aria-pressed',String(mode==='life'));$('x-net-tab').setAttribute('aria-pressed',String(mode==='net'));if(mode==='life')renderLife();else{buildAtlas();netRender();}}
$('x-life-tab').onclick=()=>select('life');$('x-net-tab').onclick=()=>select('net');
for(const [id,k] of [['x-red','red'],['x-storm','storm'],['x-day','day']])$(id).oninput=e=>{s[k]=Number(e.target.value);netRender();};
map.addEventListener('pointerup',e=>{const b=map.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*720,y=(e.clientY-b.top)/b.height*480;s.red=clamp(Math.floor((x-rect.x)/rect.w*21)*5,0,100);s.storm=clamp((30-Math.floor((y-rect.y)/rect.h*31))*3,0,90);netRender();});
map.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();if(e.key==='ArrowLeft')s.red=clamp(s.red-5,0,100);if(e.key==='ArrowRight')s.red=clamp(s.red+5,0,100);if(e.key==='ArrowUp')s.storm=clamp(s.storm+3,0,90);if(e.key==='ArrowDown')s.storm=clamp(s.storm-3,0,90);netRender();});
$('x-compare').onclick=()=>{s.pin={red:s.red,storm:s.storm,demand:s.demand};netRender();};
$('x-find').onclick=()=>{if(!atlas)return;const viable=atlas.filter(v=>v.worst>=.9-1e-9).sort((a,b)=>Math.abs(a.storm-s.storm)-Math.abs(b.storm-s.storm)||a.red-b.red);if(!viable.length){$('x-status').textContent=L('No tested world meets the criterion.','ไม่มีโลกที่ผ่านเกณฑ์','គ្មានពិភពដែលឆ្លងកម្រិត');return;}s.red=viable[0].red;s.storm=viable[0].storm;s.day=0;netRender();$('x-status').textContent=L('Selected viable grid point at day 0; storm loss may differ.','เลือกจุดที่ผ่านเกณฑ์วันที่ 0 ความเสียหายจากพายุอาจต่างกัน','បានជ្រើសចំណុចដែលឆ្លងកម្រិតនៅថ្ងៃ 0។ ការបាត់បង់ដោយព្យុះអាចខុស។');};
$('x-demand').oninput=e=>{s.demand=Number(e.target.value);buildAtlas();netRender();};
$('x-net-reset').onclick=()=>{Object.assign(s,{red:50,storm:36,day:0,demand:80,pin:null});buildAtlas();netRender();};
$('x-share').onclick=async()=>{const u=new URL(location.href);u.searchParams.set('world',JSON.stringify(s));u.searchParams.delete('p');u.hash='home';const b=$('x-share-url');b.value=u.href;b.hidden=false;try{await navigator.clipboard.writeText(b.value);$('x-status').textContent=L('Discovery copied.','คัดลอกแล้ว','បានចម្លង');}catch{b.focus();b.select();}};
new IntersectionObserver(e=>{active=e[0].isIntersecting;if(!active)stop();}).observe(root);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
new MutationObserver(()=>{if(s.mode==='life')renderLife();else netRender();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-lang']});
select(s.mode);
