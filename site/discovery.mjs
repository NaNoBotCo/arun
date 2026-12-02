// Shared pure primitives for ARUN discovery continuity. Public city centres, not GPS.
export const CITY_POINTS = Object.freeze([
  Object.freeze({id:'phnom-penh',lat:11.56,lon:104.93}),
  Object.freeze({id:'kampong-cham',lat:11.99,lon:105.46}),
  Object.freeze({id:'siem-reap',lat:13.36,lon:103.86}),
  Object.freeze({id:'battambang',lat:13.10,lon:103.20}),
  Object.freeze({id:'vientiane',lat:17.97,lon:102.60}),
  Object.freeze({id:'chiang-mai',lat:18.79,lon:98.99})
]);
const rad=Math.PI/180;
const deg=1/rad;
const bearing=x=>((x%360)+360)%360;
// Declination and local solar hour come from existing E01. Flat, unobstructed ground.
// Do not display near-horizon results: small geometry errors produce huge shadow errors.
export function shadowFromSolar(lat,declination,solarHour,height=1){
  if(![lat,declination,solarHour,height].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(declination)>90||solarHour<0||solarHour>24||height<=0||height>1000) throw new RangeError('Invalid solar geometry inputs');
  const p=lat*rad,d=declination*rad,h=(solarHour-12)*15*rad;
  const east=-Math.cos(d)*Math.sin(h);
  const north=Math.cos(p)*Math.sin(d)-Math.sin(p)*Math.cos(d)*Math.cos(h);
  const up=Math.sin(p)*Math.sin(d)+Math.cos(p)*Math.cos(d)*Math.cos(h);
  const elevation=Math.asin(Math.max(-1,Math.min(1,up)))*deg;
  if(elevation<5)return {status:elevation<=0?'night':'low-sun',elevation,metres:null,bearing:null};
  const horizontal=Math.hypot(east,north);
  if(horizontal<1e-9)return {status:'overhead',elevation,metres:0,bearing:null};
  return {status:'calculated',elevation,metres:height*horizontal/up,bearing:bearing(Math.atan2(-east,-north)*deg)};
}
// Public-only, whitelisted cross-surface context. Exact position must remain local.
export function publicContext(cityId,epoch){
  const city=CITY_POINTS.find(x=>x.id===cityId);
  if(!city||!Number.isInteger(epoch)||epoch<Date.UTC(2000,0,1)||epoch>=Date.UTC(2100,0,1))return null;
  return {v:1,city:city.id,lat:city.lat,lon:city.lon,epoch,kind:'calculated'};
}
export function decodePublicContext(value){
  if(!value||value.v!==1)return null;
  return publicContext(value.city,value.epoch);
}
