(function(CV){"use strict";var Store=CV.Store;
/* Model: corretor ortográfico offline em português (vocabulário por frequência + distância de edição 1 + restauração de acentos). */
var VKEY="convalor_vocab",MAXR=30000,ALPHA="abcdefghijklmnopqrstuvwxyzáàâãéêíóôõúç".split("");
var DOMAIN=("sacado sacados cedente cedentes tranche tranches borderô borderôs bordero canhoto canhotos qprof fidc danfe dacte damdfe mdfe cte nfe cnpj cpf rótulo rótulos recebível recebíveis duplicata duplicatas prorrogação transportadora faturamento sefaz sped tomador desconhecimento manifestação encerramento emitente emitentes destinatário destinatários denegada denegado denegação preposto prepostos cessão cessões cessionário cessionários cedida cedido formaliza formalizar validada validado escale retenha realizarmos autorização cancelamento devolução avariada avariado inadimplência liquidação lastro anuência rastreio extrato romaneio").split(" ");
function fold(s){return s.normalize("NFD").replace(/[\u0300-\u036f]/g,"")}
function edits1(w){var out=[],n=w.length,i,a;
 for(i=0;i<n;i++)out.push(w.slice(0,i)+w.slice(i+1));
 for(i=0;i<n-1;i++)out.push(w.slice(0,i)+w[i+1]+w[i]+w.slice(i+2));
 for(i=0;i<n;i++)for(a=0;a<ALPHA.length;a++)out.push(w.slice(0,i)+ALPHA[a]+w.slice(i+1));
 for(i=0;i<=n;i++)for(a=0;a<ALPHA.length;a++)out.push(w.slice(0,i)+ALPHA[a]+w.slice(i));
 return out}
CV.Speller={ok:false,ready:null,rank:{},acc:{},vocab:{},
 init:function(){var s=this;s.vocab=Store.json(VKEY,{});
  s.ready=s.load().then(function(){s.ok=true},function(){s.ok=false});return s.ready},
 load:async function(){
  var bin=atob(CV.Data.DICT_GZ),u=new Uint8Array(bin.length),i;for(i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  var txt=await new Response(new Response(u).body.pipeThrough(new DecompressionStream("gzip"))).text(),W=txt.split("\n");
  for(i=0;i<W.length;i++){var w=W[i];this.rank[w]=i;var f=fold(w);if(f!==w&&this.acc[f]===undefined)this.acc[f]=w}
  DOMAIN.forEach(function(d){if(CV.Speller.rank[d]===undefined)CV.Speller.rank[d]=-1})},
 addWord:function(w){this.vocab[w.toLowerCase()]=1;Store.set(VKEY,JSON.stringify(this.vocab))},
 /* devolve a palavra corrigida ou null (sem alteração). start = início de frase. */
 correct:function(w,start){
  if(!this.ok||w.length<2||/[0-9-]/.test(w))return null;
  if(w===w.toUpperCase())return null;                       /* siglas */
  if(/^[A-ZÀ-Ý]/.test(w)&&!start)return null;               /* nomes próprios */
  var lw=w.toLowerCase();if(this.vocab[lw])return null;
  var r=this.rank[lw],a=this.acc[lw],res=null;
  if(a!==undefined&&(r===undefined||this.rank[a]<r/10))res=a;   /* "ja" -> "já", "confirmacao" -> "confirmação" */
  else if(r===undefined&&lw.length>=4&&lw.length<=20){
   var best=null,br=1e9,c=edits1(lw),k,cr;
   for(k=0;k<c.length;k++){cr=this.rank[c[k]];if(cr!==undefined&&cr>=0&&cr<=MAXR&&c[k].length>=3&&cr<br){br=cr;best=c[k]}}
   res=best}
  if(!res)return null;
  return w[0]!==w[0].toLowerCase()?res.charAt(0).toUpperCase()+res.slice(1):res}
};})(window.CV);
