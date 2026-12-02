(function(CV){"use strict";var U=CV.U,$=U.$,esc=U.esc,C=CV.Common;
/* View: Biblioteca de Pareceres. */
CV.OpinionsView={
 ctx:function(){var g=function(i){return $("#"+i).value.trim()},n=parseFloat(g("pc_val").replace(/\./g,"").replace(",",".")),fd=function(i){var x=$("#"+i).value;return x?U.fd(U.parseDate(x)):""},h=new Date().getHours();
  return{saudacao:h<12?"bom dia":h<18?"boa tarde":"boa noite",sacado:g("pc_sac"),codigo:g("pc_cod"),cedente:g("pc_ced"),valor:g("pc_val")&&isFinite(n)?n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}).replace(/\u00a0/g," "):"",dias:g("pc_dias"),tentativas:g("pc_tent"),setor:g("pc_set"),titulos:g("pc_tit"),vencimento:fd("pc_ven"),nf:g("pc_nf"),data:fd("pc_dt"),analista:g("pc_an")}},
 chips:function(cats,sel){$("#p_ch").innerHTML=["Todas"].concat(cats).map(function(k){return'<button class="chip'+(k===sel?" on":"")+'" data-k="'+esc(k)+'">'+esc(k)+"</button>"}).join("")},
 list:function(items,fill){$("#p_ls").innerHTML=items.length?items.map(function(p){
  return'<div class="pi" style="flex-wrap:wrap"><div style="flex:1;min-width:240px"><b style="color:var(--pr)">'+esc(p.titulo)+'</b> <span class="bd in">'+esc(p.cat)+"</span>"+(p.assunto?'<div class="mu">Assunto: '+esc(fill(p.assunto))+"</div>":"")+'<p style="white-space:pre-wrap;margin-top:6px">'+esc(fill(p.corpo))+'</p></div><div class="ra"><button class="ib" data-a="cb" data-id="'+esc(p.id)+'">Copiar texto</button><button class="ib" data-a="ce" data-id="'+esc(p.id)+'">Copiar e-mail</button><button class="ib" data-a="mt" data-id="'+esc(p.id)+'">Abrir e-mail</button><button class="ib" data-a="ed" data-id="'+esc(p.id)+'">Editar</button><button class="ib" data-a="rm" data-id="'+esc(p.id)+'" aria-label="Excluir parecer"><svg class="i" aria-hidden="true"><use href="#trash"/></svg></button></div></div>'}).join(""):C.empty("Nenhum parecer nesta categoria.")},
 cats:function(cats){$("#pe_cl").innerHTML=cats.map(function(c){return'<option value="'+esc(c)+'">'}).join("")},
 readForm:function(){return{cat:$("#pe_cat").value.trim(),titulo:$("#pe_ti").value.trim(),assunto:$("#pe_as").value.trim(),corpo:$("#pe_co").value.trim()}},
 fillForm:function(p){$("#pe_cat").value=p.cat;$("#pe_ti").value=p.titulo;$("#pe_as").value=p.assunto||"";$("#pe_co").value=p.corpo},
 clearForm:function(){["pe_cat","pe_ti","pe_as","pe_co"].forEach(function(i){$("#"+i).value=""})},
 editing:function(on){$("#pe_h").textContent=on?"Editar parecer":"Novo parecer";$("#pe_sv").lastChild.textContent=on?"Atualizar parecer":"Salvar parecer";$("#pe_cn").hidden=!on}
};})(window.CV);
