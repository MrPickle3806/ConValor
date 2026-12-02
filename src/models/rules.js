(function(CV){"use strict";var U=CV.U;
/* Model: motor de regras do Reescritor e Títulos: autocorreção, reescrita corporativa e título (tabela em data/rules.js). */
var FIX={nao:"não",vc:"você",vcs:"vocês",pq:"porque",pk:"porque",tb:"também",tbm:"também",q:"que",hj:"hoje",amanha:"amanhã",ja:"já",ate:"até",entao:"então",mto:"muito",msm:"mesmo",msg:"mensagem",ctt:"contato",whats:"WhatsApp",whatsapp:"WhatsApp",wpp:"WhatsApp",zap:"WhatsApp",email:"e-mail","e-mail":"e-mail",emial:"e-mail",nf:"NF",nfe:"NF-e","nf-e":"NF-e",mdfe:"MDF-e","mdf-e":"MDF-e",cte:"CT-e","ct-e":"CT-e",danfe:"DANFE",cnpj:"CNPJ",fidc:"FIDC",qprof:"Qprof",intregue:"entregue",emtregue:"entregue",recebeo:"recebeu",reconhese:"reconhece",pagamneto:"pagamento",solicitaram:"solicitaram"};
CV.Rules={
 /* autocorreção: abreviações, acentos (-ção), siglas, espaços, pontuação e maiúsculas */
 corrigir:function(raw,changes){
  return String(raw).replace(/\r/g,"").split("\n").map(function(l){
   l=l.replace(/\s+/g," ").trim();if(!l)return"";
   l=l.replace(/[A-Za-zÀ-ÿ0-9\-]+/g,function(w,off,str){var f=FIX[w.toLowerCase()];
    if(!f&&w.length>4&&/[a-z]cao$/i.test(w))f=w.slice(0,-3)+"ção";
    else if(!f&&w.length>5&&/[a-z]coes$/i.test(w))f=w.slice(0,-4)+"ções";
    if(f){if(/^[A-ZÀ-Ý]/.test(w)&&/^[a-zà-ý]/.test(f)&&w.slice(1)===w.slice(1).toLowerCase())f=f.charAt(0).toUpperCase()+f.slice(1)}
    else{var start=/(^|[.!?]\s+|^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\s*[-–]\s*)$/.test(str.slice(0,off));f=CV.Speller.correct(w,start)}
    if(!f||f===w)return w;
    if(changes&&!changes.some(function(c){return c[0]===w}))changes.push([w,f]);
    return f});
   l=l.replace(/\s+([,.;:!?])/g,"$1").replace(/([,;:!?])(?=[A-Za-zÀ-ÿ])/g,"$1 ");
   l=l.replace(/(^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\s*[-–]\s*|^|[.!?]\s+)([a-zà-ÿ])/g,function(x,a,b){return a+b.toUpperCase()});
   if(!/[.!?:]$/.test(l)&&l.length>20)l+=".";
   return l}).join("\n")},
 /* corrige, reescreve e titula em uma só passada */
 process:function(raw,o){o=o||{};var mud=[],c=this.corrigir(raw,mud),r=this.rewrite(c,o),t=this.title(c,o),cats=r.cats.slice();t.cats.forEach(function(x){if(cats.indexOf(x)<0)cats.push(x)});
  return{corrigido:c,texto:r.txt,main:t.main,full:t.full,cats:cats,mudancas:mud}},
 match:function(n){return CV.Data.RL.filter(function(r){return r[0].test(n)})},
 rewrite:function(raw,o){o=o||{};
  var L=raw.split(/\n/).map(function(l){return l.replace(/^\s*\d{1,2}\/\d{1,2}(\/\d{2,4})?\s*[-–]\s*/,"").replace(/\s+[-–]\s*[A-Za-zÀ-ÿ]+\s*$/,"").trim()}).filter(Boolean);
  var S=L.join(". ").split(/[.;!]+/).map(function(x){return x.trim()}).filter(Boolean),I=[],cats=[],seen={},nc=false,self=this;
  S.forEach(function(x){var n=U.norm(x),m=self.match(n).slice(0,2),t,k="i";
   if(m.length){t=m.map(function(r){return typeof r[3]==="function"?r[3](n,n.match(r[0])):r[3]}).filter(function(v,i,a){return a.indexOf(v)===i}).join("; ");k=m[0][4];
    m.forEach(function(r){if(r[5]&&cats.indexOf(r[5])<0)cats.push(r[5]);if(r[4]==="n")nc=true})}
   else{var g=x.replace(/^(ele |ela )?(disse|falou|informou|avisou|alegou) que /i,"").replace(/\bcliente\b/gi,"sacado").replace(/\bele\b/gi,"o sacado");t=g.charAt(0).toLowerCase()+g.slice(1)}
   if(!seen[t]){seen[t]=1;I.push([k==="i"?"i":"o",t])}});
  var dt=o.dt?U.fd(U.parseDate(o.dt)):U.fd(new Date()),who=o.who?o.who+" (sacado)":"o sacado";
  var intro="Em "+dt+", "+({telefone:nc?"em tentativa de contato telefônico com o sacado":"em contato telefônico com "+who,"e-mail":"em troca de e-mails com "+who,WhatsApp:"em contato via WhatsApp com "+who,portal:"mediante consulta ao portal da transportadora"}[o.cn||"telefone"]);
  var P=I.map(function(q,i){return i===0?(q[0]==="i"?intro+", fomos informados de que "+q[1]+".":intro+", "+q[1]+"."):(q[0]==="i"?"Adicionalmente, foi informado que "+q[1]+".":U.cap(q[1])+".")});
  var NX={r:"Será realizado novo contato para retorno.",a:"Permanecemos aguardando o retorno do sacado.",c:"Foi solicitada ao cedente a documentação complementar.",e:"O caso foi encaminhado para investigação."};
  if(o.nx&&NX[o.nx])P.push(NX[o.nx]);
  return{txt:P.join(" "),cats:cats}},
 title:function(raw,c){c=c||{};
  var n=U.norm(raw),m=this.match(n),cats=[];m.forEach(function(r){if(r[5]&&cats.indexOf(r[5])<0)cats.push(r[5])});
  var main=m.length?m[0][1]+" - "+m[0][2]:"ANÁLISE OPERACIONAL - "+raw.toUpperCase().replace(/\s+/g," ").trim().split(" ").slice(0,6).join(" ");
  var ex=m.slice(1).filter(function(r){return r[4]!=="o"}).map(function(r){return r[2]})  /* ações (e-mail enviado, novo contato) não entram como tema extra */.filter(function(v,i,a){return a.indexOf(v)===i}).slice(0,2);
  var full=main+(ex.length?" / "+ex.join(" / "):"")+(c.sac?" | SACADO: "+c.sac.toUpperCase():"")+(c.ced?" | CEDENTE: "+c.ced.toUpperCase():"")+(c.nf?" | NF "+c.nf.toUpperCase():"");
  return{main:main,full:full,cats:cats}}
};})(window.CV);
