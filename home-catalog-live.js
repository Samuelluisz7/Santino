(function () {
  "use strict";
  const adapter = window.SANTINO_CATALOG;
  const configuredSource = window.SANTINO_CATALOG_CONFIG && window.SANTINO_CATALOG_CONFIG.source;
  const source = adapter && typeof adapter.getSource === "function" ? adapter.getSource() : configuredSource;
  if (source !== "supabase") return;

  const grid = document.getElementById("homeFeaturedGrid");
  const status = document.getElementById("homeFeaturedStatus");
  const recommendedGrid = document.querySelector(".home-recommended-grid");
  const recommendedCardNodes = Array.from(document.querySelectorAll(".recommended-card"));
  const sourceNode = document.getElementById("homeFeaturedProducts");
  function setStatus(message, error) {
    if (!status) return;
    status.textContent = message;
    if (error) status.setAttribute("role", "alert");
  }
  if (grid) grid.replaceChildren();
  if (recommendedGrid) recommendedGrid.replaceChildren();
  if (!adapter || typeof adapter.load !== "function" || !sourceNode) {
    setStatus("Não foi possível carregar o catálogo publicado. Tente novamente mais tarde.", true);
    return;
  }

  let featuredStatic = [];
  try { featuredStatic = JSON.parse(sourceNode.textContent); } catch (error) {
    setStatus("Não foi possível interpretar a seleção da homepage.", true);
    return;
  }
  if (!Array.isArray(featuredStatic)) featuredStatic = [];
  const recommendedStatic = recommendedCardNodes.map(function (card) {
    let id = "";
    try { id = new URL(card.getAttribute("href") || "", window.location.href).searchParams.get("id") || ""; } catch (error) {}
    const meta = card.querySelector(".recommended-meta");
    const concentration = card.querySelector(".recommended-concentration");
    const image = card.querySelector("img");
    return {
      id,
      className: card.className,
      tag: meta ? meta.textContent.trim() : "",
      concentration: concentration ? concentration.textContent.trim() : "",
      image: image ? image.getAttribute("src") || "" : "",
    };
  }).filter(function (item) { return Boolean(item.id); });

  function imageFrame(src, alt, className) {
    const frame = document.createElement("span");
    frame.className = className;
    if (!src) { frame.textContent = "SANTINO"; return frame; }
    const image = document.createElement("img");
    image.src = src;
    image.alt = alt;
    image.loading = "lazy";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    const fallback = document.createElement("span");
    fallback.className = "home-product-fallback";
    fallback.textContent = "SANTINO";
    fallback.hidden = true;
    image.addEventListener("error", function () {
      image.hidden = true;
      fallback.hidden = false;
    }, { once: true });
    frame.append(image, fallback);
    return frame;
  }

  function addToCart(product, volume) {
    const amount = Number(volume.price);
    if (!Number.isFinite(amount)) return;
    let cart;
    try { cart = JSON.parse(window.localStorage.getItem("santino_nobre_cart") || "[]"); }
    catch (error) { setStatus("Não foi possível ler o carrinho neste navegador.", true); return; }
    if (!Array.isArray(cart)) { setStatus("O carrinho salvo não está disponível.", true); return; }
    const key = product.id + "-" + volume.ml;
    const existing = cart.find(function (item) { return item && item.key === key; });
    if (existing) {
      existing.qty = (Number(existing.qty) || 0) + 1;
      existing.name = product.name;
      existing.brand = product.brand;
      existing.price = amount;
      existing.image = product.image || existing.image || "";
    } else cart.push({
      key, id: product.id, name: product.name, brand: product.brand,
      ml: Number(volume.ml), price: amount, qty: 1, category: "Decant", image: product.image || "",
    });
    try { window.localStorage.setItem("santino_nobre_cart", JSON.stringify(cart)); }
    catch (error) { setStatus("Não foi possível salvar no carrinho.", true); return; }
    const count = cart.reduce(function (sum, item) { return sum + (Number(item && item.qty) || 0); }, 0);
    document.querySelectorAll("#homeCartCount").forEach(function (counter) { counter.textContent = String(count); });
    window.dispatchEvent(new Event("santino:cart-updated"));
    setStatus(product.name + " de " + volume.ml + " ml foi adicionado ao carrinho.");
  }

  function renderDecants(products) {
    if (!grid) return;
    const byId = new Map(products.map(function (product) { return [product.id, product]; }));
    const ordered = featuredStatic.map(function (item) { return byId.get(item.id); }).filter(Boolean);
    ordered.forEach(function (product) {
      const volumes = (product.volumes || []).filter(function (volume) {
        return volume.price !== null && volume.price !== undefined && Number.isFinite(Number(volume.price));
      });
      if (!volumes.length) return;
      const card = document.createElement("article");
      card.className = "home-product-card";
      const detail = document.createElement("a");
      detail.className = "home-product-detail";
      detail.href = "produto.html?id=" + encodeURIComponent(product.id);
      detail.setAttribute("aria-label", "Ver detalhes de " + product.name);
      detail.append(imageFrame(product.image, "Imagem de referência de " + product.name + "; produto vendido: decant SANTINO", "home-product-image"));
      const name = document.createElement("strong"); name.textContent = product.name;
      const brand = document.createElement("span"); brand.className = "home-product-brand"; brand.textContent = product.brand;
      const concentration = document.createElement("span"); concentration.className = "home-product-concentration";
      concentration.textContent = product.concentration || "Concentração não informada";
      detail.append(name, brand, concentration);

      const controls = document.createElement("div"); controls.className = "home-product-controls";
      const volumeLabel = document.createElement("label"); volumeLabel.textContent = "Volume";
      const select = document.createElement("select"); select.setAttribute("aria-label", "Volume de " + product.name);
      volumes.forEach(function (volume) {
        const option = document.createElement("option"); option.value = String(volume.ml);
        option.textContent = volume.label || (volume.ml + " ml"); select.append(option);
      });
      volumeLabel.append(select);
      const price = document.createElement("strong"); price.className = "home-product-price";
      function updatePrice() {
        const selected = volumes.find(function (volume) { return Number(volume.ml) === Number(select.value); });
        price.textContent = selected ? new Intl.NumberFormat("pt-BR", {style:"currency",currency:"BRL"}).format(Number(selected.price)) : "Indisponível";
      }
      select.addEventListener("change", updatePrice); updatePrice(); controls.append(volumeLabel, price);

      const add = document.createElement("button"); add.className = "home-product-add"; add.type = "button";
      add.textContent = "Adicionar ao carrinho";
      add.addEventListener("click", function () {
        const selected = volumes.find(function (volume) { return Number(volume.ml) === Number(select.value); });
        if (selected) addToCart(product, selected);
      });
      card.append(detail, controls, add); grid.append(card);
    });
  }

  function renderRecommended(products) {
    if (!recommendedGrid) return;
    const byId = new Map(products.map(function (product) { return [product.id, product]; }));
    recommendedStatic.forEach(function (metadata) {
      const product = byId.get(metadata.id);
      if (!product) return;
      const card = document.createElement("a"); card.className = metadata.className || "recommended-card";
      card.href = "produto.html?id=" + encodeURIComponent(product.id);
      const imageWrap = document.createElement("span"); imageWrap.className = "recommended-image";
      const image = document.createElement("img"); image.src = product.image || metadata.image;
      image.alt = "Perfume " + product.name; image.loading = "lazy"; image.decoding = "async";
      image.addEventListener("error", function () { image.hidden = true; }, { once: true });
      imageWrap.append(image);
      const meta = document.createElement("span"); meta.className = "recommended-meta"; meta.textContent = metadata.tag || product.brand;
      const name = document.createElement("strong"); name.textContent = product.name;
      const concentration = document.createElement("span"); concentration.className = "recommended-concentration";
      concentration.textContent = metadata.concentration || product.concentration || "Concentração não informada";
      const action = document.createElement("span"); action.className = "recommended-action"; action.textContent = "Conhecer fragrância ↗";
      card.append(imageWrap, meta, name, concentration, action); recommendedGrid.append(card);
    });
  }

  setStatus("Carregando fragrâncias publicadas…");
  adapter.load({ decants: featuredStatic, fullSize: recommendedStatic }).then(function (result) {
    if (result.error) { setStatus("Não foi possível carregar o catálogo publicado. Atualize a página.", true); return; }
    renderDecants(result.decants);
    renderRecommended(result.fullSize);
    if (!result.decants.length && !result.fullSize.length) setStatus("Ainda não há fragrâncias publicadas no catálogo.");
    else setStatus("");
  }).catch(function () {
    setStatus("Não foi possível carregar o catálogo publicado. Atualize a página.", true);
  });
})();
