(function(CV){"use strict";var U=CV.U,Bus=CV.Bus,R=CV.Returns,pw=null;
/* Controller: bloco de notas em janela separada. A janela conversa com a página por window.convalorApi (ou pelo localStorage). */
function open(){
 if(pw&&!pw.closed){pw.focus();return}
 var w=420,h=700;
 try{pw=window.open("","convalor_bloco","popup=yes,width="+w+",height="+h+",left="+Math.max(0,(window.screenX||0)+innerWidth-w-30)+",top="+Math.max(0,(window.screenY||0)+60)+",resizable=yes,scrollbars=yes")}catch(e){pw=null}
 if(!pw){Bus.emit("toast","O navegador bloqueou a janela separada. Permita pop-ups para este arquivo; usando o post-it interno.");Bus.emit("postit:toggle",true);return}
 Bus.emit("postit:toggle",false);
 pw.document.open();pw.document.write('<!DOCTYPE html><html lang="pt-BR">'+U.$("#pop-tpl").innerHTML+"</html>");pw.document.close();
 CV.ReceiptsController.mountPopup(pw.document.getElementById("popup-receipts"));
 pw.focus()
}
CV.PopupController={init:function(){
 window.convalorApi={
  list:function(){R.sync();return R.items.map(function(r){return Object.assign({},r)})},
  add:function(o){return R.add(o)},
  done:function(id){R.sync();var r=R.get(id);if(r&&!r.feito)CV.ReturnsController.toggle(id)}};
 U.$("#fab").onclick=open;U.$("#a_pop").onclick=open;
 document.addEventListener("keydown",function(e){if(e.altKey&&e.key.toLowerCase()==="n"){e.preventDefault();open()}})}};
})(window.CV);
