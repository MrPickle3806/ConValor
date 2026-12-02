(function(CV){"use strict";
const canal=n=>[/e-?mail/.test(n)&&"e-mail",/whatsapp|zap/.test(n)&&"WhatsApp"].filter(Boolean).join(" e ");
const RL=[
[/nao reconhece|nao fez (o )?pedido|nao pediu|nao comprou|pedido nao e dele/,"DIVERGÊNCIA COMERCIAL","PEDIDO NÃO RECONHECIDO","o pedido não é reconhecido pelo sacado, que declara não ter realizado a respectiva compra","i","Divergência"],
[/nao (recebeu|recebi|recebemos|chegou)|nunca (recebeu|chegou)|nao (foi |esta )?entregue|nao entregaram/,"NÃO ENTREGA","MERCADORIA NÃO RECEBIDA PELO SACADO","a mercadoria ainda não havia sido recebida até o momento","i","Não entrega"],
[/valor (errado|diferente|divergente)|preco (errado|diferente)|divergencia de valor/,"DIVERGÊNCIA COMERCIAL","DIVERGÊNCIA DE VALOR","foi apontada divergência de valores entre o pedido e o documento fiscal","i","Divergência"],
[/avaria|quebrad|danificad|estragad/,"DIVERGÊNCIA COMERCIAL","MERCADORIA AVARIADA","a mercadoria teria sido recebida com avarias","i","Divergência"],
[/faltou|faltando|incompleta|quantidade errada/,"DIVERGÊNCIA COMERCIAL","ENTREGA INCOMPLETA","a mercadoria teria sido entregue de forma incompleta ou com divergência de quantidade","i","Divergência"],
[/devol/,"DEVOLUÇÃO","MERCADORIA DEVOLVIDA","houve devolução, ou intenção de devolução, da mercadoria por parte do sacado","i","Divergência"],
[/duplic|cobrado (duas|2) vezes/,"DUPLICIDADE","TÍTULO EM DUPLICIDADE","há indício de duplicidade em relação a outro título ou documento já apresentado","i","Duplicidade"],
[/cancel/,"CANCELAMENTO","OPERAÇÃO CANCELADA","a operação comercial foi cancelada, conforme relato do sacado","i",null],
[/prorrog|mais prazo|adiar|estender|empurrar/,"PRORROGAÇÃO","SOLICITAÇÃO DE NOVO VENCIMENTO","o sacado solicitou a prorrogação do prazo de pagamento","i","Prorrogação"],
[/nao confirma.*(mas|porem).*pag/,"CONFIRMAÇÃO","SACADO NÃO CONFIRMA, MAS EFETUA O PAGAMENTO","o sacado não confirma formalmente a operação, porém informou que realizará o pagamento","i",null],
[/ja (pagou|paguei|foi pago)/,"PAGAMENTO","PAGAMENTO JÁ EFETUADO, SEGUNDO O SACADO","o sacado afirma já ter efetuado o pagamento, ainda sem comprovação anexada","i",null],
[/(pagar|paga|pagara|pagamento).*?(\d{1,2}\/\d{1,2}(\/\d{2,4})?)/,"PAGAMENTO","PAGAMENTO PROGRAMADO",(n,m)=>`o pagamento foi sinalizado para ${m[2]}`,"i",null],
[/^(?!.*nao (foi |esta )?entregue).*((ok|confirm\w*).*mercadoria.*entreg|mercadoria.*entreg.*(ok|confirm)|entrega confirmada)/,"CONFIRMADO","MERCADORIA ENTREGUE","a entrega da mercadoria foi confirmada","i",null],
[/(solicitad\w*|pedid\w*) (o )?(canhoto|comprovante)|(canhoto|comprovante).*cedente/,"DOCUMENTAÇÃO","COMPROVANTE DE ENTREGA SOLICITADO AO CEDENTE","foi solicitado ao cedente o canhoto ou comprovante de entrega","o",null],
[/portal (da )?transportadora|baixad\w+ (via|no|do) portal/,"DOCUMENTAÇÃO","COMPROVANTE OBTIDO NO PORTAL DA TRANSPORTADORA","o comprovante de entrega foi obtido no portal da transportadora e arquivado no cadastro do sacado","o",null],
[/(numero|telefone|contato).*(incorret|errad|invalid)/,"CONTATO","TELEFONE INCORRETO","o número de telefone cadastrado mostrou-se incorreto, impossibilitando o contato","o",null],
[/financeiro.*(ausente|indisponivel)|ausencia do financeiro/,"AGUARDANDO RETORNO","FINANCEIRO DO SACADO AUSENTE","o responsável pelo setor financeiro do sacado encontrava-se ausente","i",null],
[/nao atend|ninguem atend|caixa postal|chama e nao|sem contato|nao consigo contato|nao responde|chamada nao completa|ao transferir|ao selecionar ramal/,"NÃO ATENDE","SACADO SEM CONTATO TELEFÔNICO","não houve atendimento nas tentativas realizadas, permanecendo a validação pendente","n","Não atende"],
[/solicitou (o )?(envio|enviar)|pediu (para )?enviar/,"AGUARDANDO RETORNO","CONFIRMAÇÃO SOLICITADA POR ESCRITO",n=>`o sacado solicitou o envio da confirmação por ${canal(n)||"meio escrito"}`,"i",null],
[/enviad\w*.*(e-?mail|whatsapp)|(e-?mail|whatsapp).*enviad/,"AGUARDANDO RETORNO","CONFIRMAÇÃO ENVIADA AO SACADO",n=>`foi encaminhada ao sacado a confirmação da operação por ${canal(n)}`,"o",null],
[/^enviad[oa]s?$/,"AGUARDANDO RETORNO","CONFIRMAÇÃO ENVIADA AO SACADO","o envio da confirmação foi realizado","o",null],
[/^retornar|retornar (depois|amanha|mais tarde)|^ligar|ligar (depois|novamente|amanha)/,"AGUARDANDO RETORNO","NOVO CONTATO PROGRAMADO","será realizado novo contato com o sacado para retorno","o",null],
[/sem retorno|aguardando|vai retornar|vai verificar|vai ver|ficou de (ver|verificar|retornar)/,"AGUARDANDO RETORNO","PENDENTE DE POSICIONAMENTO DO SACADO","o sacado ficou de verificar internamente e retornar, permanecendo a operação pendente de posicionamento","i",null],
[/fraude|falsific|suspeit/,"SUSPEITA DE FRAUDE","DOCUMENTAÇÃO INCONSISTENTE","há indício de inconsistência documental, a ser apurado","i",null]];

CV.Data=CV.Data||{};CV.Data.RL=RL;CV.Data.canal=canal;
})(window.CV=window.CV||{});
