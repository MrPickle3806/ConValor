(function(CV){"use strict";var U=CV.U,Store=CV.Store,Bus=CV.Bus;
/* Model: agenda de retornos de ligações. Sempre relê o armazenamento antes de alterar (a janela do bloco de notas também grava). */
CV.Returns={items:[],
 init:function(){this.sync()},
 sync:function(){var a=Store.json(Store.KEYS.ret,[]);this.items=Array.isArray(a)?a:[]},
 save:function(){if(Store.set(Store.KEYS.ret,JSON.stringify(this.items)))return true;Bus.emit("toast","Não foi possível gravar os retornos (armazenamento cheio ou bloqueado). A alteração NÃO foi salva.");return false},
 changed:function(){Bus.emit("returns:changed")},
 get:function(id){return this.items.find(function(r){return r.id===id})},
 /* add/update validam os dados e devolvem {ok, errors, value}; nada é gravado se houver erro */
 add:function(o){this.sync();var r=CV.Validate.retorno(Object.assign({id:U.uid(),criado:new Date().toISOString()},o));if(!r.ok)return r;
  this.items.push(r.value);if(!this.save()){this.items.pop();return{ok:false,errors:["não foi possível gravar (armazenamento cheio ou bloqueado)"]}}this.changed();return r},
 update:function(id,o){this.sync();var cur=this.get(id);if(!cur)return{ok:false,errors:["retorno não encontrado"]};
  var r=CV.Validate.retorno(Object.assign({},cur,o,{id:cur.id}));if(!r.ok)return r;var bak=Object.assign({},cur);Object.assign(cur,r.value);
  if(!this.save()){Object.assign(cur,bak);return{ok:false,errors:["não foi possível gravar (armazenamento cheio ou bloqueado)"]}}this.changed();return r},
 toggle:function(id){this.sync();var r=this.get(id);if(!r)return null;r.feito=!r.feito;r.feitoEm=r.feito?new Date().toISOString():"";this.save();this.changed();return r},
 remove:function(id){this.sync();this.items=this.items.filter(function(r){return r.id!==id});this.save();this.changed()},
 replaceAll:function(a){this.items=a;var ok=this.save();this.changed();return ok},
 status:function(r){if(r.feito)return"done";if(!r.quando)return"pend";var d=new Date(r.quando),n=new Date();if(d<=n)return"late";return d.toDateString()===n.toDateString()?"today":"pend"},
 pending:function(){return this.items.filter(function(r){return!r.feito})},
 count:function(st){var s=this;return this.items.filter(function(r){return s.status(r)===st}).length},
 due:function(){return this.count("late")+this.count("today")},
 sorted:function(a){return a.slice().sort(function(x,y){return(x.feito-y.feito)||String(x.quando||"9999").localeCompare(String(y.quando||"9999"))||x.criado.localeCompare(y.criado)})}
};})(window.CV);
