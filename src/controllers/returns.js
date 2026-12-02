(function(CV){"use strict";var U=CV.U,Store=CV.Store,Bus=CV.Bus,R=CV.Returns,H=CV.History,V=CV.ReturnsView,$=U.$;
/* Controller: agenda de retornos (formulário, filtros, ações, lembretes e sincronia com a janela do bloco de notas). */
var filter="pend",editId=null,notified={};
function toast(m){Bus.emit("toast",m)}
function render(){
 var q=U.norm($("#a_q").value),cn={pend:R.pending().length,late:R.count("late"),today:R.count("today"),done:R.items.filter(function(r){return r.feito}).length,all:R.items.length};
 V.filters(cn,filter);
 V.list(R.sorted(R.items.filter(function(r){return(filter==="all"||(filter==="pend"?!r.feito:R.status(r)===filter))&&U.norm([r.cedente,r.codigo,r.sacado,r.nota].join(" ")).includes(q)})),function(r){return R.status(r)})}
function toggle(id){var r=R.toggle(id);if(r&&r.feito)H.add("Retorno","Retorno concluído: "+(r.sacado||r.codigo)+(r.cedente?" ("+r.cedente+")":""),{detalhes:r.nota})}
function reset(){V.clear();editId=null;V.setEditing(false)}
function save(){var o=V.read();
  var res=editId?R.update(editId,o):R.add(o);if(!res.ok)return toast(res.errors[0]);
 if(editId)delete notified[editId];toast(editId?"Retorno atualizado":"Retorno salvo");reset()}
function onAction(e){var b=e.target.closest("[data-a]");if(!b)return;R.sync();var r=R.get(b.dataset.id);if(!r)return;
 switch(b.dataset.a){
  case"done":toggle(r.id);break;
  case"edit":V.fill(r);editId=r.id;V.setEditing(true);window.scrollTo(0,0);break;
  case"copy":U.copy("Cedente: "+(r.cedente||"—")+" | Cód. sacado: "+(r.codigo||"—")+" | Sacado: "+(r.sacado||"—")+" | Retornar: "+(r.quando?U.fdt(r.quando):"sem horário")+" | Anotação: "+r.nota);break;
  case"del":if(confirm("Excluir este retorno?")){R.remove(r.id);if(editId===r.id)reset()}break}}
function exportCsv(){if(!R.items.length)return toast("Não há retornos para exportar.");
 var rows=[["Cedente","Código do sacado","Nome do sacado","Anotação","Retornar em","Status","Criado em"]].concat(R.items.map(function(r){return[r.cedente,r.codigo,r.sacado,r.nota,r.quando?U.fdt(r.quando):"",CV.Common.RSB[R.status(r)][1],U.fdt(r.criado)]}));
 U.download("convalor_retornos_"+U.stamp()+".csv","text/csv;charset=utf-8",U.csv(rows));toast("CSV de retornos exportado")}
function tick(){R.items.forEach(function(r){if(!r.feito&&r.quando&&new Date(r.quando)<=new Date()&&!notified[r.id]){notified[r.id]=1;toast("Hora de retornar: "+(r.sacado||r.codigo))}})}
CV.ReturnsController={toggle:toggle,init:function(){
 Bus.on("returns:changed",render);Bus.on("route:ret",render);
 $("#a_fl").onclick=function(e){var b=e.target.closest("[data-f]");if(b){filter=b.dataset.f;render()}};
 $("#a_q").oninput=render;$("#a_sv").onclick=save;$("#a_cn").onclick=reset;$("#a_ls").onclick=onAction;$("#a_ex").onclick=exportCsv;
 U.$$("[data-q]").forEach(function(b){b.onclick=function(){var v=b.dataset.q;if(v==="0")V.setQuando("");else if(v==="amanha"){var d=new Date();d.setDate(d.getDate()+1);d.setHours(9,0,0,0);V.setQuando(U.lv(d))}else V.setQuando(U.lv(new Date(Date.now()+36e5)))}});
 R.items.forEach(function(r){if(R.status(r)==="late")notified[r.id]=1});
 var l=R.count("late");if(l)setTimeout(function(){toast("Você tem "+l+" retorno(s) vencido(s) para fazer")},600);
 setInterval(function(){tick();Bus.emit("returns:changed")},30000);
 /* sincroniza com a janela do bloco de notas (mesmo armazenamento) */
 window.addEventListener("storage",function(e){if(e.key===Store.KEYS.ret){R.sync();R.changed()}});
 setInterval(function(){if(Store.get(Store.KEYS.ret,"[]")!==JSON.stringify(R.items)){R.sync();R.changed()}},1000);
 render()}};
})(window.CV);
