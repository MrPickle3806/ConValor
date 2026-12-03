(function(CV){"use strict";var Bus=CV.Bus,H=CV.History,R=CV.Returns,V=CV.DashboardView;
/* Controller: monta os indicadores do Dashboard a partir dos Models. */
function render(){
 var T=H.byType("Tranche"),n=function(v){return T.filter(function(h){return h.nivel===v}).length};
 var kpis=[
  {label:"Retornos pendentes",value:R.pending().length,icon:"phone",color:"var(--ac)",sub:R.count("late")+" vencido(s)"},
  {label:"Retornos concluídos",value:R.items.filter(function(r){return r.feito}).length,icon:"ok",color:"var(--ok)",sub:"Na agenda de retornos"},
  {label:"NF-e analisadas",value:T.length,icon:"chart",color:"var(--ac)",sub:"Tempo na tranche"},
  {label:"Casos em atenção",value:n("atencao"),icon:"alert",color:"var(--wn)",sub:"Perto ou acima do esperado"},
  {label:"Casos suspeitos",value:n("suspeito"),icon:"search",color:"var(--rd)",sub:"Acima do limite de dias"}];
 var dist=[["normal","Normal","var(--ok)"],["atencao","Atenção","var(--wn)"],["suspeito","Suspeito","var(--rd)"]].map(function(d){var c=n(d[0]);return{label:d[1],color:d[2],count:c,pct:T.length?Math.round(c/T.length*100):0}});
 var dret=R.sorted(R.items.filter(function(r){var s=R.status(r);return s==="late"||s==="today"})).slice(0,6).map(function(r){return Object.assign({},r,{st:R.status(r)})});
 V.render({kpis:kpis,dist:dist,total:T.length,recent:H.items.slice(0,6),dret:dret,alerts:T.filter(function(h){return h.nivel==="suspeito"}).slice(0,5)})}
function renderAccess(){
 var api=CV.TeamApi;
 var pending=api.invitationPending||api.recoveryPending;
 var connected=api.session?.profile.active&&!pending;
 var $=CV.U.$;
 $("#dashboard-welcome").hidden=Boolean(connected);
 $("#dashboard-shortcuts").hidden=!connected;
 if(connected)return;
 var configured=api.configured();
 $("#dashboard-login").textContent=pending?"Concluir acesso":configured?"Entrar":"Ver acesso da equipe";
 $("#dashboard-access-hint").textContent=pending?"Conclua o acesso à sua conta para consultar os dados da equipe."
  :configured?"Entre para consultar horários de almoço, férias e canhotos."
  :"Peça ao administrador para configurar o acesso compartilhado.";
}
CV.DashboardController={init:function(){
 ["route:dash","history:changed","returns:changed"].forEach(function(e){Bus.on(e,render)});
 Bus.on("route:dash",renderAccess);
 Bus.on("team:session",renderAccess);
}};
})(window.CV);
