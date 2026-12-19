(function (root) {
  "use strict";
  const CART_KEY = "santino_nobre_cart";
  const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  function money(value) { return currency.format(Number(value)); }

  function initialize() {
    const grid = document.getElementById("kitGrid");
    if (!grid) return;
    grid.replaceChildren();
    const intro = document.querySelector("main .intro");
    if (intro) intro.textContent = "Kits e variantes apresentados conforme as combinações atualmente publicadas no catálogo SANTINO.";
    const adapter = root.SANTINO_CATALOG;
    if (!adapter || typeof adapter.loadKits !== "function") {
      showMessage(grid, "Não foi possível carregar o catálogo de kits. Tente novamente mais tarde.", true);
      return;
    }
    showMessage(grid, "Carregando kits publicados…", false);
    adapter.loadKits().then(function (result) {
      if (result.error) {
        showMessage(grid, "Não foi possível consultar os kits publicados. Atualize a página para tentar novamente.", true);
        return;
      }
      if (!result.kits.length) {
        showMessage(grid, "Nenhum kit está publicado no momento.", false);
        return;
      }
      grid.replaceChildren(...result.kits.map(renderKit));
      updateCartCount();
    }).catch(function () {
      showMessage(grid, "Não foi possível consultar os kits publicados. Atualize a página para tentar novamente.", true);
    });
  }
  function showMessage(grid, message, isError) {
    const node = document.createElement("p");
    node.className = "kit-empty-state";
    if (isError) node.setAttribute("role", "alert");
    node.textContent = message;
    grid.replaceChildren(node);
  }
  function renderKit(kit, index) {
    const card = document.createElement("article"); card.className = "kit-card"; card.id = "kit-" + kit.id;
    card.dataset.kit = kit.id;
    const top = document.createElement("div"); top.className = "kit-top";
    const heading = document.createElement("div");
    const label = document.createElement("div"); label.className = "kit-label";
    label.textContent = "KIT " + String(index + 1).padStart(2, "0");
    const titleRow = document.createElement("div"); titleRow.className = "kit-title-row";
    const title = document.createElement("h2"); title.textContent = kit.name; titleRow.append(title);
    if (kit.label) { const pill = document.createElement("span"); pill.className = "kit-pill"; pill.textContent = kit.label; titleRow.append(pill); }
    heading.append(label, titleRow); top.append(heading); card.append(top);
    if (kit.description) { const desc = document.createElement("p"); desc.className = "kit-desc"; desc.textContent = kit.description; card.append(desc); }

    const list = document.createElement("div"); list.className = "kit-product-list";
    const states = kit.components.map(createComponent);
    states.forEach(function (state) { list.append(state.node); });
    card.append(list);

    const bottom = document.createElement("div"); bottom.className = "kit-bottom";
    const totalWrap = document.createElement("div");
    const totalLabel = document.createElement("div"); totalLabel.className = "kit-total-label"; totalLabel.textContent = "Valor da seleção";
    const total = document.createElement("span"); total.className = "kit-price"; total.textContent = money(calculateTotal(states));
    totalWrap.append(totalLabel, total);
    const add = document.createElement("button"); add.type = "button"; add.className = "kit-add";
    add.textContent = "Adicionar combo ao carrinho";
    add.addEventListener("click", function () { addKitToCart(states); });
    bottom.append(totalWrap, add); card.append(bottom);
    const note = document.createElement("p"); note.className = "kit-note";
    note.textContent = "Personalize os volumes e quantidades permitidos. O valor usa os preços publicados.";
    card.append(note);
    function refresh() { total.textContent = money(calculateTotal(states)); }
    states.forEach(function (state) {
      state.volume.addEventListener("change", refresh);
      state.quantity.addEventListener("change", refresh);
    });
    return card;
  }
  function createComponent(component) {
    const product = component.product;
    const node = document.createElement("div"); node.className = "kit-product";
    const imageWrap = document.createElement("div"); imageWrap.className = "kit-product-img";
    const fallback = document.createElement("span"); fallback.className = "img-fallback";
    fallback.textContent = "SANTINO"; fallback.style.display = "none";
    if (product.image) {
      const image = document.createElement("img"); image.src = product.image;
      image.alt = "Frasco de " + product.name; image.loading = "lazy"; image.decoding = "async";
      image.addEventListener("error", function () { image.hidden = true; fallback.style.display = "block"; }, { once: true });
      imageWrap.append(image);
    } else fallback.style.display = "block";
    imageWrap.append(fallback);

    const main = document.createElement("div"); main.className = "kit-product-main";
    const head = document.createElement("div"); head.className = "kit-product-head";
    const text = document.createElement("div");
    const name = document.createElement("h3"); name.textContent = product.name;
    const brand = document.createElement("div"); brand.className = "kit-brand"; brand.textContent = product.brand;
    text.append(name, brand); head.append(text); main.append(head);
    if (product.description) { const desc = document.createElement("div"); desc.className = "kit-note-short"; desc.textContent = product.description; main.append(desc); }

    const controls = document.createElement("div"); controls.className = "kit-controls";
    const volumeLabel = document.createElement("label"); volumeLabel.textContent = "Volume";
    const volume = document.createElement("select"); volume.setAttribute("aria-label", "Volume de " + product.name);
    component.variants.forEach(function (variant) {
      const option = document.createElement("option"); option.value = String(variant.id);
      option.textContent = variant.label; volume.append(option);
    });
    volumeLabel.append(volume);
    const quantityLabel = document.createElement("label"); quantityLabel.textContent = "Quantidade";
    const quantity = document.createElement("select"); quantity.setAttribute("aria-label", "Quantidade de " + product.name);
    const min = Math.max(1, Number(component.min_quantity) || 1);
    const max = Math.max(min, Number(component.max_quantity) || min);
    for (let value = min; value <= max; value += 1) {
      const option = document.createElement("option"); option.value = String(value);
      option.textContent = String(value); quantity.append(option);
    }
    quantityLabel.append(quantity); controls.append(volumeLabel, quantityLabel);
    main.append(controls); node.append(imageWrap, main);
    return { node, component, volume, quantity };
  }
  function selectedVariant(state) {
    return state.component.variants.find(function (variant) {
      return Number(variant.id) === Number(state.volume.value);
    }) || state.component.variants[0];
  }
  function calculateTotal(states) {
    return states.reduce(function (sum, state) {
      const variant = selectedVariant(state);
      return sum + (Number(variant.price) || 0) * (Number(state.quantity.value) || 0);
    }, 0);
  }
  function readCart() {
    try {
      const value = JSON.parse(root.localStorage.getItem(CART_KEY) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (error) { return null; }
  }
  function addKitToCart(states) {
    const cart = readCart();
    if (!cart) { root.alert("Não foi possível ler o carrinho neste navegador. Tente novamente."); return; }
    states.forEach(function (state) {
      const product = state.component.product;
      const variant = selectedVariant(state);
      const quantity = Number(state.quantity.value);
      if (!variant || !Number.isFinite(Number(variant.price)) || quantity < 1) return;
      const key = product.id + "-" + variant.ml;
      const existing = cart.find(function (item) { return item && item.key === key; });
      if (existing) {
        existing.qty = (Number(existing.qty) || 0) + quantity;
        existing.name = product.name;
        existing.brand = product.brand;
        existing.price = Number(variant.price);
        existing.image = variant.image || product.image || existing.image || "";
      } else {
        cart.push({
          key, id: product.id, name: product.name, brand: product.brand,
          image: variant.image || product.image || "", ml: Number(variant.ml),
          price: Number(variant.price), qty: quantity, category: "Decant",
        });
      }
    });
    try { root.localStorage.setItem(CART_KEY, JSON.stringify(cart)); }
    catch (error) { root.alert("Não foi possível salvar os itens deste combo neste navegador. Tente novamente."); return; }
    updateCartCount();
    root.dispatchEvent(new Event("santino:cart-updated"));
    if (root.SantinoCartToast) root.SantinoCartToast("Kit adicionado ao carrinho.");
  }
  function updateCartCount() {
    const cart = readCart();
    if (!cart) return;
    const count = cart.reduce(function (sum, item) { return sum + (Number(item && item.qty) || 0); }, 0);
    const target = document.getElementById("cartCount");
    if (target) target.textContent = String(count);
  }
  root.SANTINO_KITS_CATALOG = Object.freeze({ initialize });
})(window);
