(function(CV){"use strict";var U=CV.U,$=U.$,$$=U.$$,esc=U.esc;
/* View: estrutura da página (menu, título, tema, avisos). */
function icon(name){
 return '<svg class="i" aria-hidden="true"><use href="#'+name+'"/></svg>';
}
function navLink(route){
 var title=esc(route.title), isAdmin=route.key==="administration";
 var badge=route.key==="ret"?'<b class="nb" id="nb" aria-label="Retornos vencidos ou de hoje"></b>':"";
 return '<a class="nv" href="#/'+route.slug+'" data-k="'+route.key+'" aria-label="'+title+'" title="'+title+'"'+(isAdmin?" hidden":"")+'>'+icon(route.icon)+'<span class="lb">'+title+'</span>'+badge+'</a>';
}
CV.ShellView={
 buildNav:function(routes,groups){
  var ungrouped=routes.filter(function(r){return !r.group}).map(navLink).join("");
  var sections=groups.map(function(group){
   var title=esc(group.title);
   var links=routes.filter(function(r){return r.group===group.key}).map(navLink).join("");
   return '<details class="nav-group" data-nav-group="'+group.key+'"'+(group.restricted?" hidden":"")+(group.open?" open":"")+'><summary class="nav-group-label" title="'+title+'" aria-label="'+title+'">'+icon(group.icon)+'<span class="lb">'+title+'</span></summary><div class="nav-links">'+links+'</div></details>';
  }).join("");
  $("#nav").innerHTML=ungrouped+sections;
 },
 setAdministrationVisible:function(visible){$('#nav [data-k="administration"]').hidden=!visible},
 setGroupVisible:function(key,visible){$('#nav [data-nav-group="'+key+'"]').hidden=!visible},
 show:function(r){
  var app=$("#app"),title=$("#ttl");
  var moveFocus=app.classList.contains("open")||(app.dataset.view&&app.dataset.view!==r.key);
  app.dataset.view=r.key;
  $$(".view").forEach(function(v){v.hidden=v.id!=="v-"+r.key});
  $$(".nv").forEach(function(a){
   var on=a.dataset.k===r.key;
   a.classList.toggle("on",on);
   if(on){
    a.setAttribute("aria-current","page");
    var group=a.closest(".nav-group");
    if(group)group.open=true;
   }else a.removeAttribute("aria-current");
  });
  var t=r.title==="Dashboard"?"Dashboard Confirmação":r.title;
  title.textContent=t;
  document.title=t+" · ConValor";
  $("#team-data-scope").hidden=!r.shared;
  this.closeMenu();
  if(moveFocus)title.focus({preventScroll:true});
  window.scrollTo(0,0);
 },
 badge:function(n){var b=$("#nb");if(!b)return;b.textContent=n;b.classList.toggle("on",n>0)},
 theme:function(t){document.documentElement.dataset.theme=t},
 isDark:function(){return document.documentElement.dataset.theme==="dark"},
 isMobile:function(){return!!(window.matchMedia&&window.matchMedia("(max-width:860px)").matches)},
 syncMenu:function(){
  var app=$("#app");
  var expanded=this.isMobile()?app.classList.contains("open"):!app.classList.contains("col");
  $("#mn").setAttribute("aria-expanded",String(expanded));
 },
 toggleMenu:function(){
  var app=$("#app");
  if(this.isMobile()){
   if(app.classList.contains("open"))this.closeMenu(true);
   else{
    app.classList.add("open");
    this.syncMenu();
    ($('.nv[aria-current="page"]:not([hidden], [hidden] *)')||$(".brand")).focus();
   }
   return null;
  }
  var collapsed=app.classList.toggle("col");
  this.syncMenu();
  return collapsed;
 },
 setCollapsed:function(c){$("#app").classList.toggle("col",c);this.syncMenu()},
 closeMenu:function(restoreFocus){
  var app=$("#app"),wasOpen=app.classList.contains("open");
  app.classList.remove("open");
  this.syncMenu();
  if(wasOpen&&restoreFocus)$("#mn").focus();
 },
 toast:function(m){var t=$("#toast");t.textContent=m;t.classList.add("on");clearTimeout(this._t);this._t=setTimeout(function(){t.classList.remove("on")},2400)}
};})(window.CV);
