(function(CV){"use strict";var $=CV.U.$,V=CV.ScenariosView,SC=CV.Data.SC;
/* Controller: Checklist de Investigação. */
function renderC(){var s=SC[$("#c_sc").value];V.checklist(s[2]);progress()}
function progress(){var c=V.checks();V.progress(c.filter(Boolean).length,c.length)}
CV.ScenariosController={init:function(){
 V.fill(SC);$("#c_sc").onchange=renderC;
 $("#c_ls").onchange=progress;
 CV.Bus.on("route:chk",function(route){
  var scenario=route.params.get("cenario"),select=$("#c_sc");
  if(scenario&&Object.hasOwn(SC,scenario)&&select.value!==scenario){select.value=scenario;renderC()}
 });
 $("#c_sv").onclick=function(){var s=SC[$("#c_sc").value],c=V.checks();CV.History.add("Checklist",s[0]+": "+c.filter(Boolean).length+"/"+c.length+" etapas concluídas",{cats:s[1]?[s[1]]:[],detalhes:s[2].map(function(x,i){return(c[i]?"[x] ":"[ ] ")+x}).join(" | ")});CV.Bus.emit("toast","Checklist registrado")};
 renderC()}};
})(window.CV);
