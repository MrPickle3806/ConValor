(function(CV){"use strict";var C=CV.Config,A=CV.Assistant;
/* Serviço: cliente do servidor de IA do ConValor (server/). O navegador NUNCA fala com a Anthropic e NUNCA vê a chave de API.
   Tempo limite, validação da resposta, mensagens claras e proteção contra solicitações duplicadas (uma por operação). */
var busy={};
function fail(m){var e=new Error(m);e.friendly=true;return e}
function mapStatus(s){return s===401||s===403?"o servidor recusou o token de acesso":s===429?"muitas solicitações: aguarde um minuto":s===400||s===413?"o servidor recusou o pedido (dados inválidos ou grandes demais)":s===503?"a IA não está configurada no servidor":s===504?"a IA demorou demais para responder":"o servidor de IA não conseguiu responder (erro "+s+")"}
async function call(op,path,body){
 if(busy[op])throw fail("já existe uma solicitação em andamento");
 var cfg=A.cfg();if(!A.ready())throw fail("a IA não está ativada");
 busy[op]=true;var ac=new AbortController(),t=setTimeout(function(){ac.abort()},C.AI.timeoutMs);
 try{var h={"content-type":"application/json"};if(A.token)h.authorization="Bearer "+A.token;
  var r=await fetch(cfg.endpoint+path,{method:"POST",headers:h,body:JSON.stringify(body),signal:ac.signal});
  if(!r.ok)throw fail(mapStatus(r.status));
  var j;try{j=await r.json()}catch(e){throw fail("resposta do servidor fora do formato esperado")}
  return j}
 catch(e){if(e.friendly)throw e;if(e.name==="AbortError")throw fail("a IA demorou mais de "+Math.round(C.AI.timeoutMs/1000)+" s para responder");throw fail("não foi possível conectar ao servidor de IA em "+cfg.endpoint+" (ele está em execução?)")}
 finally{clearTimeout(t);busy[op]=false}}
function text(j,k){if(!j||typeof j[k]!=="string"||!j[k].trim())throw fail("resposta do servidor fora do formato esperado");return j[k].trim()}
CV.AiService={
 ask:async function(pergunta,res){var j=await call("ask","/api/ai/ask",{pergunta:pergunta,trechos:res.map(function(r){return{titulo:r.doc.titulo,fonte:r.doc.fonte.nome,texto:r.doc.texto}})});return text(j,"texto")},
 refine:async function(relato,contexto){var j=await call("refine","/api/ai/refine",{relato:relato,contexto:contexto});
  return{corrigido:typeof j.corrigido==="string"?j.corrigido:"",texto:text(j,"texto"),titulo:typeof j.titulo==="string"?j.titulo:""}},
 /* testa a conexão sem enviar dados do usuário */
 health:async function(){var cfg=A.cfg(),ac=new AbortController(),t=setTimeout(function(){ac.abort()},5000);
  try{var r=await fetch(cfg.endpoint+"/api/health",{signal:ac.signal});if(!r.ok)throw 0;var j=await r.json();return{ok:j&&j.ok===true,ia:!!(j&&j.ia)}}catch(e){return{ok:false,ia:false}}finally{clearTimeout(t)}}
};})(window.CV);
