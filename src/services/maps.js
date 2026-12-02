(function(CV){"use strict";var C=CV.Config,R=C.RULES.transporte;
/* Serviço: geolocalização (Nominatim) e rota (OSRM). Isola a rede: tempo limite, validação das respostas e uma única consulta por vez. */
function fetchJson(url,ms){var ac=new AbortController(),t=setTimeout(function(){ac.abort()},ms);
 return fetch(url,{signal:ac.signal}).then(function(r){if(!r.ok)throw new Error("http "+r.status);return r.json()}).finally(function(){clearTimeout(t)})}
function finite(n){return typeof n==="number"&&isFinite(n)}
var inflight=null;
CV.Maps={
 hav:function(a,b){var t=function(x){return x*Math.PI/180},dl=t(b.lat-a.lat),dn=t(b.lon-a.lon),h=Math.pow(Math.sin(dl/2),2)+Math.cos(t(a.lat))*Math.cos(t(b.lat))*Math.pow(Math.sin(dn/2),2);return 12742*Math.asin(Math.sqrt(h))},
 geo:async function(q){var j=await fetchJson("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&accept-language=pt-BR&q="+encodeURIComponent(q),C.NET.geoTimeoutMs);
  if(!Array.isArray(j)||!j.length)throw new Error("endereço não encontrado");var lat=parseFloat(j[0].lat),lon=parseFloat(j[0].lon);
  if(!finite(lat)||!finite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)throw new Error("coordenadas inválidas");return{lat:lat,lon:lon}},
 route:async function(a,b){var j=await fetchJson("https://router.project-osrm.org/route/v1/driving/"+a.lon+","+a.lat+";"+b.lon+","+b.lat+"?overview=false",C.NET.routeTimeoutMs);
  var r=j&&Array.isArray(j.routes)&&j.routes[0];if(!r||!finite(r.distance)||!finite(r.duration)||!(r.distance>0)||!(r.duration>0))throw new Error("rota inválida");
  return{km:r.distance/1000,h:r.duration/3600*R.fatorCaminhao.valor}},
 /* devolve {rt, note}. rt = {km, h, manual?, aprox?} | null. Nunca lança: falhas viram "note" para o usuário. */
 estimate:function(ac,as,km){
  if(inflight)return inflight;
  inflight=this._estimate(ac,as,km).finally(function(){inflight=null});return inflight},
 _estimate:async function(ac,as,km){
  if(km>0){if(!finite(km)||km>C.LIMITS.kmMax)return{rt:null,note:"Distância informada inválida (máximo de "+C.LIMITS.kmMax+" km)."};return{rt:{km:km,h:km/R.velocidadeMediaKmh.valor,manual:true},note:""}}
  if(!(ac&&as))return{rt:null,note:""};
  try{var a=await this.geo(ac);await new Promise(function(r){setTimeout(r,C.NET.geoPausaMs)});var c=await this.geo(as);
   try{return{rt:await this.route(a,c),note:""}}catch(e){var k=this.hav(a,c)*1.3;return{rt:{km:k,h:k/R.velocidadeMediaKmh.valor,aprox:true},note:"O serviço de rotas não respondeu: usada a distância em linha reta × 1,3."}}}
  catch(e){var t=e&&e.name==="AbortError";return{rt:null,note:t?"O serviço de mapas demorou demais para responder. Cálculo feito sem rota; tente novamente ou informe a distância manual.":"Não foi possível localizar os endereços ou acessar o serviço de mapas (confira a internet e o preenchimento, ou informe a distância manual). Cálculo feito sem rota."}}}
};})(window.CV);
