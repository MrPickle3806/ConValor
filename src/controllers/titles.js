(function(CV){"use strict";var U=CV.U,$=U.$,Bus=CV.Bus,V=CV.TitlesView,A=CV.Assistant,S=CV.AiService,Store=CV.Store,CPKEY="convalor_copilot_url",CPDEF="https://m365.cloud.microsoft/chat/?titleId=T_11deae36-6b8b-7816-8a9c-0a602664562e";
/* Controller: Reescritor e Títulos (autocorrige o relato, reescreve em linguagem corporativa e indica o título). */
function ctx(f){var NX={r:"retornar o contato",a:"aguardar retorno do sacado",c:"solicitar documentação ao cedente",e:"encaminhar para investigação"};return"data "+(f.dt?U.fd(U.parseDate(f.dt)):"não informada")+"; canal "+f.cn+(f.who?"; interlocutor "+f.who:"")+(f.nx?"; próximo passo: "+NX[f.nx]:"")}
function prompt(f){return"Corrija a ortografia e a pontuação do relato abaixo, reescreva em linguagem corporativa e objetiva (sem inventar fatos, datas, valores ou nomes) e indique um título operacional em maiúsculas no formato CATEGORIA - DETALHE.\nContexto: "+ctx(f)+"\n\nRelato:\n"+f.raw}
function openCopilot(f){var url=($("#t_cpl").value||CPDEF).trim();if(!/^https:\/\//i.test(url))return Bus.emit("toast","O link do Copilot precisa começar com https://");
 U.copy(prompt(f));window.open(url,"_blank","noopener");Bus.emit("toast","Pedido copiado: cole no Copilot com Ctrl+V")}
CV.TitlesController={init:function(){
 $("#t_dt").value=U.today();$("#t_cpl").value=Store.get(CPKEY,CPDEF);
 $("#t_cpl").addEventListener("change",function(){var v=$("#t_cpl").value.trim();if(/^https:\/\//i.test(v)){Store.set(CPKEY,v);Bus.emit("toast","Link do Copilot salvo")}else Bus.emit("toast","O link precisa começar com https://")});
 $("#t_go").onclick=async function(){var f=V.read();if(!f.raw)return Bus.emit("toast","Escreva ou cole o relato.");
  if(CV.Speller.ready)await CV.Speller.ready;
  var r=CV.Rules.process(f.raw,f),rows=[["Título principal",r.main],["Título completo",r.full],["Texto corporativo",r.texto],["Texto corrigido (seu relato, com ortografia e pontuação ajustadas)",r.corrigido]];
  V.result(rows,r.mudancas,A.ready());
  $("#t_out").onclick=async function(e){var b=e.target.closest("[data-i]");if(b)return U.copy(rows[+b.dataset.i][1]);
   var k=e.target.closest("[data-keep]");if(k){CV.Speller.addWord(k.dataset.keep);return $("#t_go").onclick()}
   var cp=e.target.closest("[data-ai]");if(cp)return U.copy(cp.getAttribute("data-ai"));
   if(e.target.closest("#t_cop"))return openCopilot(f);
   if(e.target.closest("#t_ai")){V.busy(true);try{V.ai(await S.refine(f.raw,ctx(f)))}catch(x){$("#t_aiout").innerHTML='<p class="mu">IA indisponível ('+U.esc(x.message)+"). Use o resultado acima.</p>"}V.busy(false)}
   if(e.target.closest("#t_rt")){$("#a_not").value=r.texto;$("#a_sac").value=f.sac;$("#a_ced").value=f.ced;CV.Router.go("ret");Bus.emit("toast","Texto levado para o formulário de retornos")}};
  CV.History.add("Título",r.full,{cats:r.cats,detalhes:"Original: "+f.raw+" | Corrigido: "+r.corrigido+" | Reescrito: "+r.texto})}}};
})(window.CV);
