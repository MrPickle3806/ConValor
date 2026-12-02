(function(CV){"use strict";var U=CV.U,$=U.$,Bus=CV.Bus,O=CV.Opinions,V=CV.OpinionsView,PC=CV.Data.PC,Store=CV.Store,sel="Todas",editId=null;
/* Controller: Biblioteca de Pareceres (preencher campos, copiar, abrir e-mail, editar, importar/exportar). */
function toast(m){Bus.emit("toast",m)}
function fill(t){return O.fill(t,V.ctx())}
function render(){var cats=O.cats();if(sel!=="Todas"&&cats.indexOf(sel)<0)sel="Todas";V.chips(cats,sel);V.cats(cats);
 V.list(O.items.filter(function(p){return sel==="Todas"||p.cat===sel}),fill)}
function mail(p){var s=fill(p.assunto),b=fill(p.corpo);return{subject:s,body:b,full:(s?"Assunto: "+s+"\n\n":"")+b}}
function log(p,how){var t=fill(p.corpo);CV.History.add("Parecer",p.cat+": "+t.slice(0,80)+(t.length>80?"…":""),{cats:PC[p.cat]?[PC[p.cat]]:[],detalhes:how+" | "+t})}
function reset(){V.clearForm();editId=null;V.editing(false)}
function onAction(e){var b=e.target.closest("[data-a]");if(!b)return;var p=O.get(b.dataset.id);if(!p)return;var m=mail(p);
 switch(b.dataset.a){
  case"cb":U.copy(m.body);log(p,"Copiado (texto)");break;
  case"ce":U.copy(m.full);log(p,"Copiado (e-mail)");break;
  case"mt":{var url="mailto:?subject="+encodeURIComponent(m.subject)+"&body="+encodeURIComponent(m.body);
   if(url.length>1900)toast("Texto longo demais para abrir direto no e-mail: use “Copiar e-mail”.");
   else{var a=document.createElement("a");a.href=url;document.body.appendChild(a);a.click();a.remove();log(p,"Aberto no e-mail")}break}
  case"ed":V.fillForm(p);editId=p.id;V.editing(true);$("#pe_h").scrollIntoView&&$("#pe_h").scrollIntoView();break;
  case"rm":if(confirm("Excluir este parecer?")){O.remove(p.id);if(editId===p.id)reset()}break}}
function save(){var f=V.readForm(),r=editId?O.update(editId,f):O.add(f);if(!r.ok)return toast(r.errors[0]);toast(editId?"Parecer atualizado":"Parecer salvo");reset()}
function download(name,mime,txt){U.download(name,mime,txt)}
CV.OpinionsController={init:function(){
 O.init();
 $("#pc_dt").value=U.today();$("#pc_an").value=Store.get("convalor_analista","");
 $("#pc_an").addEventListener("input",function(){Store.set("convalor_analista",$("#pc_an").value)});
 ["pc_sac","pc_cod","pc_ced","pc_val","pc_dias","pc_tent","pc_set","pc_tit","pc_ven","pc_nf","pc_dt","pc_an"].forEach(function(i){$("#"+i).addEventListener("input",render)});
 Bus.on("opinions:changed",render);
 $("#p_ch").onclick=function(e){var b=e.target.closest("[data-k]");if(b){sel=b.dataset.k;render()}};
 $("#p_ls").onclick=onAction;$("#pe_sv").onclick=save;$("#pe_cn").onclick=reset;
 $("#pi_go").onclick=function(){var r=O.parse($("#pi_tx").value);if(r===null)return toast("Não consegui ler: JSON inválido.");if(!r.length)return toast("Nada para importar. Use blocos separados por --- com “# Categoria > Título”.");
  var imp=O.importMany(r);toast(imp.added+" parecer(es) importado(s)"+(imp.errors.length?"; "+imp.errors.length+" recusado(s): "+imp.errors[0]:""));if(!imp.errors.length)$("#pi_tx").value=""};
 $("#pi_ex").onclick=function(){download("convalor_pareceres_"+U.stamp()+".json","application/json",JSON.stringify(O.items.map(function(p){return{cat:p.cat,titulo:p.titulo,assunto:p.assunto,corpo:p.corpo}}),null,2));toast("Pareceres exportados")};
 $("#pi_rs").onclick=function(){var n=O.restore();toast(n?n+" parecer(es) padrão restaurado(s)":"Todos os pareceres padrão já estão na biblioteca")};
 render()}};
})(window.CV);
