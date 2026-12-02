(function(CV){"use strict";var U=CV.U,$=U.$,esc=U.esc,C=CV.Common;
/* View: aba Retornos de Ligações. */
var F={cedente:"a_ced",codigo:"a_cod",sacado:"a_sac",quando:"a_qd",nota:"a_not"};
CV.ReturnsView={
 read:function(){var o={};Object.keys(F).forEach(function(k){o[k]=$("#"+F[k]).value.trim()});o.quando=$("#a_qd").value;return o},
 fill:function(r){Object.keys(F).forEach(function(k){$("#"+F[k]).value=r[k]||""})},
 clear:function(){Object.keys(F).forEach(function(k){$("#"+F[k]).value=""})},
 setQuando:function(v){$("#a_qd").value=v},
 setEditing:function(on){$("#a_svt").textContent=on?"Atualizar retorno":"Salvar retorno";$("#a_cn").hidden=!on},
 filters:function(cn,active){var F=[["pend","Pendentes"],["late","Vencidos"],["today","Hoje"],["done","Concluídos"],["all","Todos"]];
  $("#a_fl").innerHTML=F.map(function(f){return'<button class="chip'+(f[0]===active?" on":"")+'" data-f="'+f[0]+'">'+f[1]+" ("+cn[f[0]]+")</button>"}).join("")},
 list:function(items,st){$("#a_ls").innerHTML=items.length?items.map(function(r){var s=st(r),b=C.RSB[s];
  return'<div class="ri '+s+'"><div style="flex:1;min-width:220px"><b>'+esc(r.sacado||"(sem nome)")+' </b><span class="bd '+b[0]+'">'+b[1]+'</span><div class="mu">Cód. '+esc(r.codigo||"—")+" · Cedente: "+esc(r.cedente||"—")+"</div><p>"+esc(r.nota)+'</p><div class="mu">Retornar: '+(r.quando?U.fdt(r.quando):"sem horário definido")+" · Criado em "+U.fdt(r.criado)+(r.feito?" · Concluído em "+U.fdt(r.feitoEm):"")+'</div></div><div class="ra"><button class="ib" data-a="done" data-id="'+esc(r.id)+'">'+(r.feito?"Reabrir":"Concluir")+'</button><button class="ib" data-a="edit" data-id="'+esc(r.id)+'">Editar</button><button class="ib" data-a="copy" data-id="'+esc(r.id)+'">Copiar</button><button class="ib" data-a="del" data-id="'+esc(r.id)+'" aria-label="Excluir"><svg class="i" aria-hidden="true"><use href="#trash"/></svg></button></div></div>'}).join(""):C.empty("Nenhum retorno nesta visualização.")}
};})(window.CV);
