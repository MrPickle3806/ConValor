(function(CV){"use strict";var U=CV.U,$=U.$,Store=CV.Store,Bus=CV.Bus,R=CV.Returns;
/* Controller: post-it interno (reserva, quando o navegador bloqueia pop-ups). Arrastável e redimensionável. */
var F=["p_ced","p_cod","p_sac","p_not","p_qd"],st={x:null,y:null,w:300,h:360,on:false},el;
function save(){Store.set(Store.KEYS.pi,JSON.stringify(st))}
function apply(){var W=innerWidth,Hh=innerHeight;st.w=Math.max(240,Math.min(st.w,W-16));st.h=Math.max(260,Math.min(st.h,Hh-16));
 if(st.x===null||st.y===null){st.x=W-st.w-24;st.y=Hh-st.h-84}
 st.x=Math.max(8,Math.min(st.x,W-st.w-8));st.y=Math.max(8,Math.min(st.y,Hh-st.h-8));
 el.style.left=st.x+"px";el.style.top=st.y+"px";el.style.width=st.w+"px";el.style.height=st.h+"px"}
function focusPane(){
 var receipts=$("#postit-receipts");
 var target=receipts.hidden?$("#p_sac"):($("input[name=cedente]",receipts)||$("#postit-receipts-tab"));
 target.focus();
}
function choosePane(receipts){
 $("#postit-return").hidden=receipts;
 $("#postit-receipts").hidden=!receipts;
 $("#postit-return-tab").setAttribute("aria-pressed",String(!receipts));
 $("#postit-receipts-tab").setAttribute("aria-pressed",String(receipts));
 focusPane();
}
function toggle(on){st.on=on===undefined?!st.on:on;el.classList.toggle("on",st.on);if(st.on){apply();setTimeout(focusPane,60)}save()}
function drag(h,fn){h.addEventListener("pointerdown",function(e){if(e.target.closest("button"))return;e.preventDefault();h.setPointerCapture(e.pointerId);var sx=e.clientX,sy=e.clientY,o=Object.assign({},st);
 var mv=function(ev){fn(o,ev.clientX-sx,ev.clientY-sy);apply()},up=function(){h.removeEventListener("pointermove",mv);h.removeEventListener("pointerup",up);h.removeEventListener("pointercancel",up);save()};
 h.addEventListener("pointermove",mv);h.addEventListener("pointerup",up);h.addEventListener("pointercancel",up)})}
function draft(){var d={};F.forEach(function(k){d[k]=$("#"+k).value});Store.set(Store.KEYS.draft,JSON.stringify(d))}
CV.PostitController={init:function(){
 el=$("#pi");Object.assign(st,Store.json(Store.KEYS.pi,{}));
 drag($("#ph"),function(o,dx,dy){st.x=o.x+dx;st.y=o.y+dy});
 drag($("#pz"),function(o,dx,dy){st.w=Math.min(o.w+dx,innerWidth-st.x-8);st.h=Math.min(o.h+dy,innerHeight-st.y-8)});
 $("#pmin").onclick=function(){toggle(false)};Bus.on("postit:toggle",toggle);
 $("#postit-return-tab").onclick=function(){choosePane(false)};
 $("#postit-receipts-tab").onclick=function(){choosePane(true)};
 window.addEventListener("resize",function(){if(st.on)apply()});
 var d=Store.json(Store.KEYS.draft,{});F.forEach(function(i){if(d[i])$("#"+i).value=d[i];$("#"+i).addEventListener("input",draft)});
 $("#p_1h").onclick=function(){$("#p_qd").value=U.lv(new Date(Date.now()+36e5));draft()};
 $("#p_sv").onclick=function(){
  var o={cedente:$("#p_ced").value.trim(),codigo:$("#p_cod").value.trim(),sacado:$("#p_sac").value.trim(),nota:$("#p_not").value.trim(),quando:$("#p_qd").value};
  var res=R.add(o);if(!res.ok)return Bus.emit("toast",res.errors[0]);
  F.forEach(function(i){$("#"+i).value=""});Store.set(Store.KEYS.draft,"{}");Bus.emit("toast","Retorno salvo na agenda");$("#p_sac").focus()};
 if(st.on){el.classList.add("on");apply()}}};
})(window.CV);
