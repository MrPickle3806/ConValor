(function(CV){"use strict";var U=CV.U,$=U.$,H=CV.History,Bus=CV.Bus;
/* Controller: Histórico e exportação (CSV/JSON). */
function render(){CV.HistoryView.rows(H.search($("#h_q").value))}
function csv(){if(!H.items.length)return Bus.emit("toast","Não há registros para exportar.");
 var rows=[["Data","Tipo","Resumo","Nível","Temas","Detalhes"]].concat(H.items.map(function(h){return[new Date(h.ts).toLocaleString("pt-BR"),h.tipo,h.resumo,h.nivel,(h.cats||[]).join(", "),h.detalhes]}));
 U.download("convalor_analises_"+U.stamp()+".csv","text/csv;charset=utf-8",U.csv(rows));Bus.emit("toast","CSV exportado")}
function json(){if(!H.items.length)return Bus.emit("toast","Não há registros para exportar.");U.download("convalor_analises_"+U.stamp()+".json","application/json",JSON.stringify(H.items,null,2));Bus.emit("toast","JSON exportado")}
CV.HistoryController={init:function(){
 Bus.on("history:changed",render);Bus.on("route:his",render);$("#h_q").oninput=render;
 $("#xc").onclick=$("#h_c").onclick=csv;$("#xj").onclick=$("#h_j").onclick=json;
 $("#h_tb").onclick=function(e){var b=e.target.closest("[data-d]");if(b)H.remove(b.dataset.d)};
 $("#h_x").onclick=function(){if(!H.items.length)return Bus.emit("toast","O histórico já está vazio.");if(confirm("Apagar todo o histórico local? Esta ação não pode ser desfeita.")){H.replaceAll([]);Bus.emit("toast","Histórico apagado")}};
 render()}};
})(window.CV);
