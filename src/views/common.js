(function(CV){"use strict";var U=CV.U;
/* View: peças visuais compartilhadas. */
var NV={normal:["ok","Normal"],baixo:["ok","Baixo"],atencao:["wn","Atenção"],suspeito:["rd","Suspeito"],ok:["ok","Sem indícios"]};
CV.Common={
 nvBadge:function(n){return NV[n]?'<span class="bd '+NV[n][0]+'">'+NV[n][1]+"</span>":""},
 RSB:{late:["rd","Vencido"],today:["wn","Hoje"],pend:["in","Pendente"],done:["ok","Concluído"]},
 empty:function(t){return'<div class="em">'+U.esc(t)+"</div>"}
};})(window.CV);
