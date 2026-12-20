(function(CV){"use strict";var U=CV.U,$=U.$,Store=CV.Store,Bus=CV.Bus,S=CV.ShellView;
/* Composição da aplicação: rotas, inicialização dos Models e Controllers. */
var ROUTES=[
 {key:"dash",slug:"dashboard",title:"Dashboard",icon:"dash"},
 {key:"lunch",slug:"almoco",title:"Horário de almoço",icon:"clock",group:"team",shared:true},
 {key:"birthdays",slug:"aniversarios",title:"Aniversários",icon:"cal",group:"team",shared:true},
 {key:"vacations",slug:"ferias",title:"Férias",icon:"cal",group:"team",shared:true},
 {key:"ret",slug:"retornos",title:"Retornos de Ligações",icon:"phone",group:"ops"},
 {key:"receipts",slug:"canhotos",title:"Canhotos de entrega",icon:"copy",group:"ops",shared:true},
 {key:"chk",slug:"checklist",aliases:["perguntas"],title:"Checklist de Investigação",icon:"list",group:"ops"},
 {key:"prz",slug:"tranche",title:"Tempo na Tranche",icon:"cal",group:"ops"},
 {key:"par",slug:"pareceres",title:"Biblioteca de Pareceres",icon:"copy",group:"tools"},
 {key:"kb",slug:"conhecimento",aliases:["base","titulos"],title:"Base de Conhecimento",icon:"book",group:"tools"},
 {key:"spreadsheets",slug:"solicitacao",aliases:["planilhas"],title:"Solicitação",icon:"mail",group:"tools"},
 {key:"position",slug:"posicao",title:"Posição",icon:"note",group:"tools"},
 {key:"receipt-management",slug:"gestao/canhotos",title:"Relatório de canhotos",icon:"chart",group:"management",shared:true},
 {key:"tend",slug:"tendencias",title:"Tendências",icon:"chart",group:"data"},
 {key:"his",slug:"historico",title:"Histórico",icon:"clock",group:"data"},
 {key:"priv",slug:"privacidade",title:"Privacidade e Dados",icon:"shield",group:"data"},
 {key:"account",slug:"conta",title:"Minha conta",icon:"shield",group:"access"},
 {key:"administration",slug:"administracao",title:"Usuários e permissões",icon:"edit",group:"access",shared:true}];
var GROUPS=[
 {key:"team",title:"Equipe",icon:"cal",open:true},
 {key:"ops",title:"Operação",icon:"list",open:true},
 {key:"tools",title:"Ferramentas",icon:"book"},
 {key:"management",title:"Gestão",icon:"chart",restricted:true,open:true},
 {key:"data",title:"Acompanhamento",icon:"chart"},
 {key:"access",title:"Acesso",icon:"shield",open:true}];
var CONTROLLERS=["Dashboard","Returns","Popup","Postit","Opinions","Scenarios","Tranche","Knowledge","Spreadsheets","Position","Trends","History","Privacy","Team","Receipts","Account"];
CV.App={start:function(){
 Bus.on("toast",function(m){S.toast(m)});   /* primeiro: avisos de corrupção/limpeza durante a inicialização precisam aparecer */
 CV.History.init();CV.Returns.init();CV.Docs.init();
 if(CV.Assistant.purgeLegacyKey())setTimeout(function(){Bus.emit("toast","Por segurança, a chave de API que versões anteriores guardavam neste navegador foi removida. Se ela foi usada aqui, revogue-a e crie outra no console da Anthropic.")},800);
 S.buildNav(ROUTES,GROUPS);
 var dark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;
 S.theme(Store.get(Store.KEYS.theme,dark?"dark":"light"));S.setCollapsed(Store.get(Store.KEYS.col,"0")==="1");
 Bus.on("route",function(r){S.show(r);Bus.emit("route:"+r.key,r)});
 Bus.on("team:session",function(){
  var session=CV.TeamApi.session;
  S.setAdministrationVisible(Boolean(!CV.TeamApi.recoveryPending&&session&&session.profile&&session.profile.active&&["admin","manager"].includes(session.profile.role)));
  S.setGroupVisible("management",CV.ReceiptEntries.canManage());
 });
 Bus.on("returns:changed",function(){S.badge(CV.Returns.due())});
 $("#mn").onclick=function(){var c=S.toggleMenu();if(c!==null)Store.set(Store.KEYS.col,c?"1":"0")};
 $("#ov").onclick=function(){S.closeMenu(true)};
 $("#sidebar").onclick=function(event){
  var link=event.target.closest("a[href]");
  var reopenCalendar=link?.dataset.k==="birthdays"&&$("#birthday-calendar")?.hidden===false
   &&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey;
  if(link&&link.hash===location.hash&&($("#app").classList.contains("open")||reopenCalendar)){
   event.preventDefault();
   CV.Router.resolve();
  }
 };
 document.addEventListener("keydown",function(event){
  if(event.key==="Escape"&&$("#app").classList.contains("open"))S.closeMenu(true);
 });
 if(window.matchMedia)window.matchMedia("(max-width:860px)").addEventListener?.("change",function(){S.closeMenu()});
 $("#th").onclick=function(){var t=S.isDark()?"light":"dark";S.theme(t);Store.set(Store.KEYS.theme,t)};
 CONTROLLERS.forEach(function(n){CV[n+"Controller"].init()});
 S.badge(CV.Returns.due());
 CV.TeamApi.start().then(function(){CV.Router.init(ROUTES)},function(){
  Bus.emit("toast","Não foi possível iniciar o acesso da equipe.");
  CV.Router.init(ROUTES);
 })}};
CV.App.start();
})(window.CV);
