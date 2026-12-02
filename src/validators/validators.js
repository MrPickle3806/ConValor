(function(CV){"use strict";var L=CV.Config.LIMITS;
/* Validadores reutilizáveis: cada função devolve {ok, errors[], value} e NUNCA altera o dado recebido.
   value é a versão normalizada (strings aparadas, campos opcionais preenchidos). */
var NIVEIS=["","normal","baixo","medio","alto","atencao","suspeito","critico","ok"];
function isDate(v){return typeof v==="string"&&v.length>=10&&!isNaN(Date.parse(v))}
function str(o,k,max,errs,req,label,pre){var v=o[k];if(v==null)v="";if(typeof v==="number"&&isFinite(v))v=String(v);
 if(typeof v!=="string"){errs.push(pre+label+": deve ser texto");return""}
 v=v.trim();if(req&&!v)errs.push(pre+label+": obrigatório");if(v.length>max){errs.push(pre+label+": máximo de "+max+" caracteres");return v.slice(0,max)}return v}
function id(o,errs,pre){var v=o.id;if(v==null||v==="")return CV.U.uid();if(typeof v!=="string"||v.length>L.id||!/^[\w#:.\-]+$/.test(v)){errs.push(pre+"id inválido");return CV.U.uid()}return v}
function res(errs,value){return{ok:errs.length===0,errors:errs,value:value}}
var V=CV.Validate={
 isDate:isDate,
 checksum:function(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return("00000000"+h.toString(16)).slice(-8)},   /* FNV-1a: detecta arquivo corrompido, não adulteração */
 retorno:function(o,pre){pre=pre||"";var e=[];if(!o||typeof o!=="object")return res([pre+"registro inválido"],null);
  var v={id:id(o,e,pre),cedente:str(o,"cedente",L.curto,e,false,"cedente",pre),codigo:str(o,"codigo",L.curto,e,false,"código do sacado",pre),sacado:str(o,"sacado",L.curto,e,false,"sacado",pre),nota:str(o,"nota",L.nota,e,true,"anotação",pre)};
  if(!v.sacado&&!v.codigo)e.push(pre+"informe o sacado (nome ou código)");
  v.criado=o.criado==null||o.criado===""?new Date().toISOString():o.criado;if(!isDate(v.criado))e.push(pre+"data de criação inválida");
  v.quando=o.quando==null?"":String(o.quando);if(v.quando&&!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?$/.test(v.quando)||v.quando&&isNaN(Date.parse(v.quando)))e.push(pre+"data/hora do retorno inválida");
  v.feito=o.feito===true;if(o.feito!=null&&typeof o.feito!=="boolean")e.push(pre+"“feito” deve ser verdadeiro ou falso");
  v.feitoEm=o.feitoEm==null?"":String(o.feitoEm);if(v.feitoEm&&!isDate(v.feitoEm))e.push(pre+"data de conclusão inválida");
  return res(e,v)},
 historico:function(o,pre){pre=pre||"";var e=[];if(!o||typeof o!=="object")return res([pre+"registro inválido"],null);
  var v={id:id(o,e,pre),tipo:str(o,"tipo",L.tipo,e,true,"tipo",pre),resumo:str(o,"resumo",L.resumo,e,false,"resumo",pre),detalhes:str(o,"detalhes",L.detalhes,e,false,"detalhes",pre)};
  v.ts=o.ts;if(!isDate(v.ts))e.push(pre+"data/hora inválida");
  v.nivel=o.nivel==null?"":String(o.nivel);if(NIVEIS.indexOf(v.nivel)<0)e.push(pre+"nível inválido");
  v.cats=Array.isArray(o.cats)?o.cats.filter(function(x){return typeof x==="string"&&x.length<=L.tipo}).slice(0,10):[];if(o.cats!=null&&!Array.isArray(o.cats))e.push(pre+"temas inválidos");
  if(o.score!=null){if(typeof o.score==="number"&&isFinite(o.score))v.score=o.score;else e.push(pre+"score inválido")}
  return res(e,v)},
 documento:function(o,pre,minTexto){pre=pre||"";var e=[];if(!o||typeof o!=="object")return res([pre+"registro inválido"],null);
  var v={id:id(o,e,pre),titulo:str(o,"titulo",L.curto,e,true,"título",pre),texto:str(o,"texto",L.documento,e,true,"texto",pre)};
  if(minTexto&&v.texto&&v.texto.length<minTexto)e.push(pre+"texto: mínimo de "+minTexto+" caracteres");
  v.criado=o.criado==null||o.criado===""?new Date().toISOString():o.criado;if(!isDate(v.criado))e.push(pre+"data inválida");
  return res(e,v)},
 parecer:function(o,pre){pre=pre||"";var e=[];if(!o||typeof o!=="object")return res([pre+"registro inválido"],null);
  var v={id:id(o,e,pre),cat:str(o,"cat",L.cat,e,false,"categoria",pre)||"Outros",titulo:str(o,"titulo",L.curto,e,true,"título",pre),assunto:str(o,"assunto",L.assunto,e,false,"assunto",pre),corpo:str(o,"corpo",L.corpo,e,true,"texto",pre)};
  if(v.corpo&&v.corpo.length<10)e.push(pre+"texto: mínimo de 10 caracteres");
  v.origem=o.origem==="padrao"?"padrao":"meu";return res(e,v)},
 lista:function(arr,fn,nome,e,ids){var out=[];if(!Array.isArray(arr)){e.push(nome+": deve ser uma lista");return out}
  if(arr.length>L.itens){e.push(nome+": mais de "+L.itens+" itens");return out}
  arr.forEach(function(x,i){var r=fn(x,nome+" #"+(i+1)+": ");if(!r.ok){r.errors.forEach(function(m){e.push(m)})}else{if(ids[r.value.id])e.push(nome+" #"+(i+1)+": id duplicado");ids[r.value.id]=1;out.push(r.value)}});return out},
 /* valida o arquivo de backup inteiro ANTES de qualquer alteração */
 backup:function(b){var e=[],out={};
  if(!b||typeof b!=="object"||Array.isArray(b))return{ok:false,errors:["o arquivo não tem a estrutura de um backup do ConValor"]};
  if(b.app!=="ConValor")return{ok:false,errors:["não é um backup do ConValor (campo “app” ausente ou diferente)"]};
  if(![2,3].includes(b.versao))return{ok:false,errors:["versão de backup não suportada: "+String(b.versao)+" (suportadas: 2 e 3)"]};
  var self=this,ids={};
  out.historico=this.lista(b.historico,function(x,p){return self.historico(x,p)},"histórico",e,{});
  out.retornos=this.lista(b.retornos,function(x,p){return self.retorno(x,p)},"retornos",e,{});
  out.documentos=b.documentos==null?[]:this.lista(b.documentos,function(x,p){return self.documento(x,p)},"documentos",e,{});
  out.pareceres=b.pareceres==null?null:this.lista(b.pareceres,function(x,p){return self.parecer(x,p)},"pareceres",e,{});
  out.bloco=b.bloco==null?"":b.bloco;if(typeof out.bloco!=="string"||out.bloco.length>L.bloco)e.push("bloco de notas inválido ou grande demais");
  if(b.versao===3){var calc=this.checksum(JSON.stringify({historico:b.historico,retornos:b.retornos,documentos:b.documentos,pareceres:b.pareceres,bloco:b.bloco}));
   if(b.integridade!==calc)e.push("verificação de integridade falhou: o arquivo foi alterado ou está corrompido")}
  return{ok:e.length===0,errors:e,value:out}}
};})(window.CV);
