(function(CV){"use strict";
const SC={
ne:["Não entregue","Não entrega",["Validar a NF-e (chave de acesso) na SEFAZ","Conferir MDF-e e CT-e do transporte","Solicitar canhoto assinado ou comprovante digital","Confirmar rastreio com a transportadora","Contatar o sacado e registrar data, hora e interlocutor"]],
du:["Duplicidade","Duplicidade",["Comparar chave de acesso, número e valor das notas","Consultar cessões anteriores do mesmo crédito","Verificar duplicatas com mesmo sacado e vencimento","Solicitar esclarecimento formal ao cedente","Registrar o resultado e bloquear o título duplicado"]],
dv:["Divergência","Divergência",["Comparar pedido de compra e NF-e","Levantar os itens e valores divergentes","Obter a posição formal do cedente","Verificar nota de crédito ou devolução","Definir o valor incontroverso"]],
ct:["Contestação","Divergência",["Obter a contestação por escrito","Reunir pedido, NF-e, MDF-e e comprovante","Obter a manifestação do cedente","Classificar a natureza (comercial ou financeira)","Registrar parecer e prazo de resposta"]],
fr:["Fraude","",["Validar CNPJ, sócios e endereço do sacado","Contatar o sacado por canal independente do informado","Verificar autenticidade da NF-e e MDF-e na SEFAZ","Checar histórico do cedente e padrões repetidos","Escalar à gestão de risco e preservar evidências"]],
pr:["Prorrogação","Prorrogação",["Registrar a solicitação formal do sacado","Obter a anuência do cedente","Avaliar o custo e o risco do novo prazo","Formalizar o aditivo ou nova data","Atualizar o vencimento no controle"]],
na:["Sacado não atende","Não atende",["Registrar data e hora de cada tentativa","Tentar canais alternativos (e-mail, WhatsApp corporativo)","Solicitar contatos adicionais ao cedente","Consultar o cadastro oficial do sacado","Definir cronograma de novas tentativas"]]};

CV.Data=CV.Data||{};CV.Data.SC=SC;
})(window.CV=window.CV||{});
