(function(CV){"use strict";var U=CV.U,$=U.$,Bus=CV.Bus,K=CV.Knowledge,A=CV.Assistant,S=CV.AiService,D=CV.Docs,H=CV.History,V=CV.KnowledgeView;
/* Controller: assistente de dúvidas (busca local + IA opcional), artigos e documentos próprios. */
var cat="Todas",SUG=["Como saber se o MDF-e foi encerrado?","O que é a chave de acesso e como ler os 44 dígitos?","O sacado diz que não recebeu a mercadoria. O que verifico?","O que significa desconhecimento da operação?","Qual a diferença entre NF-e e CT-e?"];
function toast(m){Bus.emit("toast",m)}
async function ask(q){q=q.trim();if(!q)return;V.msg("u",q);$("#as_q").value="";
 var res=K.search(q,5),local=K.answer(q,res);
 if(!local){V.msg("a","Não encontrei isso na base de conhecimento. Tente outras palavras ou adicione um documento sobre o assunto em “Meus documentos”. Para dúvidas fiscais, consulte também os portais oficiais da Fazenda.",[]);H.add("Consulta",q,{detalhes:"Sem resultado na base"});return}
 var txt=local,note="",top=res.slice(0,3).map(function(r){return r.doc});
 if(A.ready()){var w=V.msg("a","Consultando a IA…",null);
  try{txt=await S.ask(q,res);note="Resposta redigida por IA a partir dos trechos da base (pode conter erros: confira nas fontes)."}catch(e){note="IA indisponível ("+e.message+"). Mostrando a resposta da busca local."}
  V.drop(w)}
 V.msg("a",txt,top,note);H.add("Consulta",q,{detalhes:txt.slice(0,300)})}
function renderArticles(){var q=$("#k_q").value.trim(),L;
 if(q)L=K.search(q,12).map(function(r){return r.doc});else L=CV.Data.KB;
 if(cat!=="Todas")L=L.filter(function(k){return k.cat===cat});
 var cats=[];CV.Data.KB.forEach(function(k){if(cats.indexOf(k.cat)<0)cats.push(k.cat)});
 V.cats(cats,cat);V.articles(L)}
function addDoc(){var d=V.readDoc(),r=D.add(d.titulo,d.texto,30);if(!r.ok)return toast(r.errors[0]);V.clearDoc();toast("Documento adicionado à base")}
function onFile(e){var f=e.target.files[0];if(!f)return;if(f.size>CV.Config.LIMITS.documento)return toast("Arquivo grande demais (máximo de "+Math.round(CV.Config.LIMITS.documento/1000)+" KB de texto).");
 var fr=new FileReader();
 fr.onload=function(){var t=String(fr.result);
  if(/\.json$/i.test(f.name)){var j;try{j=JSON.parse(t)}catch(x){return toast("JSON inválido.")}
   var arr=Array.isArray(j)?j:j&&j.documentos;
   if(Array.isArray(arr)){var r=D.addMany(arr,30);V.clearDoc();return toast(r.added+" documento(s) importado(s)"+(r.errors.length?"; "+r.errors.length+" item(ns) recusado(s): "+r.errors[0]:""))}}
  V.fillDoc(f.name.replace(/\.[^.]+$/,""),t);toast("Arquivo carregado. Revise e clique em Adicionar à base.")};
 fr.onerror=function(){toast("Não foi possível ler o arquivo.")};fr.readAsText(f)}
CV.KnowledgeController={init:function(){
 V.suggestions(SUG);V.portais(CV.Data.KB_PORTAIS);V.fillAI(A.cfg());V.docs(D.items);renderArticles();
 $("#as_go").onclick=function(){ask($("#as_q").value)};
 $("#as_q").onkeydown=function(e){if(e.key==="Enter")ask($("#as_q").value)};
 $("#as_sg").onclick=function(e){var b=e.target.closest("[data-q]");if(b)ask(b.dataset.q)};
 $("#as_log").onclick=function(e){var b=e.target.closest("[data-cp]");if(b)U.copy(b.parentNode.querySelector(".txt").textContent)};
 $("#k_q").oninput=renderArticles;
 $("#k_ct").onclick=function(e){var b=e.target.closest("[data-c]");if(b){cat=b.dataset.c;renderArticles()}};
 $("#d_sv").onclick=addDoc;$("#d_fl").onchange=onFile;
 $("#d_ls").onclick=function(e){var b=e.target.closest("[data-d]");if(b&&confirm("Excluir este documento da base?"))D.remove(b.dataset.d)};
 Bus.on("docs:changed",function(){V.docs(D.items)});
 $("#ai_sv").onclick=function(){var c=V.readAI();if(!A.validEndpoint(c.endpoint))return toast("Endereço do servidor inválido (use http:// ou https://).");
  A.token=c.token;if(!A.saveCfg({endpoint:c.endpoint,on:c.on}))return toast("Não foi possível salvar a configuração.");toast(c.on?"IA ativada. O token, se informado, vale só nesta aba.":"Configuração salva (IA desativada)")};
 $("#ai_test").onclick=async function(){var c=V.readAI();if(!A.validEndpoint(c.endpoint))return toast("Endereço do servidor inválido.");A.token=c.token;A.saveCfg({endpoint:c.endpoint,on:$("#ai_on").checked});
  toast("Testando conexão…");var h=await S.health();toast(!h.ok?"Sem resposta do servidor de IA em "+c.endpoint:h.ia?"Servidor de IA conectado e com a chave configurada.":"Servidor conectado, mas SEM chave configurada (defina ANTHROPIC_API_KEY no servidor).")}}};
})(window.CV);
