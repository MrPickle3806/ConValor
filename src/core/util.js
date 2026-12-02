(function(CV){"use strict";
var p2=function(n){return String(n).padStart(2,"0")};
CV.U={
 $:function(s,r){return(r||document).querySelector(s)},
 $$:function(s,r){return Array.from((r||document).querySelectorAll(s))},
 esc:function(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})},
 norm:function(s){return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")},
 cap:function(s){return s.charAt(0).toUpperCase()+s.slice(1)},
 uid:function(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)},
 today:function(){var d=new Date();return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate())},
 parseDate:function(v){var p=v.split("-").map(Number);return new Date(p[0],p[1]-1,p[2])},
 birthdayFields:function(dayValue,monthValue){
  if(!dayValue&&!monthValue)return {birthday_day:null,birthday_month:null};
  var day=Number(dayValue),month=Number(monthValue);
  if(!Number.isInteger(month)||month<1||month>12||!Number.isInteger(day)||day<1||day>new Date(2000,month,0).getDate())
   throw new Error("Informe um dia e um mês de aniversário válidos.");
  return {birthday_day:day,birthday_month:month};
 },
 fd:function(d){return d.toLocaleDateString("pt-BR")},
 fdt:function(iso){return new Date(iso).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})},
 lv:function(d){return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate())+"T"+p2(d.getHours())+":"+p2(d.getMinutes())},
 csv:function(rows){var q=function(v){var s=String(v==null?"":v);if(/^[=+\-@]/.test(s))s="'"+s;return'"'+s.replace(/"/g,'""')+'"'};return"\ufeff"+rows.map(function(r){return r.map(q).join(";")}).join("\r\n")},
 stamp:function(){return new Date().toISOString().slice(0,10)},
 download:function(name,mime,txt){var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([txt],{type:mime}));a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},1500)},
 copy:function(t){
  var ok=function(){CV.Bus.emit("toast","Copiado para a área de transferência")};
  var fb=function(){var x=document.createElement("textarea");x.value=t;document.body.appendChild(x);x.select();try{document.execCommand("copy")}catch(e){}x.remove();ok()};
  try{navigator.clipboard.writeText(t).then(ok,fb)}catch(e){fb()}},
 anim:function(){requestAnimationFrame(function(){requestAnimationFrame(function(){
  CV.U.$$("[data-w]").forEach(function(e){e.style.width=e.dataset.w+"%"});CV.U.$$("[data-h]").forEach(function(e){e.style.height=e.dataset.h+"%"})})})}
};})(window.CV=window.CV||{});
