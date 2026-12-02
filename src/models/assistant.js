(function(CV){"use strict";var Store=CV.Store,C=CV.Config;
/* Model: configuração da IA. NÃO guarda chave de API: a chave fica só no servidor (server/). O navegador guarda apenas o endereço do servidor e se a IA está ativa. */
CV.Assistant={
 token:"",   /* token de acesso ao servidor (opcional): vive só na memória desta aba, nunca vai ao armazenamento */
 cfg:function(){var c=Store.json(Store.KEYS.ai,{});return{endpoint:typeof c.endpoint==="string"&&c.endpoint?c.endpoint:C.AI.endpointPadrao,on:c.on===true}},
 validEndpoint:function(u){try{var x=new URL(u);return(x.protocol==="https:"||x.protocol==="http:")&&!x.username&&!x.password}catch(e){return false}},
 saveCfg:function(c){if(!this.validEndpoint(c.endpoint))return false;return Store.set(Store.KEYS.ai,JSON.stringify({endpoint:c.endpoint.replace(/\/+$/,""),on:!!c.on}))},
 clearCfg:function(){Store.remove(Store.KEYS.ai)},
 ready:function(){var c=this.cfg();return c.on&&this.validEndpoint(c.endpoint)},
 /* versões anteriores guardavam a chave da API no navegador: remove e avisa */
 purgeLegacyKey:function(){var c=Store.json(Store.KEYS.ai,null);if(c&&typeof c==="object"&&("key" in c||"model" in c)){var n={endpoint:c.endpoint||C.AI.endpointPadrao,on:false};Store.set(Store.KEYS.ai,JSON.stringify(n));return true}return false}
};})(window.CV);
