(function () {
  "use strict";
  const adapter = window.SANTINO_CATALOG;
  const configuredSource = window.SANTINO_CATALOG_CONFIG && window.SANTINO_CATALOG_CONFIG.source;
  const source = adapter && typeof adapter.getSource === "function" ? adapter.getSource() : configuredSource;
  if (source !== "supabase") return;

  const results = document.getElementById("searchResults");
  const count = document.getElementById("resultCount");
  const title = document.getElementById("resultsTitle");
  const input = document.getElementById("siteSearchInput");
  const params = new URLSearchParams(window.location.search);
  const query = String(params.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 100);
  const selectedSuggestion = String(params.get("suggest") || "").replace(/\s+/g, " ").trim().slice(0, 100);
  const effectiveQuery = selectedSuggestion || query;
  const suggestionNode = document.getElementById("searchSuggestion");
  const searchAssist = window.SANTINO_SEARCH;
  if (input) input.value = query;

  function showError() {
    if (title) title.textContent = "Catálogo indisponível";
    if (count) count.textContent = "";
    if (results) {
      const message = document.createElement("p");
      message.className = "empty-state";
      message.setAttribute("role", "alert");
      message.textContent = "Não foi possível consultar o catálogo publicado. Atualize a página para tentar novamente.";
      results.replaceChildren(message);
    }
  }
  if (!adapter || typeof adapter.load !== "function") { showError(); return; }
  if (results) results.textContent = "Carregando catálogo publicado…";

  function normalize(value) {
    return searchAssist && typeof searchAssist.normalize === "function"
      ? searchAssist.normalize(value)
      : String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
  function showSuggestion(suggestion) {
    if (!suggestionNode || !suggestion) return;
    suggestionNode.replaceChildren(document.createTextNode(selectedSuggestion
      ? "Você pesquisou “" + query + "”. Exibindo resultados para “" + selectedSuggestion + "”."
      : "Você quis dizer "));
    if (!selectedSuggestion) {
      const link = document.createElement("a");
      link.href = "buscar.html?q=" + encodeURIComponent(query) + "&suggest=" + encodeURIComponent(suggestion.name);
      link.textContent = suggestion.name + "?";
      suggestionNode.append(link);
    }
    suggestionNode.hidden = false;
  }
  function showAlternatives(rows) {
    const box = document.createElement("div");
    box.className = "empty-state search-alternatives";
    const message = document.createElement("p");
    message.textContent = "Nenhuma fragrância encontrada. Tente outra grafia, pesquise por uma marca ou navegue diretamente por categoria.";
    box.append(message);
    const nav = document.createElement("nav");
    nav.setAttribute("aria-label", "Alternativas de busca");
    [["Frascos inteiros", "frascos.html"], ["Decants", "decants.html"], ["Kits", "kits.html"]].forEach(function (entry) {
      const link = document.createElement("a"); link.href = entry[1]; link.textContent = entry[0]; nav.append(link);
    });
    if (searchAssist && typeof searchAssist.popularBrands === "function") {
      searchAssist.popularBrands(rows, 4).forEach(function (brand) {
        const link = document.createElement("a");
        link.href = "buscar.html?q=" + encodeURIComponent(brand);
        link.textContent = brand;
        nav.append(link);
      });
    }
    box.append(nav); results.replaceChildren(box);
  }
  function renderCard(product) {
    const article = document.createElement("article"); article.className = "result-card";
    const link = document.createElement("a"); link.className = "result-image-link";
    link.href = "produto.html?v=20261219-1&id=" + encodeURIComponent(product.id);
    link.setAttribute("aria-label", "Ver detalhes de " + product.name);
    const frame = document.createElement("span");
    frame.className = "result-image" + (product.category === "Decant" ? " result-image-decant" : "");
    if (product.image) {
      const image = document.createElement("img"); image.src = product.image;
      image.alt = (product.category === "Decant" ? "Foto do decant de " : "Frasco inteiro de ") + product.name;
      image.loading = "lazy"; image.decoding = "async"; image.referrerPolicy = "no-referrer";
      image.addEventListener("error", function () { image.hidden = true; frame.classList.add("is-missing"); }, { once: true });
      frame.append(image);
    } else frame.classList.add("is-missing");
    const fallback = document.createElement("span"); fallback.className = "result-image-fallback";
    fallback.setAttribute("aria-hidden", "true"); fallback.textContent = "SANTINO"; frame.append(fallback); link.append(frame);
    const type = document.createElement("div"); type.className = "result-type"; type.textContent = product.category;
    const name = document.createElement("h3"); name.textContent = product.name;
    const brand = document.createElement("div"); brand.className = "result-brand"; brand.textContent = product.brand;
    const detail = document.createElement("a"); detail.className = "btn"; detail.href = link.href; detail.textContent = "Ver fragrância";
    article.append(link, type, name, brand, detail); return article;
  }

  const staticIndex = Array.isArray(window.SANTINO_STATIC_SEARCH_INDEX) ? window.SANTINO_STATIC_SEARCH_INDEX : [];
  const staticById = new Map(staticIndex.map(function (item) { return [item.id, item]; }));
  const staticDecants = staticIndex.filter(function (item) { return item.category === "Decant"; });
  const staticFullSize = staticIndex.filter(function (item) { return item.category === "Frasco inteiro"; });
  adapter.load({ decants: staticDecants, fullSize: staticFullSize }).then(function (catalog) {
    if (catalog.error) { showError(); return; }
    const rows = []
      .concat(catalog.decants.map(function (item) {
        const meta = staticById.get(item.id) || {};
        return { ...item, category: "Decant", terms: meta.terms || "" };
      }))
      .concat(catalog.fullSize.map(function (item) {
        const meta = staticById.get(item.id) || {};
        return { ...item, category: "Frasco inteiro", terms: meta.terms || "" };
      }));
    const suggestion = query && !selectedSuggestion && searchAssist && typeof searchAssist.findSuggestion === "function"
      ? searchAssist.findSuggestion(rows, query)
      : null;
    if (selectedSuggestion) showSuggestion({ name: selectedSuggestion });
    else if (suggestion) showSuggestion(suggestion);
    const tokens = normalize(effectiveQuery).split(/\s+/).filter(Boolean);
    const matches = effectiveQuery ? rows.filter(function (product) {
      const searchable = normalize(product.name + " " + product.brand + " " + product.category + " " + product.terms);
      return tokens.every(function (token) { return searchable.includes(token); });
    }) : rows;
    if (title) title.textContent = effectiveQuery ? "Resultados para “" + effectiveQuery + "”" : "Catálogo publicado";
    if (count) count.textContent = matches.length +
      (query ? (matches.length === 1 ? " resultado" : " resultados") : " fragrâncias");
    if (!results) return;
    if (!matches.length) {
      const empty = document.createElement("div"); empty.className = "empty-state";
      const strong = document.createElement("strong");
      strong.textContent = effectiveQuery ? "Nenhuma fragrância encontrada." : "Nenhuma fragrância publicada.";
      empty.append(strong);
      results.replaceChildren(empty);
      if (effectiveQuery) showAlternatives(rows);
      return;
    }
    results.replaceChildren(...matches.map(renderCard));
  }).catch(showError);
})();
