(function(CV){"use strict";
/* Barramento de eventos: desacopla Models, Views e Controllers. */
CV.Bus={h:{},on:function(e,f){(this.h[e]=this.h[e]||[]).push(f)},emit:function(e,d){(this.h[e]||[]).slice().forEach(function(f){f(d)})}};
})(window.CV);
