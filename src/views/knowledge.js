(function (CV) {
  "use strict";

  const { $, $$, esc, fdt } = CV.U;
  const badges = {
    oficial: ["ok", "Fonte oficial consultada"],
    secundaria: ["in", "Fonte secundária"],
    conferir: ["wn", "Conferir no portal oficial"],
    interno: ["in", "Orientação interna"],
    documento: ["in", "Documento próprio"]
  };

  function badge(doc) {
    const [color, label] = badges[doc.documentId ? "documento" : doc.nivel] || badges.interno;
    return '<span class="bd ' + color + '">' + label + '</span>';
  }

  function external(source) {
    const name = esc(source.nome);
    return source.url ? '<a href="' + esc(source.url) + '" target="_blank" rel="noopener">' + name + '</a>' : name;
  }

  function sourceLink(doc, label = doc.titulo) {
    const destination = doc.documentId ? "documento=" + encodeURIComponent(doc.documentId) : "artigo=" + encodeURIComponent(doc.id);
    return '<a href="#/conhecimento?' + destination + '">' + esc(label) + '</a>';
  }

  function guideLink(guide, label = guide.titulo) {
    return '<a href="#/conhecimento?guia=' + encodeURIComponent(guide.id) + '">' + esc(label) + '</a>';
  }

  function sourceReference(doc) {
    return '<div class="mu">Fonte: ' + external(doc.fonte) + '</div>';
  }

  CV.KnowledgeView = {
    guideLinks(guides) {
      $("#kb-guide-links").innerHTML = guides.map(guide =>
        '<a class="kb-guide-link" href="#/conhecimento?guia=' + encodeURIComponent(guide.id) + '">' +
        '<span class="kb-guide-icon"><svg class="i" aria-hidden="true"><use href="#' + esc(guide.icone) + '"/></svg></span>' +
        '<span><strong>' + esc(guide.titulo) + '</strong><small>' + esc(guide.resumo) + '</small></span>' +
        '<span aria-hidden="true">→</span></a>'
      ).join("");
    },

    guide(guide, articles) {
      const panel = $("#kb-guide");
      panel.hidden = !guide;
      panel.innerHTML = guide ? '<a href="#/conhecimento">Voltar à base</a>' +
        '<h2 id="kb-guide-title" tabindex="-1">' + esc(guide.titulo) + '</h2>' +
        '<h3>O que verificar</h3><ol>' + guide.verificar.map(step => '<li>' + esc(step) + '</li>').join("") + '</ol>' +
        '<h3>O que registrar</h3><p>' + esc(guide.registrar) + '</p>' +
        '<div class="kb-actions"><a class="btn" href="#/checklist?cenario=' + encodeURIComponent(guide.cenario) + '">' +
        '<svg class="i" aria-hidden="true"><use href="#list"/></svg>' + esc(guide.acao) + '</a></div>' +
        '<h3>Fontes do guia</h3><ul class="kb-links">' +
        articles.map(doc => '<li>' + sourceLink(doc) + ' ' + badge(doc) + '</li>').join("") + '</ul>' : "";
    },

    msg(role, text, sources = [], note = "", question = "") {
      const el = document.createElement("div");
      el.className = "msg " + role;
      let html = '<div class="txt">' + esc(text) + '</div>';
      if (sources.length) {
        html += '<details class="src kb-sources"><summary>Trechos das fontes</summary><ol class="kb-links">' +
          sources.map(doc => '<li>' + sourceLink(doc) + ' ' + badge(doc) +
            '<blockquote class="kb-excerpt">' + esc(CV.Knowledge.excerpt(question, doc)) + '</blockquote>' +
            sourceReference(doc) + '</li>').join("") + '</ol></details>';
      }
      if (note) html += '<div class="src">' + esc(note) + '</div>';
      if (role === "a" && sources.length) html += '<div class="kb-actions"><button class="ib" type="button" data-cp>Copiar resposta</button></div>';
      el.innerHTML = html;
      const log = $("#as_log");
      log.append(el);
      log.scrollTop = log.scrollHeight;
      return el;
    },

    cats(categories, selected) {
      $("#k_ct").innerHTML = categories.map(category =>
        '<button class="chip" type="button" data-c="' + esc(category) + '">' + esc(category) + '</button>'
      ).join("");
      this.selectCat(selected);
    },

    selectCat(selected) {
      for (const button of $$("#k_ct button")) {
        const active = button.dataset.c === selected;
        button.classList.toggle("on", active);
        button.setAttribute("aria-pressed", String(active));
      }
    },

    articles(docs, question, guides) {
      $("#k_ls").innerHTML = docs.length ? docs.map(doc => {
        const guide = guides.find(item => item.id === doc.id);
        return '<details class="kb-article" id="kb-artigo-' + esc(doc.id) + '">' +
          '<summary><strong>' + esc(doc.titulo) + '</strong> ' + badge(doc) + '</summary>' +
          '<div class="kb-article-content"><p>' + esc(doc.texto) + '</p>' + sourceReference(doc) +
          (doc.documentId ? '<p>' + sourceLink(doc, "Ler documento") + '</p>' : "") +
          (guide ? '<p>' + guideLink(guide, "Abrir guia da operação") + '</p>' : "") +
          '</div></details>';
      }).join("") : CV.Common.empty(question ? "Nenhum resultado. Tente outro termo ou ajuste o filtro." : "Nenhum documento próprio adicionado.");
    },

    portals(sources) {
      $("#k_pt").innerHTML = sources.map(source => '<li>' + external(source) + '</li>').join("");
    },

    docs(documents) {
      $("#d_ls").innerHTML = documents.length ? documents.map(doc =>
        '<div class="pi"><div><details class="kb-article" id="kb-documento-' + esc(doc.id) + '">' +
        '<summary><strong>' + esc(doc.titulo) + '</strong></summary><div class="kb-article-content">' +
        '<div class="mu">Adicionado em ' + fdt(doc.criado) + '</div><p>' + esc(doc.texto) + '</p></div></details></div>' +
        '<button class="ib" type="button" data-d="' + esc(doc.id) + '" aria-label="Excluir documento">' +
        '<svg class="i" aria-hidden="true"><use href="#trash"/></svg></button></div>'
      ).join("") : CV.Common.empty("Nenhum documento próprio adicionado.");
    },

    readDoc() {
      return { titulo: $("#d_ti").value.trim(), texto: $("#d_tx").value.trim() };
    },
    fillDoc(title, text) {
      $("#d_ti").value = title;
      $("#d_tx").value = text;
    },
    clearDoc() {
      this.fillDoc("", "");
      $("#d_fl").value = "";
    },
    fillAI(config) {
      $("#ai_ep").value = config.endpoint;
      $("#ai_on").checked = config.on;
      $("#ai_tk").value = CV.Assistant.token;
    },
    readAI() {
      return { endpoint: $("#ai_ep").value.trim(), token: $("#ai_tk").value.trim(), on: $("#ai_on").checked };
    }
  };
})(window.CV);
