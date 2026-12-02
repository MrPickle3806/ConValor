(function(CV){"use strict";var U=CV.U,$=U.$,esc=U.esc,C=CV.Common;
/* View: Base de Conhecimento (assistente, artigos e documentos próprios). */
var BADGE={oficial:["ok","Fonte oficial consultada"],secundaria:["in","Fonte secundária"],conferir:["wn","Conferir no portal oficial"],interno:["in","Orientação interna"]};
function src(f){return f&&f.url?'<a href="'+esc(f.url)+'" target="_blank" rel="noopener">'+esc(f.nome)+"</a>":esc(f?f.nome:"")}
CV.KnowledgeView={
 suggestions:function(L){$("#as_sg").innerHTML=L.map(function(q){return'<button class="chip" data-q="'+esc(q)+'">'+esc(q)+"</button>"}).join("")},
 msg:function(role,text,docs,note){var el=document.createElement("div");el.className="msg "+role;
  var h='<div class="txt">'+esc(text)+"</div>";
  if(role==="a"&&docs&&docs.length)h+='<div class="src">Fontes: '+docs.map(function(d){return esc(d.titulo)+" — "+src(d.fonte)}).join(" · ")+"</div>";
  if(note)h+='<div class="src">'+esc(note)+"</div>";
  if(role==="a"&&docs)h+='<button class="ib" data-cp style="margin-top:8px">Copiar resposta</button>';
  el.innerHTML=h;$("#as_log").appendChild(el);$("#as_log").scrollTop=$("#as_log").scrollHeight;return el},
 drop:function(el){if(el&&el.parentNode)el.parentNode.removeChild(el)},
 cats:function(cats,sel){$("#k_ct").innerHTML=["Todas"].concat(cats).map(function(c){return'<button class="chip'+(c===sel?" on":"")+'" data-c="'+esc(c)+'">'+esc(c)+"</button>"}).join("")},
 articles:function(L){$("#k_ls").innerHTML=L.length?L.map(function(k){var b=BADGE[k.nivel]||BADGE.interno;return'<div class="pi"><div><b style="color:var(--pr)">'+esc(k.titulo)+'</b> <span class="bd '+b[0]+'">'+b[1]+"</span><p>"+esc(k.texto)+'</p><div class="mu">Fonte: '+src(k.fonte)+"</div></div></div>"}).join(""):C.empty("Nenhum artigo encontrado.")},
 portais:function(L){$("#k_pt").innerHTML="Portais oficiais para conferência: "+L.map(src).join(" · ")},
 docs:function(L){$("#d_ls").innerHTML=L.length?L.map(function(d){return'<div class="pi"><div><b>'+esc(d.titulo)+'</b><div class="mu">'+d.texto.length.toLocaleString("pt-BR")+" caracteres · adicionado em "+U.fdt(d.criado)+'</div></div><button class="ib" data-d="'+esc(d.id)+'" aria-label="Excluir documento"><svg class="i" aria-hidden="true"><use href="#trash"/></svg></button></div>'}).join(""):C.empty("Nenhum documento próprio adicionado.")},
 readDoc:function(){return{titulo:$("#d_ti").value.trim(),texto:$("#d_tx").value.trim()}},
 fillDoc:function(t,x){$("#d_ti").value=t;$("#d_tx").value=x},clearDoc:function(){$("#d_ti").value="";$("#d_tx").value="";$("#d_fl").value=""},
 fillAI:function(c){$("#ai_ep").value=c.endpoint;$("#ai_on").checked=c.on;$("#ai_tk").value=CV.Assistant.token},
 readAI:function(){return{endpoint:$("#ai_ep").value.trim(),token:$("#ai_tk").value.trim(),on:$("#ai_on").checked}}
};})(window.CV);
