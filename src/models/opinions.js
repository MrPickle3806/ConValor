(function(CV){"use strict";var U=CV.U,Store=CV.Store,Bus=CV.Bus;
/* Model: biblioteca de pareceres (editável). Cada parecer tem categoria, título, assunto de e-mail e corpo com campos {sacado}, {cedente}, {nf}, {valor}, {data}, {analista}. */
CV.Opinions={items:[],
 init:function(){var a=Store.json(Store.KEYS.par,null),v=Store.get(Store.KEYS.parv,"0");
  if(!Array.isArray(a)){this.items=this.defaults();this.save()}
  else if(v!==this.VERSION){this.items=this.defaults().concat(a.filter(function(p){return p.origem!=="padrao"}));this.save()}   /* troca os modelos padrão antigos, preserva os do usuário */
  else this.items=a;
  Store.set(Store.KEYS.parv,this.VERSION)},
 VERSION:"3",
 defaults:function(){return CV.Data.PAR.map(function(p){return Object.assign({origem:"padrao"},p)})},
 save:function(){if(Store.set(Store.KEYS.par,JSON.stringify(this.items)))return true;Bus.emit("toast","Não foi possível gravar os pareceres (armazenamento cheio ou bloqueado). A alteração NÃO foi salva.");return false},
 changed:function(){this.save();Bus.emit("opinions:changed")},
 get:function(id){return this.items.find(function(p){return p.id===id})},
 cats:function(){var c=[];this.items.forEach(function(p){if(c.indexOf(p.cat)<0)c.push(p.cat)});return c},
 add:function(o){var r=CV.Validate.parecer(Object.assign({id:U.uid(),origem:"meu"},o,{origem:"meu"}));if(!r.ok)return r;this.items.push(r.value);this.changed();return r},
 update:function(id,o){var p=this.get(id);if(!p)return{ok:false,errors:["parecer não encontrado"]};var r=CV.Validate.parecer(Object.assign({},p,o,{id:p.id,origem:p.origem}));if(!r.ok)return r;Object.assign(p,r.value);this.changed();return r},
 remove:function(id){this.items=this.items.filter(function(p){return p.id!==id});this.changed()},
 replaceAll:function(a){this.items=a;this.changed()},
 restore:function(){var self=this,n=0;this.defaults().forEach(function(d){if(!self.get(d.id)){self.items.push(d);n++}});if(n)this.changed();return n},
 /* troca {campo} pelos dados do caso; campos vazios permanecem visíveis para o analista completar */
 fill:function(t,ctx){return String(t||"").replace(/\{(\w+)\}/g,function(m,k){return ctx&&ctx[k]?ctx[k]:m})},
 /* aceita JSON ([{cat,titulo,assunto,corpo}] ou {pareceres:[...]}) ou texto em blocos separados por ---:
    "# Categoria > Título" / "Assunto: ..." / corpo */
 parse:function(text){text=String(text||"").trim();if(!text)return[];var out=[];
  if(text[0]==="["||text[0]==="{"){var j;try{j=JSON.parse(text)}catch(e){return null}var a=Array.isArray(j)?j:j.pareceres;if(!Array.isArray(a))return null;
   a.forEach(function(x){if(x&&x.titulo&&x.corpo)out.push({cat:String(x.cat||"Outros"),titulo:String(x.titulo),assunto:String(x.assunto||""),corpo:String(x.corpo)})});return out}
  text.split(/^\s*-{3,}\s*$/m).forEach(function(b){var L=b.split("\n").map(function(l){return l.replace(/\s+$/,"")}),cat="Outros",ti="",as="",body=[];
   L.forEach(function(l){var m;if(!ti&&(m=l.match(/^\s*#\s*(.+?)\s*>\s*(.+)$/))){cat=m[1];ti=m[2]}else if(!ti&&(m=l.match(/^\s*#\s*(.+)$/))){ti=m[1]}else if(!as&&(m=l.match(/^\s*assunto\s*:\s*(.+)$/i))){as=m[1]}else body.push(l)});
   var corpo=body.join("\n").trim();if(corpo||ti)out.push({cat:cat,titulo:ti||corpo.slice(0,40),assunto:as,corpo:corpo})   /* blocos curtos NÃO são descartados em silêncio: o validador os recusa com mensagem */});
  return out},
 /* importa [{cat,titulo,assunto,corpo}] validando cada item; devolve {added, errors} */
 importMany:function(list){var self=this,added=0,errors=[];list.forEach(function(o,i){var r=CV.Validate.parecer(Object.assign({id:U.uid()},o,{origem:"meu"}),"item "+(i+1)+": ");if(r.ok){self.items.push(r.value);added++}else r.errors.forEach(function(m){errors.push(m)})});
  if(added)this.changed();return{added:added,errors:errors}}
};})(window.CV);
