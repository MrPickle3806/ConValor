(function(CV){"use strict";var U=CV.U,$=U.$,Bus=CV.Bus,T=CV.Tranche,M=CV.Maps,V=CV.TrancheView,last=null;
/* Controller: Tempo na Tranche (cálculo, rota e registro da situação). */
function toast(m){Bus.emit("toast",m)}
async function calc(){
 var f=V.read();if(!f.em)return toast("Informe a data de emissão da NF-e.");
 var ref=f.rf||U.today(),dias=T.diff(f.em,ref);if(isNaN(dias))return toast("Data inválida.");if(dias<0)return toast("A data de referência é anterior à emissão.");
 var lim=Math.max(1,Math.floor(+f.lim)||CV.Config.RULES.tranche.limiteDias.valor);
 V.busy(true);if(!(+f.km>0)&&f.ac&&f.as)toast("Consultando rota…");
 var e=await M.estimate(f.ac,f.as,+f.km||0);V.busy(false);
 var c=T.classify(dias,lim,e.rt);last=Object.assign({dias:dias,em:f.em,ref:ref,lim:lim,rt:e.rt},c);
 V.result(Object.assign({ac:f.ac,as:f.as,note:e.note},last));
 if(c.nv!=="normal")toast("Atenção: "+V.LAB[c.nv][1])}
function register(){
 if(!last)return toast("Calcule o tempo na tranche antes de registrar.");
 var g=V.readReg(),nf=V.read().nf;if(!(g.sac||g.cod))return toast("Informe o sacado (nome ou código) para registrar.");
 var lab=V.LAB[last.nv][0];
 var nota="NF-e"+(nf?" "+nf:"")+" emitida em "+U.fd(U.parseDate(last.em))+": "+last.dias+" dia(s) na tranche ("+lab+"). "+last.msgs.join(" ")+(last.rt?" Rota estimada: "+Math.round(last.rt.km)+" km, ~"+last.rt.h.toFixed(1)+" h.":"")+(g.ob?" Obs.: "+g.ob:"");
 if(g.ag){var rr=CV.Returns.add({cedente:g.ced,codigo:g.cod,sacado:g.sac,nota:nota,quando:g.qd});if(!rr.ok)return toast(rr.errors[0])}
 CV.History.add("Tranche",(g.sac||g.cod)+(g.ced?" ("+g.ced+")":"")+": "+last.dias+" dia(s) · "+lab,{nivel:last.nv,detalhes:nota+" [regras: "+(last.regras.map(function(x){return x.id+" ("+x.condicao+")"}).join("; ")||"nenhuma acionada")+"]"});
 V.clearReg();toast(g.ag?"Situação registrada e retorno criado na agenda":"Situação registrada no histórico")}
CV.TrancheController={init:function(){$("#z_rf").value=U.today();$("#z_go").onclick=calc;$("#z_rg").onclick=register}};
})(window.CV);
