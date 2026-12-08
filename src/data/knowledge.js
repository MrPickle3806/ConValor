(function(CV){"use strict";
/* Base de conhecimento. Textos redigidos em palavras próprias a partir das fontes indicadas.
   nivel: "oficial" = página da Fazenda consultada | "secundaria" = resumo de terceiro sobre ato oficial |
          "conferir" = prática consolidada do Manual de Orientação do Contribuinte, ainda não conferida no portal | "interno" = orientação da mesa. */
var PNFE={nome:"Portal Nacional da NF-e e Manual de Orientação do Contribuinte (conferir)",url:"https://www.nfe.fazenda.gov.br/portal"};
var GO={nome:"SEFAZ-GO · MDF-e",url:"https://goias.gov.br/economia/mdf-e-manifesto-eletronico-de-documentos-fiscais/"};
var GOC={nome:"SEFAZ-GO · MDF-e e Manual do MDF-e (conferir prazos)",url:"https://goias.gov.br/economia/mdf-e-manifesto-eletronico-de-documentos-fiscais/"};
var SP={nome:"SEFAZ-SP · Portaria CAT 55/2009 (CT-e)",url:"https://legislacao.fazenda.sp.gov.br/Paginas/pcat552009.aspx"};
var CR={nome:"Ato COTEPE ICMS 123/2022 (resumo do CRC-MA)",url:"https://crcma.org.br/?p=183941"};
var MESA={nome:"Orientação da mesa ConValor",url:""};
CV.Data=CV.Data||{};
CV.Data.KB_PORTAIS=[
 {nome:"Portal Nacional da NF-e",url:"https://www.nfe.fazenda.gov.br/portal"},
 {nome:"Portal do CT-e",url:"https://www.cte.fazenda.gov.br/portal"},
 {nome:"Portal do MDF-e (SVRS)",url:"https://dfe-portal.svrs.rs.gov.br/Mdfe"}];
CV.Data.KB=[
{id:"nfe",cat:"NF-e e DANFE",titulo:"NF-e (modelo 55): o que é e o que ela prova",nivel:"conferir",fonte:PNFE,chaves:["nota fiscal","nfe","modelo 55","autorização de uso","validade jurídica"],
 texto:"A NF-e é o documento fiscal eletrônico que formaliza a venda de mercadorias. Ela só tem validade jurídica depois de assinada digitalmente pelo emitente e de receber a Autorização de Uso da SEFAZ. Na confirmação de recebíveis, prova que a venda foi declarada ao Fisco, mas não prova que a mercadoria foi entregue. Por isso é preciso cruzar com o transporte (CT-e e MDF-e) e com o comprovante de entrega."},
{id:"chave",cat:"NF-e e DANFE",titulo:"Chave de acesso: 44 dígitos e como ler",nivel:"conferir",fonte:PNFE,chaves:["chave de acesso","44 dígitos","cnpj do emitente","consulta"],
 texto:"A chave de acesso identifica cada NF-e e tem 44 dígitos. Ela reúne, em sequência: código da UF (2), ano e mês de emissão (4), CNPJ do emitente (14), modelo (2), série (3), número da nota (9), tipo de emissão (1), código numérico aleatório (8) e dígito verificador (1). Conferir se CNPJ, número e mês da chave batem com o borderô ajuda a flagrar nota digitada errada ou adulterada."},
{id:"danfe",cat:"NF-e e DANFE",titulo:"DANFE: representação impressa da NF-e",nivel:"conferir",fonte:PNFE,chaves:["danfe","canhoto","impressão","código de barras"],
 texto:"O DANFE é a representação impressa da NF-e que acompanha a mercadoria. Ele não é o documento fiscal em si: o que vale é o arquivo XML autorizado. Um DANFE com boa aparência não garante nada; é preciso consultar a chave na Fazenda e verificar se a nota está autorizada e sem cancelamento. O canhoto destacável, quando assinado pelo recebedor, serve como comprovante de recebimento."},
{id:"consulta",cat:"NF-e e DANFE",titulo:"Consultar a NF-e na Fazenda: o que olhar",nivel:"conferir",fonte:PNFE,chaves:["consulta pública","situação","autorizada","cancelada","denegada","eventos"],
 texto:"Na consulta pelo portal nacional da NF-e, com a chave de acesso, observe a situação da nota (autorizada, cancelada ou denegada) e a lista de eventos. Nota cancelada ou denegada não sustenta crédito. Veja também data de emissão, valor, emitente, destinatário e se existem eventos de cancelamento ou de manifestação do destinatário. Registre no parecer a data e a hora da consulta."},
{id:"cancelamento",cat:"NF-e e DANFE",titulo:"Cancelamento da NF-e",nivel:"conferir",fonte:PNFE,chaves:["cancelamento","evento de cancelamento","nota cancelada","devolução"],
 texto:"A NF-e pode ser cancelada pelo emitente por meio de um evento de cancelamento, dentro de prazo definido pela legislação de cada estado e desde que a mercadoria não tenha circulado. Depois desse prazo, o desfazimento da operação segue outros caminhos, como a nota de devolução. Uma nota cancelada deixa o título sem lastro: se ela aparecer em um recebível, trate como alerta e peça explicação ao cedente."},
{id:"cce",cat:"NF-e e DANFE",titulo:"Carta de Correção Eletrônica (CC-e)",nivel:"conferir",fonte:PNFE,chaves:["carta de correção","cc-e","correção","erro na nota"],
 texto:"A Carta de Correção Eletrônica corrige erros de uma NF-e já autorizada sem cancelar a nota. Ela não pode alterar valores ou impostos, dados que mudem quem é remetente ou destinatário, nem datas de emissão ou de saída. Se o sacado reclama de endereço ou de dado de transporte, verifique se há CC-e entre os eventos da nota."},
{id:"manifestacao",cat:"NF-e e DANFE",titulo:"Manifestação do destinatário: desconhecimento e operação não realizada",nivel:"conferir",fonte:PNFE,chaves:["manifestação do destinatário","desconhecimento da operação","operação não realizada","confirmação da operação","ciência da operação","não reconhece"],
 texto:"O destinatário da NF-e pode registrar eventos de manifestação: ciência da operação, confirmação da operação, desconhecimento da operação e operação não realizada. Para a mesa, o desconhecimento indica que o sacado diz não reconhecer a compra, e a operação não realizada indica que a operação não aconteceu ou que a mercadoria não foi recebida. A ausência de manifestação, porém, não prova nada. Confira prazos e regras no Manual de Orientação do Contribuinte vigente."},
{id:"cte",cat:"Transporte",titulo:"CT-e (modelo 57): conhecimento de transporte eletrônico",nivel:"oficial",fonte:SP,chaves:["cte","ct-e","modelo 57","dacte","conhecimento de transporte","transportadora"],
 texto:"O CT-e (modelo 57) é o documento fiscal eletrônico que documenta a prestação de serviço de transporte de cargas. Existe apenas em formato digital, e sua validade jurídica vem da assinatura digital do emitente somada à autorização de uso concedida pela Secretaria da Fazenda. Ele substituiu os conhecimentos em papel dos modais rodoviário, aquaviário, aéreo e ferroviário e a nota fiscal de serviço de transporte quando usada para carga. O DACTE é o documento auxiliar impresso."},
{id:"cte4",cat:"Transporte",titulo:"CT-e 4.0: o que mudou",nivel:"secundaria",fonte:CR,chaves:["cte 4.0","versão 4.0","anulação","prestação em desacordo","cte de substituição","denegação"],
 texto:"A versão 4.0 do CT-e passou a valer em 2024: os ambientes autorizadores da Fazenda encerraram a versão 3.0 em 31 de janeiro de 2024. Para corrigir valores ou trocar o tomador, deixou de ser necessário emitir nota ou CT-e de anulação: basta o evento de prestação de serviço em desacordo, que libera o CT-e de substituição. A denegação do CT-e deixou de existir; informação não validada gera rejeição, e o documento pode ser corrigido e reenviado."},
{id:"nfe-cte",cat:"Transporte",titulo:"NF-e x CT-e: quem emite e como cruzar",nivel:"conferir",fonte:PNFE,chaves:["nfe e cte","diferença","transportadora","frete","carga própria"],
 texto:"NF-e e CT-e são documentos diferentes. A NF-e documenta a venda da mercadoria e é emitida pelo vendedor; o CT-e documenta o serviço de transporte, é emitido pela transportadora e indica as chaves das NF-e transportadas. Ao validar uma entrega, procure o CT-e que cite a chave da NF-e em análise e veja se origem, destino e datas combinam com o endereço do sacado. Carga própria do vendedor pode não ter CT-e: nesse caso o MDF-e e o comprovante ganham peso."},
{id:"mdfe",cat:"Transporte",titulo:"MDF-e (modelo 58): manifesto de documentos fiscais",nivel:"oficial",fonte:GO,chaves:["mdfe","mdf-e","manifesto","damdfe","modelo 58","viagem","veículo","condutor"],
 texto:"O MDF-e é o Manifesto Eletrônico de Documentos Fiscais: reúne em um único documento as NF-e e os CT-e transportados em um mesmo veículo e viagem. Informa percurso, veículo e condutor e é acompanhado do DAMDFE, sua versão auxiliar impressa. Para a mesa, é a evidência fiscal de que a carga foi despachada: sem MDF-e, a viagem pode não ter ocorrido como informado."},
{id:"mdfe-enc",cat:"Transporte",titulo:"MDF-e: encerramento, cancelamento e eventos",nivel:"conferir",fonte:GOC,chaves:["encerramento do mdfe","mdfe aberto","cancelamento","município de descarregamento","condutor"],
 texto:"O MDF-e deve ser encerrado quando a viagem termina, informando o município de descarregamento. Um MDF-e que segue aberto indica viagem não concluída ou documento esquecido, o que importa quando a NF-e consta como entregue. O manifesto também pode ser cancelado em prazo curto após a autorização, e podem ser registrados eventos como a inclusão de novo condutor. Confira os prazos exatos no Manual de Orientação do Contribuinte do MDF-e."},
{id:"sequencia",cat:"Rotina da mesa",titulo:"Sequência para conferir uma entrega",nivel:"interno",fonte:MESA,chaves:["conferir entrega","passo a passo","validação","documentos"],
 texto:"Siga esta ordem: primeiro, NF-e autorizada e sem cancelamento; segundo, CT-e da transportadora citando a chave da NF-e, quando houver; terceiro, MDF-e com a NF-e ou o CT-e vinculado e, se possível, encerrado; quarto, comprovante de entrega, como canhoto assinado, comprovante digital ou baixa no portal da transportadora; quinto, confirmação direta com o sacado por canal independente. Faltando elos, registre o que falta e peça ao cedente."},
{id:"regra15",cat:"Rotina da mesa",titulo:"Regra dos 15 dias na tranche",nivel:"interno",fonte:MESA,chaves:["15 dias","tranche","prazo","suspeita","emissão da nf-e","tempo parado"],
 texto:"Na rotina da mesa, até 15 dias entre a emissão da NF-e e a entrega costuma ser aceitável, dependendo da distância entre cedente e sacado. Acima disso, a operação passa a ser tratada como suspeita. Use a aba Tempo na Tranche para contar os dias, estimar o tempo de caminhão pela rota e registrar o caso para investigação."},
{id:"nao-entregue",cat:"Rotina da mesa",titulo:"Sacado diz que a mercadoria não foi entregue: o que verificar",nivel:"interno",fonte:MESA,chaves:["não entregue","não recebeu","mercadoria não chegou","entrega"],
 texto:"Consulte a NF-e e seus eventos; localize o CT-e e o MDF-e; peça ao cedente o canhoto ou comprovante e consulte o portal da transportadora; confira se o endereço de entrega bate com o cadastro do sacado; confirme com outra pessoa do sacado, por canal independente. Registre o parecer com data, hora e interlocutor e use o checklist de investigação do cenário Não entregue."},
{id:"pedido",cat:"Rotina da mesa",titulo:"Pedido não reconhecido pelo sacado: o que verificar",nivel:"interno",fonte:MESA,chaves:["pedido não reconhecido","não fez o pedido","desconhece compra","divergência comercial"],
 texto:"Confira se há evento de desconhecimento da operação na NF-e; compare pedido de compra e nota; verifique se quem fez o pedido é, de fato, funcionário ou preposto do sacado; peça ao cedente a prova do pedido (e-mail, aceite, proposta). Enquanto isso, trate como divergência comercial e mantenha o título retido. Com vários indicadores juntos, escale para a gestão de risco."},
{id:"comprovante",cat:"Rotina da mesa",titulo:"Comprovante de entrega: o que aceitar",nivel:"interno",fonte:MESA,chaves:["comprovante","canhoto assinado","canhoto sem data","canhoto sem assinatura","portal da transportadora","assinatura"],
 texto:"São úteis: canhoto assinado com nome legível, data e identificação de quem recebeu; comprovante digital da transportadora; e baixa de entrega no portal da transportadora, salva no cadastro do sacado. Veja se a pessoa que assinou trabalha no sacado, se a data é coerente com NF-e e MDF-e e se o endereço confere. Comprovante sem data, sem nome ou assinado antes do despacho é sinal de alerta."},
{id:"fidc",cat:"FIDC e operação",titulo:"FIDC",nivel:"interno",fonte:MESA,chaves:["fidc","fundo de investimento em direitos creditórios","cedente","sacado","lastro"],
 texto:"Fundo de Investimento em Direitos Creditórios: fundo regulado pela CVM que adquire recebíveis, como duplicatas e contratos, de cedentes. Exige lastro documental e verificação do sacado, que é quem deve pagar. A confirmação da mesa existe para garantir que a venda e a entrega realmente aconteceram antes de o fundo pagar o cedente."},
{id:"bordero",cat:"FIDC e operação",titulo:"Borderô",nivel:"interno",fonte:MESA,chaves:["borderô","bordero","relação de títulos","cessão"],
 texto:"Relação dos títulos cedidos em uma operação de desconto ou cessão, com cedente, sacado, valor e vencimento. Formaliza a transferência dos créditos e é a lista de referência para a conferência da mesa."},
{id:"prorrogacao",cat:"FIDC e operação",titulo:"Prorrogação",nivel:"interno",fonte:MESA,chaves:["prorrogação","novo vencimento","adiar pagamento"],
 texto:"Alteração do vencimento de um título, em geral a pedido do sacado. Deve ser formalizada e avaliada quanto ao custo, ao risco e à anuência do cessionário. Até a formalização, o título mantém o vencimento original."},
{id:"duplicidade",cat:"FIDC e operação",titulo:"Duplicidade",nivel:"interno",fonte:MESA,chaves:["duplicidade","duplicado","cedido duas vezes"],
 texto:"Mesmo crédito apresentado mais de uma vez, ou cedido a mais de um financiador. Verifique chave de acesso, número do documento, valor, vencimento e histórico de cessões. Em caso de indício, retenha o título e peça esclarecimento formal ao cedente."},
{id:"contestacao",cat:"FIDC e operação",titulo:"Contestação comercial",nivel:"interno",fonte:MESA,chaves:["contestação","contestação comercial","disputa","qualidade","quantidade","preço"],
 texto:"Questionamento do sacado sobre a relação comercial, como entrega, qualidade, quantidade ou preço, que suspende o pagamento até a solução. Difere da inadimplência financeira, em que o sacado reconhece a dívida e não paga. Obtenha a contestação por escrito e a posição do cedente."}
];
CV.Data.KB_GUIAS=[
 {id:"nao-entregue",titulo:"Mercadoria não entregue",resumo:"Conferir documentos, transporte e comprovante.",icone:"copy",
  verificar:[
   "Consulte a situação e os eventos da NF-e. Procure o CT-e e o MDF-e vinculados.",
   "Peça o comprovante ao cedente, consulte a transportadora e confira o endereço de entrega.",
   "Confirme com o sacado por um canal independente."],
  registrar:"Registre data, hora, interlocutor e o que ainda falta comprovar.",
  fontes:["nao-entregue","nfe-cte","mdfe-enc"],cenario:"ne",acao:"Abrir checklist de não entrega"},
 {id:"pedido",titulo:"Pedido não reconhecido",resumo:"Investigar a divergência entre o pedido e a nota.",icone:"diff",
  verificar:[
   "Confira se a NF-e tem evento de desconhecimento da operação.",
   "Compare o pedido com a NF-e e confirme quem fez o pedido.",
   "Peça ao cedente a prova do pedido, como e-mail, aceite ou proposta."],
  registrar:"Reúna a prova do pedido, a divergência identificada e a posição do cedente.",
  fontes:["pedido","manifestacao"],cenario:"dv",acao:"Abrir checklist de divergência"},
 {id:"comprovante",titulo:"Comprovante de entrega",resumo:"Conferir canhotos, datas e identificação do recebedor.",icone:"ok",
  verificar:[
   "Confira se o canhoto tem data, assinatura e o nome legível de quem recebeu.",
   "Compare a data e o endereço da entrega com os documentos da operação.",
   "Consulte o comprovante digital ou o registro de entrega da transportadora, quando disponíveis."],
  registrar:"Registre o comprovante consultado e os dados ausentes ou inconsistentes, como data ou identificação de quem recebeu.",
  fontes:["comprovante","sequencia"],cenario:"ne",acao:"Abrir checklist de não entrega"}
];
})(window.CV=window.CV||{});
