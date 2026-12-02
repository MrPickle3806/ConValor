(function(CV){"use strict";var H=CV.History,NAMES=["Não entrega","Não atende","Prorrogação","Divergência","Duplicidade"];
/* Controller: Dashboard de Tendências. */
function render(){var days=[];for(var i=13;i>=0;i--){var d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-i);days.push({label:d.getDate(),n:H.dayCount(d)})}
 CV.TrendsView.render(NAMES,NAMES.map(function(t){return H.themeCount(t)}),days)}
CV.TrendsController={init:function(){CV.Bus.on("route:tend",render);CV.Bus.on("history:changed",render);render()}};
})(window.CV);
