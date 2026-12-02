(function(CV){"use strict";var U=CV.U,Store=CV.Store,Bus=CV.Bus;
/* Model: histórico de análises e ações. */
CV.History={items:[],
 init:function(){var a=Store.json(Store.KEYS.hist,[]);this.items=Array.isArray(a)?a:[]},
 save:function(){if(!Store.set(Store.KEYS.hist,JSON.stringify(this.items)))Bus.emit("toast","Armazenamento local indisponível: os dados não serão mantidos.")},
 add:function(tipo,resumo,x){this.items.unshift(Object.assign({id:U.uid(),ts:new Date().toISOString(),tipo:tipo,resumo:resumo,cats:[],nivel:"",detalhes:""},x||{}));this.save();Bus.emit("history:changed")},
 remove:function(id){this.items=this.items.filter(function(h){return h.id!==id});this.save();Bus.emit("history:changed")},
 replaceAll:function(a){this.items=a;this.save();Bus.emit("history:changed")},
 byType:function(t){return this.items.filter(function(h){return h.tipo===t})},
 search:function(q){var n=U.norm(q);return this.items.filter(function(h){return U.norm(h.tipo+" "+h.resumo+" "+h.detalhes).includes(n)})},
 themeCount:function(t){return this.items.filter(function(h){return(h.cats||[]).includes(t)}).length},
 dayCount:function(d){return this.items.filter(function(h){return new Date(h.ts).toDateString()===d.toDateString()}).length}
};})(window.CV);
