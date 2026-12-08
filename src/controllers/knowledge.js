(function (CV) {
  "use strict";

  const { $, copy } = CV.U;
  const { Bus, Knowledge, Assistant, AiService, Docs, History, KnowledgeView: view } = CV;
  const { KB: articles, KB_GUIAS: guides, KB_PORTAIS: portals } = CV.Data;
  const allTopics = "Todos";
  const ownDocuments = "Meus documentos";
  const categories = [allTopics, ...new Set(articles.map(article => article.cat)), ownDocuments];

  function toast(message) {
    Bus.emit("toast", message);
  }

  function addDoc() {
    const { titulo, texto } = view.readDoc();
    const result = Docs.add(titulo, texto, 30);
    if (!result.ok) return toast(result.errors[0]);
    view.clearDoc();
    toast("Documento adicionado à base");
  }

  function onFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    const limit = CV.Config.LIMITS.documento;
    if (file.size > limit) return toast("Selecione um arquivo de até " + Math.round(limit / 1000) + " KB.");
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result);
      if (/\.json$/i.test(file.name)) {
        let json;
        try { json = JSON.parse(text); } catch { return toast("JSON inválido."); }
        const list = Array.isArray(json) ? json : json?.documentos;
        if (Array.isArray(list)) {
          const { added, errors } = Docs.addMany(list, 30);
          view.clearDoc();
          return toast(added + " documento(s) importado(s)." + (errors.length ? " " + errors[0] : ""));
        }
      }
      view.fillDoc(file.name.replace(/\.[^.]+$/, ""), text);
      toast("Arquivo carregado. Revise o texto e clique em Adicionar à base.");
    };
    reader.onerror = () => toast("Não foi possível ler o arquivo.");
    reader.readAsText(file);
  }

  function openDetails(details) {
    if (!details) return;
    details.open = true;
    const summary = $("summary", details);
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: "start" });
  }

  CV.KnowledgeController = {
    init() {
      const query = $("#as_q");
      const askButton = $("#as_go");
      const guideMenu = $("#kb-guides");
      const documents = $("#kb-documents");
      let category = allTopics;
      let openedGuide = null;

      function scope() {
        return category === allTopics ? undefined : category;
      }

      function renderArticles() {
        const question = query.value.trim();
        const topic = scope();
        guideMenu.hidden = Boolean(question || openedGuide);
        let hits;
        if (question) {
          hits = Knowledge.search(question, 12, topic).map(result => result.doc);
        } else {
          hits = articles.filter(article => !topic || article.cat === topic);
          if (!topic || topic === ownDocuments) {
            const seen = new Set();
            for (const doc of Docs.chunks()) {
              if (seen.has(doc.documentId)) continue;
              seen.add(doc.documentId);
              hits.push(doc);
            }
          }
        }
        view.selectCat(category);
        view.articles(hits, question, guides);
      }

      async function ask(question) {
        const results = Knowledge.search(question, 5, scope());
        const local = Knowledge.answer(question, results);
        view.msg("u", question);
        if (!local) {
          view.msg("a", "Não encontrei uma fonte para essa pergunta. Tente buscar pelo nome do documento ou consulte os portais oficiais.");
          History.add("Consulta", question, { detalhes: "Sem resultado na base" });
          return;
        }

        let text = local;
        let note = "";
        let sources = [results[0].doc, Knowledge.related(results)].filter(Boolean);
        if (Assistant.ready()) {
          const loading = view.msg("a", "Consultando a IA…");
          try {
            text = await AiService.ask(question, results);
            sources = results.map(result => result.doc);
            note = "Resposta redigida por IA. Confira os trechos das fontes.";
          } catch (error) {
            note = "IA indisponível (" + error.message + "). Exibindo a resposta da busca local.";
          } finally {
            loading.remove();
          }
        }
        view.msg("a", text, sources, note, question);
        History.add("Consulta", question, { detalhes: text.slice(0, 300) });
      }

      $("#kb-query").addEventListener("submit", async event => {
        event.preventDefault();
        const question = query.value.trim();
        if (!question || askButton.disabled) return;
        askButton.disabled = true;
        try { await ask(question); }
        finally { askButton.disabled = false; }
      });
      query.addEventListener("input", renderArticles);
      $("#k_ct").addEventListener("click", event => {
        const button = event.target.closest("[data-c]");
        if (!button) return;
        category = button.dataset.c;
        renderArticles();
      });
      $("#as_log").addEventListener("click", event => {
        const button = event.target.closest("[data-cp]");
        if (button) copy($(".txt", button.closest(".msg")).textContent);
      });

      Bus.on("route:kb", route => {
        openedGuide = guides.find(guide => guide.id === route.params.get("guia"));
        view.guide(openedGuide, openedGuide?.fontes.map(id => articles.find(doc => doc.id === id)) || []);
        guideMenu.hidden = Boolean(query.value.trim() || openedGuide);
        if (openedGuide) {
          const heading = $("#kb-guide-title");
          heading.focus({ preventScroll: true });
          heading.scrollIntoView({ block: "start" });
        }

        const articleId = route.params.get("artigo");
        if (articles.some(doc => doc.id === articleId)) {
          const elementId = "kb-artigo-" + articleId;
          if (!document.getElementById(elementId)) {
            query.value = "";
            category = allTopics;
            renderArticles();
          }
          openDetails(document.getElementById(elementId));
        }

        const doc = document.getElementById("kb-documento-" + route.params.get("documento"));
        if (doc) {
          documents.open = true;
          openDetails(doc);
        }
      });

      $("#d_sv").onclick = addDoc;
      $("#d_fl").onchange = onFile;
      $("#d_ls").addEventListener("click", event => {
        const button = event.target.closest("[data-d]");
        if (button && confirm("Excluir este documento da base?")) Docs.remove(button.dataset.d);
      });
      Bus.on("docs:changed", () => {
        view.docs(Docs.items);
        renderArticles();
      });

      $("#ai_sv").onclick = () => {
        const config = view.readAI();
        if (!Assistant.validEndpoint(config.endpoint)) return toast("Informe um endereço de servidor HTTP ou HTTPS válido.");
        Assistant.token = config.token;
        if (!Assistant.saveCfg({ endpoint: config.endpoint, on: config.on })) return toast("Não foi possível salvar a configuração.");
        toast(config.on ? "IA ativada. O token vale apenas nesta aba." : "Configuração salva com a IA desativada.");
      };
      $("#ai_test").onclick = async () => {
        const config = view.readAI();
        if (!Assistant.validEndpoint(config.endpoint)) return toast("Informe um endereço de servidor válido.");
        Assistant.token = config.token;
        Assistant.saveCfg({ endpoint: config.endpoint, on: config.on });
        toast("Testando conexão…");
        const health = await AiService.health();
        toast(!health.ok ? "O servidor de IA não respondeu." :
          health.ia ? "Servidor de IA conectado." : "Servidor conectado. Configure ANTHROPIC_API_KEY no servidor.");
      };

      view.guideLinks(guides);
      view.portals(portals);
      view.fillAI(Assistant.cfg());
      view.docs(Docs.items);
      view.cats(categories, category);
      renderArticles();
    }
  };
})(window.CV);
