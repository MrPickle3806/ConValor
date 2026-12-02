(function(CV){"use strict";var U=CV.U,$=U.$,Store=CV.Store,Bus=CV.Bus,H=CV.History,R=CV.Returns,D=CV.Docs,O=CV.Opinions,V=CV.Validate,L=CV.Config.LIMITS;
/* Controller: Privacidade, backup (formato versionado e com verificação de integridade), restauração segura e exclusão de dados. */
function toast(m){Bus.emit("toast",m)}
function build(){var p={historico:H.items,retornos:R.items,documentos:D.items,pareceres:O.items,bloco:Store.get(Store.KEYS.note,"")};
 return{formato:"convalor-backup",app:"ConValor",versao:3,exportado:new Date().toISOString(),integridade:V.checksum(JSON.stringify(p)),historico:p.historico,retornos:p.retornos,documentos:p.documentos,pareceres:p.pareceres,bloco:p.bloco}}
function backup(){U.download("convalor_backup_"+U.stamp()+".json","application/json",JSON.stringify(build(),null,2));toast("Backup exportado")}
/* restauração: valida TUDO antes de tocar nos dados, mostra o que será substituído, exige confirmação, baixa um backup de segurança
   e grava de forma "tudo ou nada" (se algo falhar, os dados atuais voltam ao que eram) */
function restore(file){
 if(file.size>L.backupBytes)return toast("Arquivo grande demais (máximo de "+Math.round(L.backupBytes/1048576)+" MB). Nada foi alterado.");
 var fr=new FileReader();
 fr.onload=function(){var d;try{d=JSON.parse(fr.result)}catch(e){return toast("Arquivo inválido: não é um JSON válido. Nada foi alterado.")}
  var v=V.backup(d);
  if(!v.ok)return toast("Backup recusado (nada foi alterado): "+v.errors.slice(0,3).join("; ")+(v.errors.length>3?" (+"+(v.errors.length-3)+" problemas)":""));
  var s=v.value;
  var msg="Restaurar este backup vai SUBSTITUIR os dados atuais:\n\n• Histórico: "+H.items.length+" → "+s.historico.length+"\n• Retornos: "+R.items.length+" → "+s.retornos.length+"\n• Documentos: "+D.items.length+" → "+s.documentos.length+"\n• Pareceres: "+O.items.length+" → "+(s.pareceres?s.pareceres.length:"(mantidos como estão)")+"\n\nUm backup dos dados atuais será baixado antes. Continuar?";
  if(!confirm(msg))return toast("Restauração cancelada. Nada foi alterado.");
  U.download("convalor_backup_antes_da_restauracao_"+U.stamp()+".json","application/json",JSON.stringify(build(),null,2));
  var kv={};kv[Store.KEYS.hist]=JSON.stringify(s.historico);kv[Store.KEYS.ret]=JSON.stringify(s.retornos);kv[Store.KEYS.docs]=JSON.stringify(s.documentos);kv[Store.KEYS.note]=s.bloco;
  if(s.pareceres)kv[Store.KEYS.par]=JSON.stringify(s.pareceres);
  var r=Store.setMany(kv);if(!r.ok)return toast("Restauração falhou: "+r.error);
  H.init();Bus.emit("history:changed");R.sync();R.changed();D.init();Bus.emit("docs:changed");if(s.pareceres){O.init();Bus.emit("opinions:changed")}
  toast("Backup restaurado: "+s.historico.length+" histórico, "+s.retornos.length+" retornos, "+s.documentos.length+" documentos")};
 fr.onerror=function(){toast("Não foi possível ler o arquivo. Nada foi alterado.")};fr.readAsText(file)}
function clearAll(){
 if(!confirm("Apagar TODOS os dados (histórico, retornos, documentos, pareceres, rascunhos, bloco de notas e configurações) deste navegador? Esta ação não pode ser desfeita. Considere exportar um backup antes."))return;
 Store.keys().filter(function(k){return/^(credops|convalor)_/.test(k)&&k!==Store.KEYS.theme&&k!==Store.KEYS.col}).forEach(function(k){Store.remove(k)});
 CV.Assistant.token="";H.items=[];Bus.emit("history:changed");R.items=[];R.changed();D.items=[];Bus.emit("docs:changed");O.items=O.defaults();O.save();Bus.emit("opinions:changed");
 toast("Todos os dados foram apagados")}
CV.PrivacyController={build:build,init:function(){
 $("#pv_bk").onclick=backup;$("#pv_rs").onclick=function(){$("#pv_file").click()};
 $("#pv_file").onchange=function(e){var f=e.target.files[0];if(f)restore(f);e.target.value=""};
 $("#pv_cl").onclick=clearAll}};
})(window.CV);
