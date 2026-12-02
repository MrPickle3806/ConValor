(function(CV){"use strict";
/* Modelos de e-mail da mesa (texto enviado pelo analista). Campos entre chaves são preenchidos na tela. Os assuntos são sugestões editáveis. */
CV.Data=CV.Data||{};
CV.Data.PAR=[
 {
  "id": "pad-canhoto",
  "cat": "Canhoto",
  "titulo": "Solicitar canhoto de entrega",
  "assunto": "Canhotos pendentes – {cedente}",
  "corpo": "Prezados, {saudacao}, tudo bem?\n\nIdentificamos algumas notas fiscais com canhotos pendentes, conforme relação anexo/abaixo, no valor total de {valor}. {dias} dias na tranche.\n\nGentileza nos apoiar com o envio dos respectivos canhotos.\n\nAgradecemos desde já pelo apoio e ficamos à disposição.\n\nObrigado!"
 },
 {
  "id": "pad-acesso",
  "cat": "Acesso ao portal",
  "titulo": "Solicitação de acesso ao portal do sacado",
  "assunto": "Solicitação de acesso ao portal – {sacado}",
  "corpo": "Por gentileza, poderiam nos encaminhar o acesso atualizado ao portal do sacado {sacado}, incluindo o link e as credenciais de acesso?\n\nO acesso será utilizado para realizarmos a consulta e o acompanhamento das notas fiscais lançadas no portal.\n\nAgradecemos o apoio e ficamos no aguardo do retorno.\n\nObrigado!"
 },
 {
  "id": "pad-rotulo",
  "cat": "Rótulo",
  "titulo": "Alteração de rótulo",
  "assunto": "Solicitação de alteração de rótulo – {sacado} (cód. {codigo})",
  "corpo": "Olá, {saudacao}, tudo bem?\n\nEm contato com o sacado {sacado} – Código {codigo}, fomos informados de que o sacado não realiza a confirmação, porém efetua os pagamentos normalmente.\n\nTambém foram realizadas tentativas de contato com {setor}, totalizando {tentativas} tentativas, sem retorno/sem confirmação.\n\nSegue abaixo o print do Qprof para referência.\n\nDiante do retorno obtido, pedimos, por gentileza, que verifiquem a possibilidade de alteração do rótulo para 15, para que o cadastro fique alinhado à tratativa identificada.\n\nFicamos à disposição.\n\nObrigado!"
 },
 {
  "id": "pad-validacao",
  "cat": "Validação – Portal",
  "titulo": "Validação de informações – Portal",
  "assunto": "Divergência portal x Qprof – {cedente}",
  "corpo": "Olá, {saudacao}!\n\nCedente: {cedente}\n\nNotamos uma diferença entre o portal do sacado e o nosso sistema (Qprof): os títulos {titulos} aparecem como pagos no portal, mas constam em nosso registro com vencimento previsto para {vencimento}.\n\nPoderiam, por gentileza, nos ajudar a validar essa informação e esclarecer se houve alguma atualização? Os prints do portal e do Qprof seguem em anexo para facilitar a conferência.\n\nAgradecemos muito pelo apoio e ficamos à disposição!"
 },
 {
  "id": "pad-troca",
  "cat": "Troca de e-mail",
  "titulo": "Troca de e-mail entre cedente e sacado",
  "assunto": "Validação de notas fiscais – {sacado}",
  "corpo": "Olá, {saudacao}! Tudo bem?\n\nPor gentileza, poderiam nos apoiar na validação das notas fiscais abaixo junto ao sacado {sacado}?\n\nPrecisamos da realização da troca de e-mails entre o cedente e o sacado, de forma que o sacado possa responder ao mesmo e-mail confirmando a prestação do serviço e/ou entrega da mercadoria e/ou o respectivo lançamento das notas fiscais.\n\nSegue abaixo o print do Qprof para referência.\n\nAgradecemos o apoio e ficamos no aguardo do retorno.\n\nObrigado!"
 }
];
CV.Data.PC={};
})(window.CV=window.CV||{});
