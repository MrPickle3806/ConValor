(function(CV){"use strict";var U=CV.U,$=U.$,esc=U.esc,C=CV.Common;
/* View: Dashboard Confirmação. */
CV.DashboardView={render:function(d){
 $("#kpis").innerHTML=d.kpis.map(function(k){return'<div class="card kpi" style="--c:'+k.color+'"><div class="ic"><svg class="i" style="width:22px;height:22px" aria-hidden="true"><use href="#'+k.icon+'"/></svg></div><div><b>'+k.value+"</b><span>"+esc(k.label)+'</span><div class="mu">'+esc(k.sub)+"</div></div></div>"}).join("");
 $("#dist").innerHTML=d.total?d.dist.map(function(x){return'<div class="dr"><span>'+x.label+'</span><div class="bar" style="--c:'+x.color+'"><i data-w="'+x.pct+'"></i></div><b>'+x.count+"</b></div>"}).join(""):C.empty("Nenhuma NF-e analisada ainda.");
 $("#recent").innerHTML=d.recent.length?d.recent.map(function(h){return'<div class="pi"><div><b>'+esc(h.tipo)+'</b><p class="mu">'+esc(h.resumo)+'</p></div><span class="mu">'+U.fdt(h.ts)+"</span></div>"}).join(""):C.empty("Sem atividade registrada.");
 $("#dret").innerHTML=d.dret.length?d.dret.map(function(r){var b=C.RSB[r.st];return'<div class="pi"><div><span class="bd '+b[0]+'">'+b[1]+"</span> <b>"+esc(r.sacado||r.codigo)+'</b> <span class="mu">'+esc(r.cedente)+'</span><p class="mu">'+esc(r.nota.length>120?r.nota.slice(0,117)+"…":r.nota)+'</p></div><span class="mu">'+(r.quando?U.fdt(r.quando):"")+"</span></div>"}).join(""):C.empty("Nenhum retorno vencido ou previsto para hoje.");
 $("#dal").innerHTML=d.alerts.length?d.alerts.map(function(h){return'<div class="pi"><div>'+C.nvBadge(h.nivel)+" <b>"+esc(h.resumo)+'</b><p class="mu">'+esc(h.detalhes)+'</p></div><span class="mu">'+U.fdt(h.ts)+"</span></div>"}).join(""):C.empty("Nenhum caso suspeito registrado.");
 U.anim()}};
})(window.CV);
