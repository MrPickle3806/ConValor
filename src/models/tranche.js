(function(CV){"use strict";var U=CV.U,R=CV.Config.RULES;
/* Model: regras do tempo na tranche. Puro (sem rede, sem DOM). Parâmetros vêm de CV.Config.RULES, cada um com origem e status de validação. */
CV.Tranche={
 diff:function(em,ref){if(!CV.Validate.isDate(em)||!CV.Validate.isDate(ref))return NaN;return Math.round((U.parseDate(ref)-U.parseDate(em))/864e5)},
 /* viagem estimada a partir de uma rota {km,h}: dias de viagem e prazo esperado (viagem + carregamento/descarga) */
 viagem:function(rt){var T=R.transporte;if(!rt||!isFinite(rt.h)||!(rt.h>0))return null;var via=Math.max(1,Math.ceil(rt.h/T.horasDiretasPorDia.valor));return{via:via,esp:via+T.diasCarregamentoDescarga.valor}},
 /* classifica e devolve os MOTIVOS: regras acionadas com os valores usados */
 classify:function(dias,lim,rt){var T=R.tranche,v=this.viagem(rt),via=v?v.via:null,esp=v?v.esp:null,msgs=[],regras=[],nv="normal",ant=T.alertaAntecedenciaDias.valor;
  if(dias>lim){nv="suspeito";regras.push({id:"tranche.limiteDias",condicao:"dias ("+dias+") > limite ("+lim+")"});msgs.push(dias+" dias desde a emissão, acima do limite de "+lim+" dias: caracteriza suspeita. Verificar a entrega e a documentação.")}
  else if(v&&dias>esp){nv="atencao";regras.push({id:"transporte.prazoEsperado",condicao:"dias ("+dias+") > prazo esperado pela rota ("+esp+")"});msgs.push(dias+" dias desde a emissão superam o tempo esperado de entrega (~"+esp+" dia(s) pela rota). Confirmar a entrega com o sacado.")}
  else if(dias>=lim-ant){nv="atencao";regras.push({id:"tranche.alertaAntecedenciaDias",condicao:"dias ("+dias+") >= limite ("+lim+") - "+ant});msgs.push(dias+" dias desde a emissão: faltam "+(lim-dias)+" dia(s) para o limite de "+lim+". Acompanhar de perto.")}
  else msgs.push(dias+" dias desde a emissão, dentro do limite de "+lim+" dias"+(v?" e compatível com a rota":"")+".");
  return{nv:nv,msgs:msgs,via:via,esp:esp,regras:regras}}
};})(window.CV);
