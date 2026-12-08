(function(CV){"use strict";var U=CV.U,Store=CV.Store,Bus=CV.Bus;
/* Model: documentos do próprio usuário (texto), indexados junto com a base de conhecimento. */
CV.Docs={items:[],
 init:function(){var a=Store.json(Store.KEYS.docs,[]);this.items=Array.isArray(a)?a:[]},
 save:function(){if(Store.set(Store.KEYS.docs,JSON.stringify(this.items)))return true;Bus.emit("toast","Não foi possível gravar os documentos (armazenamento cheio ou bloqueado). A alteração NÃO foi salva.");return false},
 add:function(titulo,texto,minTexto){var r=CV.Validate.documento({titulo:titulo,texto:texto},"",minTexto);if(!r.ok)return r;
  this.items.push(r.value);if(!this.save()){this.items.pop();return{ok:false,errors:["não foi possível gravar (armazenamento cheio ou bloqueado)"]}}Bus.emit("docs:changed");return r},
 /* importa uma lista [{titulo,texto}] validando cada item; devolve {added, errors} */
 addMany:function(list,minTexto){var added=[],errors=[],self=this;(Array.isArray(list)?list:[]).forEach(function(x,i){var r=CV.Validate.documento(x,"item "+(i+1)+": ",minTexto);if(r.ok)added.push(r.value);else r.errors.forEach(function(m){errors.push(m)})});
  if(added.length){var n=this.items.length;this.items=this.items.concat(added);if(!this.save()){this.items.length=n;return{added:0,errors:["não foi possível gravar (armazenamento cheio ou bloqueado)"]}}Bus.emit("docs:changed")}
  return{added:added.length,errors:errors}},
 remove:function(id){this.items=this.items.filter(function(d){return d.id!==id});this.save();Bus.emit("docs:changed")},
 replaceAll:function(a){this.items=a;var ok=this.save();Bus.emit("docs:changed");return ok},
 /* quebra cada documento em trechos de até ~900 caracteres para a busca */
 chunks:function(){var out=[];this.items.forEach(function(d){
  var parts=[];String(d.texto).split(/\n{2,}/).forEach(function(p){(p.length>900?p.match(/[\s\S]{1,800}(?:\s|$)/g)||[p]:[p]).forEach(function(x){parts.push(x)})});
  var buf="",n=0,flush=function(){if(buf.trim()){n++;out.push({id:d.id+"#"+n,documentId:d.id,cat:"Meus documentos",titulo:d.titulo+" (trecho "+n+")",texto:buf.trim(),fonte:{nome:"Documento próprio: "+d.titulo,url:""},nivel:"interno",chaves:[]})}buf=""};
  parts.forEach(function(p){if(buf.length+p.length>900)flush();buf+=(buf?"\n\n":"")+p});flush()});return out}
};})(window.CV);
