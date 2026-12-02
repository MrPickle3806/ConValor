(function(CV){"use strict";var U=CV.U,$=U.$,V=CV.ScenariosView,SC=CV.Data.SC;
/* Controller: Perguntas Inteligentes e Checklist de Investigação (mesmos cenários). */
function renderQ(){V.questions(SC[$("#q_sc").value][2])}
function renderC(){var s=SC[$("#c_sc").value];V.checklist(s[3]);progress()}
function progress(){var c=V.checks();V.progress(c.filter(Boolean).length,c.length)}
CV.ScenariosController={init:function(){
 V.fill(SC);$("#q_sc").onchange=renderQ;$("#c_sc").onchange=renderC;
 $("#c_ls").onchange=progress;
 $("#q_cp").onclick=function(){var s=SC[$("#q_sc").value],t=s[2].map(function(q,i){return(i+1)+". "+q}).join("\n");U.copy(t);CV.History.add("Perguntas","Perguntas para o cenário: "+s[0],{cats:s[1]?[s[1]]:[],detalhes:t})};
 $("#c_sv").onclick=function(){var s=SC[$("#c_sc").value],c=V.checks();CV.History.add("Checklist",s[0]+": "+c.filter(Boolean).length+"/"+c.length+" etapas concluídas",{cats:s[1]?[s[1]]:[],detalhes:s[3].map(function(x,i){return(c[i]?"[x] ":"[ ] ")+x}).join(" | ")});CV.Bus.emit("toast","Checklist registrado")};
 renderQ();renderC()}};
})(window.CV);
