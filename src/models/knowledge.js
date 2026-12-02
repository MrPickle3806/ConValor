(function(CV){"use strict";var U=CV.U;
/* Model: busca BM25 sobre a base (artigos + documentos do usuário) e resposta extrativa local, sem internet. */
var STOP={};"a o as os um uma uns umas de do da dos das em no na nos nas por para com sem e ou que se como qual quais quando onde ao aos eh sao foi ser tem ter ha mais menos isso essa esse este esta ja nao mas pelo pela sobre entre ate tambem pode posso preciso quero fazer qualquer meu minha seu sua".split(" ").forEach(function(w){STOP[w]=1});
var SYN={reconh:["descon"],entreg:["compro"],canhot:["compro"],caminh:["mdfe","cte"],carga:["mdfe","cte"],transp:["cte","mdfe"],nota:["nfe"],fraude:["suspei"],encerr:["mdfe"]};
function stem(w){if(w.length>3&&w.slice(-1)==="s")w=w.slice(0,-1);return w.length>6?w.slice(0,6):w}
function tokens(s){return U.norm(s).replace(/-e\b/g,"e").replace(/[^a-z0-9]+/g," ").trim().split(" ").filter(function(w){return w.length>1&&!STOP[w]}).map(stem)}
var cache=null,sig="";
function build(){var docs=CV.Data.KB.concat(CV.Docs.chunks()),df={},tot=0;
 var D=docs.map(function(d){var tf={},dl=0,add=function(a,w){a.forEach(function(t){tf[t]=(tf[t]||0)+w;dl+=w})};
  add(tokens(d.titulo),3);add(tokens((d.chaves||[]).join(" ")),3);add(tokens(d.texto),1);
  Object.keys(tf).forEach(function(t){df[t]=(df[t]||0)+1});tot+=dl;return{d:d,tf:tf,dl:dl}});
 return{D:D,df:df,N:docs.length,avg:tot/Math.max(1,docs.length)}}
function index(){var s=CV.Docs.items.map(function(x){return x.id}).join(",");if(!cache||s!==sig){cache=build();sig=s}return cache}
CV.Knowledge={
 tokens:tokens,
 all:function(){return CV.Data.KB.concat(CV.Docs.chunks())},
 search:function(q,k){var I=index(),qt=[],w={},groups={};
  tokens(q).forEach(function(t){if(!w[t]){w[t]=1;qt.push(t);groups[t]=[t]}});
  qt.slice().forEach(function(t){(SYN[t]||[]).forEach(function(s){if(!w[s]){w[s]=.6;qt.push(s)}})});
  /* termo digitado pela metade (ex.: "mdf") casa com termos do índice que começam por ele */
  Object.keys(groups).forEach(function(t){if(!I.df[t]&&t.length>=3)Object.keys(I.df).forEach(function(x){if(x.indexOf(t)===0&&!w[x]){w[x]=.7;qt.push(x);groups[t].push(x)}})});
  return I.D.map(function(x){var sc=0,hits=0;qt.forEach(function(t){var f=x.tf[t];if(!f)return;var n=I.df[t],idf=Math.log(1+(I.N-n+.5)/(n+.5));sc+=w[t]*idf*(f*2.5)/(f+1.5*(.25+.75*x.dl/I.avg))});
   Object.keys(groups).forEach(function(t){if(groups[t].some(function(g){return x.tf[g]}))hits++});
   return{doc:x.d,score:sc,hits:hits,termos:Object.keys(groups).length}})
   .filter(function(r){return r.score>0}).sort(function(a,b){return b.score-a.score}).slice(0,k||5)},
 /* resposta extrativa: as frases mais ligadas à pergunta do melhor trecho; null se a base não cobre o assunto */
 answer:function(q,res){if(!res.length||res[0].score<2)return null;
  /* evidência mínima: perguntas com 2+ termos precisam casar com pelo menos 2 deles (evita responder "previsão do TEMPO" com a regra de tempo na tranche) */
  if(res[0].hits<Math.min(2,res[0].termos))return null;
  var qs={};tokens(q).forEach(function(t){qs[t]=1});
  var sents=function(t){return(t.replace(/\s+/g," ").match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g)||[t]).map(function(x){return x.trim()})};
  var S=sents(res[0].doc.texto),sc=S.map(function(s,i){var c=0;tokens(s).forEach(function(t){if(qs[t])c++});return{i:i,c:c}});
  var top=sc.slice().sort(function(a,b){return b.c-a.c||a.i-b.i}).slice(0,2).filter(function(x,j){return x.c>0||j===0}).sort(function(a,b){return a.i-b.i});
  var extra=res[1]&&res[1].score>=res[0].score*.7?"\n\nTambém relacionado: "+res[1].doc.titulo+".":"";
  return"Segundo a base de conhecimento ("+res[0].doc.titulo+"): "+top.map(function(x){return S[x.i]}).join(" ")+extra}
};})(window.CV);
