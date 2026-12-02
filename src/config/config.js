(function(CV){"use strict";
/* Configuração central: chaves de armazenamento, limites, endereços e PARÂMETROS DE REGRAS com origem e status.
   Nenhum segredo deve ser colocado aqui: este arquivo é público (vai para o navegador). */
var PENDENTE="padrão em uso, pendente de validação documental";
CV.Config={
 APP:"ConValor",VERSION:"2.1.0",
 KEYS:{hist:"credops_hist",ret:"credops_ret",theme:"credops_theme",col:"credops_col",pi:"convalor_pi",draft:"convalor_pidraft",note:"convalor_notepad",ai:"convalor_ai",docs:"convalor_docs",par:"convalor_pareceres",parv:"convalor_pareceres_v",vocab:"convalor_vocab",analista:"convalor_analista",copilot:"convalor_copilot_url"},
 LIMITS:{backupBytes:10*1024*1024,id:64,curto:200,assunto:300,cat:60,tipo:40,resumo:1000,nota:20000,corpo:20000,detalhes:20000,documento:1000000,bloco:2000000,itens:20000,kmMax:20000},
 NET:{geoTimeoutMs:10000,routeTimeoutMs:15000,geoPausaMs:1100},
 AI:{endpointPadrao:"http://127.0.0.1:8787",timeoutMs:30000},
 /* Regras de negócio. "origem" diz de onde veio o valor; "status" diz se há aprovação documental. */
 RULES:{
  tranche:{
   limiteDias:{valor:15,unidade:"dias corridos desde a emissão da NF-e",origem:"Informado verbalmente pelo analista da mesa (aceitável até 15 dias, conforme local de cedente e sacado). Sem documento de política.",status:PENDENTE,responsavel:"a definir (gestão da mesa / risco)"},
   alertaAntecedenciaDias:{valor:3,unidade:"dias antes do limite",origem:"Escolha de implementação do ConValor para emitir ATENÇÃO antes de virar suspeita.",status:PENDENTE,responsavel:"a definir"}},
  transporte:{
   fatorCaminhao:{valor:1.3,unidade:"multiplicador sobre o tempo de carro da rota",origem:"Aproximação de implementação (caminhão mais lento que carro). Sem fonte.",status:PENDENTE,responsavel:"a definir (logística)"},
   horasDiretasPorDia:{valor:10,unidade:"horas de direção por dia",origem:"Aproximação de implementação; não substitui a legislação de jornada do motorista.",status:PENDENTE,responsavel:"a definir (logística/jurídico)"},
   diasCarregamentoDescarga:{valor:2,unidade:"dias somados à viagem",origem:"Escolha de implementação.",status:PENDENTE,responsavel:"a definir (logística)"},
   velocidadeMediaKmh:{valor:60,unidade:"km/h, usada só com distância manual ou rota aproximada",origem:"Aproximação de implementação.",status:PENDENTE,responsavel:"a definir (logística)"}}}
};})(window.CV=window.CV||{});
