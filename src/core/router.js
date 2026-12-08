(function(CV){"use strict";
/* Roteador por hash (#/slug): funciona em file://, mantém o botão Voltar e permite favoritar telas. */
CV.Router={routes:[],
 init:function(routes){var s=this;s.routes=routes;window.addEventListener("hashchange",function(){s.resolve()});s.resolve()},
 resolve:function(){
  var [slug,query]=location.hash.replace(/^#\/?/,"").split("?",2);
  var r=this.routes.find(function(x){return x.slug===slug||x.aliases?.includes(slug)})||this.routes[0];
  if(r.aliases?.includes(slug)){
   window.location.replace("#/"+r.slug+(query?"?"+query:""));
   return;
  }
  CV.Bus.emit("route",{...r,params:new URLSearchParams(query)});
 },
 go:function(key){var r=this.routes.find(function(x){return x.key===key});if(!r)return;if(location.hash==="#/"+r.slug)this.resolve();else location.hash="#/"+r.slug}
};})(window.CV);
