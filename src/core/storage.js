(function(CV){"use strict";
/* Camada de persistência. Os modelos só falam com CV.Store; o "adapter" abaixo é o único ponto que conhece o localStorage,
   então um adapter remoto (API + banco) pode ser plugado sem mexer em modelos, views ou controllers (ver docs/PERSISTENCIA.md). */
var localAdapter={
 get:function(k){return localStorage.getItem(k)},
 set:function(k,v){localStorage.setItem(k,v)},
 remove:function(k){localStorage.removeItem(k)},
 keys:function(){var o=[];for(var i=0;i<localStorage.length;i++)o.push(localStorage.key(i));return o}};
function say(m){if(CV.Bus)CV.Bus.emit("toast",m)}
CV.Store={
 KEYS:CV.Config.KEYS,adapter:localAdapter,lastError:null,
 get:function(k,d){try{var v=this.adapter.get(k);return v==null?d:v}catch(e){this.lastError=e;return d}},
 set:function(k,v){try{this.adapter.set(k,v);return true}catch(e){this.lastError=e;return false}},
 remove:function(k){try{this.adapter.remove(k)}catch(e){this.lastError=e}},
 /* lê JSON; se estiver corrompido, GUARDA uma cópia antes de devolver o padrão (evita perder o original ao regravar) */
 json:function(k,d){var raw=this.get(k,null);if(raw===null)return d;
  try{var v=JSON.parse(raw);return v==null?d:v}catch(e){this.quarantine(k,raw);return d}},
 quarantine:function(k,raw){var q=k+".corrompido."+Date.now(),self=this;
  if(this.set(q,raw)){
   var old=this.keys().filter(function(x){return x.indexOf(k+".corrompido.")===0}).sort();while(old.length>3)this.remove(old.shift());
   say("Os dados de “"+k+"” estavam corrompidos. Uma cópia foi guardada em “"+q+"” antes de continuar.")}
  else say("Os dados de “"+k+"” estão corrompidos e não foi possível guardar uma cópia (armazenamento cheio ou bloqueado).")},
 keys:function(){try{return this.adapter.keys()}catch(e){return[]}},
 snapshot:function(keys){var s={},self=this;keys.forEach(function(k){s[k]=self.get(k,null)});return s},
 /* grava vários valores de forma "tudo ou nada": se algum falhar, volta ao estado anterior */
 setMany:function(obj){var keys=Object.keys(obj),snap=this.snapshot(keys),self=this;
  for(var i=0;i<keys.length;i++){if(!this.set(keys[i],obj[keys[i]])){
   keys.forEach(function(k){if(snap[k]===null)self.remove(k);else self.set(k,snap[k])});
   return{ok:false,error:"não foi possível gravar “"+keys[i]+"” (armazenamento cheio ou bloqueado). Nada foi alterado."}}}
  return{ok:true}}
};})(window.CV);
