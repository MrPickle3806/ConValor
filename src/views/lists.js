(function(CV){"use strict";var U=CV.U,$=U.$,$$=U.$$,esc=U.esc,C=CV.Common;
/* Views menores: Cenários, Conhecimento, Tendências e Histórico. */
CV.ScenariosView={
 fill:function(SC){var o=Object.keys(SC).map(function(k){return'<option value="'+k+'">'+esc(SC[k][0])+"</option>"}).join("");$("#q_sc").innerHTML=o;$("#c_sc").innerHTML=o},
 questions:function(q){$("#q_ls").innerHTML=q.map(function(x,i){return'<div class="pi"><p><b>'+(i+1)+".</b> "+esc(x)+"</p></div>"}).join("")},
 checklist:function(c){$("#c_ls").innerHTML=c.map(function(x,i){return'<label class="tc"><input type="checkbox" data-i="'+i+'"><span>'+esc(x)+"</span></label>"}).join("")},
 checks:function(){return $$("input",$("#c_ls")).map(function(x){return x.checked})},
 progress:function(d,t){$("#c_pb").style.width=Math.round(d/t*100)+"%";$("#c_pt").textContent=d+" de "+t+" etapas concluídas"}};
CV.TrendsView={render:function(names,counts,days){var mx=Math.max.apply(null,[1].concat(counts)),sm=counts.reduce(function(a,b){return a+b},0),m2=Math.max.apply(null,[1].concat(days.map(function(d){return d.n})));
 $("#tr_b").innerHTML=names.map(function(t,i){return"<div><b>"+counts[i]+'</b><i data-h="'+Math.round(counts[i]/mx*100)+'"></i><span>'+t+"</span></div>"}).join("");
 $("#tr_p").innerHTML=names.map(function(t,i){var p=sm?Math.round(counts[i]/sm*100):0;return'<div class="dr"><span>'+t+'</span><div class="bar"><i data-w="'+p+'"></i></div><b>'+p+"%</b></div>"}).join("")+(sm?"":C.empty("Sem ocorrências registradas."));
 $("#tr_d").innerHTML=days.map(function(d){return"<div><b>"+(d.n||"")+'</b><i data-h="'+Math.round(d.n/m2*100)+'"></i><span>'+d.label+"</span></div>"}).join("");U.anim()}};
CV.HistoryView={rows:function(L){$("#h_tb").innerHTML=L.length?L.map(function(h){return"<tr><td>"+U.fdt(h.ts)+'</td><td><span class="bd in">'+esc(h.tipo)+"</span></td><td>"+esc(h.resumo)+(h.detalhes?'<div class="mu">'+esc(h.detalhes.length>220?h.detalhes.slice(0,217)+"…":h.detalhes)+"</div>":"")+"</td><td>"+C.nvBadge(h.nivel)+'</td><td><button class="ib" data-d="'+esc(h.id)+'" aria-label="Excluir registro"><svg class="i" aria-hidden="true"><use href="#trash"/></svg></button></td></tr>'}).join(""):'<tr><td colspan="5" class="em">Nenhum registro encontrado.</td></tr>'}};
})(window.CV);
