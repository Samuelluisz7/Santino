/* SANTINO — comportamento compartilhado entre as páginas. */
(function () {
  "use strict";

  const file = (window.location.pathname.split("/").pop() || "index.html").split("?")[0];
  const params = new URLSearchParams(window.location.search);
  let activePage = file || "index.html";

  if (activePage === "produto.html") {
    activePage = (params.get("id") || "").startsWith("full-") ? "frascos.html" : "decants.html";
    if ((params.get("id") || "").startsWith("full-")) {
      document.body.classList.add("full-size-mode");
    }
  }

  document.querySelectorAll("header nav a[href], .catalog-nav a[href], .nav-links a[href]").forEach(function (link) {
    const href = (link.getAttribute("href") || "").split("?")[0];
    const known = ["index.html", "decants.html", "frascos.html", "kits.html"];
    if (!known.includes(href)) return;

    if (href === activePage) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });

  function updateCartCounters() {
    try {
      const stored = JSON.parse(window.localStorage.getItem("santino_nobre_cart") || "[]");
      const count = Array.isArray(stored) ? stored.reduce(function (sum, item) {
        return sum + (Number(item && item.qty) || 0);
      }, 0) : 0;
      document.querySelectorAll("#homeCartCount, #cartCount, #searchCartCount, #policyCartCount").forEach(function (counter) {
        counter.textContent = String(count);
      });
    } catch (error) {
      /* A loja continua navegável se o armazenamento estiver indisponível. */
    }
  }
  updateCartCounters();


  function readCartCount() {
    try {
      const items = JSON.parse(window.localStorage.getItem("santino_nobre_cart") || "[]");
      return Array.isArray(items) ? items.reduce(function (sum, item) {
        return sum + (Number(item && item.qty) || 0);
      }, 0) : 0;
    } catch (error) {
      return null;
    }
  }

  function readCartItems() {
    try {
      const items = JSON.parse(window.localStorage.getItem("santino_nobre_cart") || "[]");
      return Array.isArray(items) ? items : [];
    } catch (error) {
      return [];
    }
  }

  function globalCartEscape(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  let globalCartRoot = null;
  if (document.querySelector(".cart-link, .cart-button")) {
    globalCartRoot = document.createElement("div");
    globalCartRoot.className = "santino-global-cart";
    globalCartRoot.id = "santinoGlobalCart";
    globalCartRoot.setAttribute("aria-hidden", "true");
    globalCartRoot.innerHTML = `
      <button class="santino-global-cart-backdrop" type="button" data-global-cart-close aria-label="Fechar carrinho"></button>
      <section class="santino-global-cart-panel" role="dialog" aria-modal="true" aria-labelledby="santinoGlobalCartTitle" tabindex="-1">
        <header class="santino-global-cart-head">
          <div><span class="santino-global-cart-kicker">SANTINO</span><h2 id="santinoGlobalCartTitle">Seu carrinho</h2></div>
          <button class="santino-global-cart-close" type="button" data-global-cart-close aria-label="Fechar carrinho">×</button>
        </header>
        <div class="santino-global-cart-goal" id="santinoGlobalCartGoal" hidden>
          <p id="santinoGlobalCartGoalCopy"></p><div class="santino-global-cart-track"><span id="santinoGlobalCartGoalFill"></span></div>
          <div class="santino-global-cart-goal-meta"><span id="santinoGlobalCartGoalValue"></span><span>Meta: R$ 80,00</span></div>
        </div>
        <div class="santino-global-cart-items" id="santinoGlobalCartItems">
          <div class="santino-global-cart-demand" id="santinoGlobalCartDemand" hidden></div>
        </div>
        <footer class="santino-global-cart-footer">
          <div class="santino-global-cart-summary">
            <div><span>Subtotal dos produtos conhecidos</span><strong id="santinoGlobalCartSubtotal"></strong></div>
            <div id="santinoGlobalCartDiscountRow" hidden><span>Desconto nos decants</span><strong id="santinoGlobalCartDiscount"></strong></div>
            <div class="santino-global-cart-total"><span>Total dos produtos, sem frete</span><strong id="santinoGlobalCartTotal"></strong></div>
            <p id="santinoGlobalCartPending" hidden></p>
          </div>
          <p class="santino-global-cart-shipping-note">Este total não inclui frete. Para entrega em Viçosa, informe o bairro; para outras cidades, informe o CEP. A SANTINO confirmará custo e prazo antes do pagamento. Frete desconhecido não é gratuito.</p>
          <div class="santino-global-cart-delivery">
            <label for="santinoGlobalCartDeliveryType">Local da entrega</label>
            <select id="santinoGlobalCartDeliveryType" aria-describedby="santinoGlobalCartDeliveryHelp">
              <option value="vicosa">Viçosa — entrega local</option>
              <option value="other">Outra cidade — envio</option>
            </select>
            <label for="santinoGlobalCartDeliveryValue" id="santinoGlobalCartDeliveryLabel">Bairro para entrega em Viçosa</label>
            <input id="santinoGlobalCartDeliveryValue" type="text" maxlength="80" placeholder="Ex.: Centro" autocomplete="off" required aria-describedby="santinoGlobalCartDeliveryHelp">
            <small id="santinoGlobalCartDeliveryHelp">Informe apenas o bairro ou CEP nesta etapa. O endereço completo será solicitado no atendimento, se necessário.</small>
            <p id="santinoGlobalCartDeliveryError" role="alert" hidden></p>
            <p id="santinoGlobalCartCepStatus" class="santino-global-cart-cep-status" role="status" aria-live="polite" hidden></p>
          </div>
          <button class="santino-global-cart-checkout" type="button" id="santinoGlobalCartCheckout">Enviar pedido para conferência</button>
          <button class="santino-global-cart-copy" type="button" id="santinoGlobalCartCopy">Copiar pedido</button>
          <p class="santino-global-cart-note">O atendimento público cadastrado é pelo WhatsApp. O pedido só será confirmado depois da revisão dos produtos, preços, disponibilidade, entrega e pagamento.</p>
        </footer>
      </section>`;
    document.body.appendChild(globalCartRoot);
  }

  function globalCartMoney(value) {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
  }

  function summarizeDecantDemand(items) {
    const helpers = window.SANTINO_ORDER_HELPERS;
    return helpers && typeof helpers.summarizeDecantDemand === "function"
      ? helpers.summarizeDecantDemand(items)
      : [];
  }

  function buildGlobalCartMessage(items, delivery) {
    const helpers = window.SANTINO_ORDER_HELPERS;
    if (!helpers || typeof helpers.buildOrderMessage !== "function") {
      throw new Error("Não foi possível preparar a mensagem do pedido.");
    }
    return helpers.buildOrderMessage(items, delivery, globalCartMoney);
  }

  let cartCepLookup = null;
  let cartCepLookupSequence = 0;

  function currentCartDelivery(requireValue) {
    const type = globalCartRoot.querySelector("#santinoGlobalCartDeliveryType");
    const input = globalCartRoot.querySelector("#santinoGlobalCartDeliveryValue");
    const error = globalCartRoot.querySelector("#santinoGlobalCartDeliveryError");
    const raw = input ? input.value : "";
    if (!requireValue && !String(raw).trim()) {
      if (error) { error.hidden = true; error.textContent = ""; }
      return null;
    }
    const helpers = window.SANTINO_ORDER_HELPERS;
    const result = helpers && typeof helpers.validateDelivery === "function"
      ? helpers.validateDelivery(type ? type.value : "", raw)
      : { valid: false, error: "Não foi possível validar o local de entrega. Atualize a página e tente novamente." };
    if (result.valid && result.type === "other" && cartCepLookup &&
        cartCepLookup.cep === result.value.replace(/\D/g, "")) {
      result.city = cartCepLookup.city;
      result.state = cartCepLookup.state;
      result.neighborhood = cartCepLookup.neighborhood;
      result.street = cartCepLookup.street;
    }
    if (error) {
      error.textContent = result.valid ? "" : result.error;
      error.hidden = Boolean(result.valid);
    }
    if (!result.valid && input) input.focus();
    return result.valid ? result : false;
  }

  function updateCartDeliveryMode() {
    const type = globalCartRoot.querySelector("#santinoGlobalCartDeliveryType");
    const label = globalCartRoot.querySelector("#santinoGlobalCartDeliveryLabel");
    const input = globalCartRoot.querySelector("#santinoGlobalCartDeliveryValue");
    const help = globalCartRoot.querySelector("#santinoGlobalCartDeliveryHelp");
    if (!type || !label || !input) return;
    if (type.value === "other") {
      label.textContent = "CEP de destino";
      input.placeholder = "00000-000";
      input.maxLength = 9;
      input.inputMode = "numeric";
      input.autocomplete = "postal-code";
      if (help) help.textContent = "Informe o CEP para a SANTINO consultar o custo e o prazo do envio. Não inclua endereço completo nesta etapa.";
    } else {
      label.textContent = "Bairro para entrega em Viçosa";
      input.placeholder = "Ex.: Centro";
      input.maxLength = 80;
      input.inputMode = "text";
      input.autocomplete = "off";
      if (help) help.textContent = "Informe o bairro de Viçosa. A SANTINO confirmará a taxa e o prazo antes do pagamento; o endereço completo será solicitado no atendimento, se necessário.";
    }
    cartCepLookupSequence += 1;
    cartCepLookup = null;
    const status = globalCartRoot.querySelector("#santinoGlobalCartCepStatus");
    if (status) { status.hidden = true; status.textContent = ""; }
    const error = globalCartRoot.querySelector("#santinoGlobalCartDeliveryError");
    if (error) { error.hidden = true; error.textContent = ""; }
  }

  function formatCartCepInput() {
    const type = globalCartRoot.querySelector("#santinoGlobalCartDeliveryType");
    const input = globalCartRoot.querySelector("#santinoGlobalCartDeliveryValue");
    if (!type || !input || type.value !== "other") return;
    const digits = input.value.split("").filter(function (character) { return character >= "0" && character <= "9"; }).join("").slice(0, 8);
    input.value = digits.length > 5 ? digits.slice(0, 5) + "-" + digits.slice(5) : digits;
    cartCepLookupSequence += 1;
    cartCepLookup = null;
    const status = globalCartRoot.querySelector("#santinoGlobalCartCepStatus");
    if (status) { status.hidden = true; status.textContent = ""; }
  }

  async function lookupCartCep() {
    const type = globalCartRoot.querySelector("#santinoGlobalCartDeliveryType");
    const input = globalCartRoot.querySelector("#santinoGlobalCartDeliveryValue");
    const status = globalCartRoot.querySelector("#santinoGlobalCartCepStatus");
    if (!type || type.value !== "other" || !input || !status) return;
    const cep = input.value.replace(/\D/g, "");
    const sequence = ++cartCepLookupSequence;
    cartCepLookup = null;
    if (cep.length !== 8) { status.hidden = true; status.textContent = ""; return; }
    status.hidden = false;
    status.textContent = "Consultando o CEP…";
    try {
      const response = await fetch("https://brasilapi.com.br/api/cep/v2/" + cep, {
        headers: { Accept: "application/json" }
      });
      if (!response.ok) throw new Error("CEP não encontrado");
      const data = await response.json();
      const helpers = window.SANTINO_ORDER_HELPERS;
      const normalized = helpers && helpers.normalizeCepLookup ? helpers.normalizeCepLookup(data, cep) : null;
      if (!normalized) throw new Error("Resposta de CEP inválida");
      if (sequence !== cartCepLookupSequence || input.value.replace(/\D/g, "") !== cep || type.value !== "other") return;
      cartCepLookup = Object.assign({ cep: cep }, normalized);
      status.textContent = "Localidade identificada: " + normalized.city + " / " + normalized.state +
        (normalized.neighborhood ? " — " + normalized.neighborhood : "") +
        ". Frete e prazo ainda precisam ser cotados.";
    } catch (error) {
      if (sequence !== cartCepLookupSequence || input.value.replace(/\D/g, "") !== cep || type.value !== "other") return;
      status.textContent = "Não foi possível localizar o CEP automaticamente. O pedido ainda poderá ser enviado para conferência manual.";
    }
  }

  function fallbackCopyGlobalCartOrder(message) {
    const textarea = document.createElement("textarea");
    textarea.value = message;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try { copied = document.execCommand("copy"); } catch (error) { copied = false; }
    textarea.remove();
    if (copied) showGlobalCartToast("Pedido copiado. Você pode colá-lo em uma mensagem.");
    else showGlobalCartToast("Não foi possível copiar automaticamente. Selecione e copie o pedido manualmente.");
  }

  function copyGlobalCartOrder() {
    const items = readCartItems();
    if (!items.length) { showGlobalCartToast("Adicione ao menos um produto ao carrinho."); return; }
    const delivery = currentCartDelivery(false);
    if (delivery === false) { showGlobalCartToast("Confira o bairro ou CEP informado."); return; }
    const message = buildGlobalCartMessage(items, delivery);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(message).then(function () {
        showGlobalCartToast("Pedido copiado. Você pode colá-lo em uma mensagem.");
      }).catch(function () {
        fallbackCopyGlobalCartOrder(message);
      });
      return;
    }
    fallbackCopyGlobalCartOrder(message);
  }

  function saveGlobalCart(items) {
    try { window.localStorage.setItem("santino_nobre_cart", JSON.stringify(items)); }
    catch (error) { showGlobalCartToast("Não foi possível atualizar o carrinho neste navegador."); }
    updateCartCounters();
    window.dispatchEvent(new Event("santino:cart-updated"));
    renderGlobalCart();
  }

  function showGlobalCartToast(message) {
    let toast = document.querySelector(".santino-global-cart-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "santino-global-cart-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.setTimeout(function () { toast.classList.remove("is-visible"); }, 2200);
  }

  window.SantinoCartToast = showGlobalCartToast;

  function resolveGlobalCartImage(item) {
    const isValidImagePath = function (value) {
      return typeof value === "string" && /^(https:\/\/|\/(?!\/)|\.\.?\/|[a-z0-9_-]+\/)/i.test(value.trim());
    };
    if (isValidImagePath(item && item.image)) return item.image.trim();
    const productId = String(item && item.id || "");
    if (!productId) return "";
    const catalogImages = document.querySelectorAll("img.product-photo[data-product-id]");
    for (const image of catalogImages) {
      if (image.dataset.productId === productId) {
        const source = image.getAttribute("src") || image.currentSrc;
        if (isValidImagePath(source)) return source.trim();
      }
    }
    return "";
  }

  function renderGlobalCart() {
    if (!globalCartRoot) return;
    const items = readCartItems();
    const knownSubtotal = items.reduce(function (sum, item) {
      return sum + (typeof item.price === "number" && Number.isFinite(item.price) ? item.price * (Number(item.qty) || 0) : 0);
    }, 0);
    const pendingItems = items.filter(function (item) {
      return !(typeof item.price === "number" && Number.isFinite(item.price));
    }).reduce(function (sum, item) { return sum + (Number(item.qty) || 0); }, 0);
    const decantSubtotal = items.reduce(function (sum, item) {
      return sum + (item.category === "Decant" && typeof item.price === "number" && Number.isFinite(item.price) ? item.price * (Number(item.qty) || 0) : 0);
    }, 0);
    const discount = decantSubtotal >= 80 ? decantSubtotal * 0.10 : 0;
    const total = knownSubtotal - discount;
    const goal = globalCartRoot.querySelector("#santinoGlobalCartGoal");
    const footer = globalCartRoot.querySelector(".santino-global-cart-footer");
    footer.hidden = items.length === 0;
    goal.hidden = !items.some(function (item) { return item.category === "Decant" && typeof item.price === "number" && Number.isFinite(item.price); });
    if (!goal.hidden) {
      globalCartRoot.querySelector("#santinoGlobalCartGoalCopy").textContent = discount > 0
        ? "Desconto de 10% liberado para seus decants. Você economiza " + globalCartMoney(discount) + "."
        : "Faltam " + globalCartMoney(Math.max(0, 80 - decantSubtotal)) + " em decants para liberar 10% de desconto.";
      globalCartRoot.querySelector("#santinoGlobalCartGoalFill").style.width = Math.min(100, decantSubtotal / 80 * 100) + "%";
      globalCartRoot.querySelector("#santinoGlobalCartGoalValue").textContent = globalCartMoney(decantSubtotal);
    }
    globalCartRoot.querySelector("#santinoGlobalCartSubtotal").textContent = globalCartMoney(knownSubtotal);
    globalCartRoot.querySelector("#santinoGlobalCartDiscountRow").hidden = discount <= 0;
    globalCartRoot.querySelector("#santinoGlobalCartDiscount").textContent = "−" + globalCartMoney(discount);
    globalCartRoot.querySelector("#santinoGlobalCartTotal").textContent = globalCartMoney(total) + (pendingItems ? " + consulta" : "");
    const pending = globalCartRoot.querySelector("#santinoGlobalCartPending");
    pending.hidden = pendingItems === 0;
    pending.textContent = pendingItems ? pendingItems + " item(ns) aguardam confirmação de preço." : "";
    const demandPanel = globalCartRoot.querySelector("#santinoGlobalCartDemand");
    const demand = summarizeDecantDemand(items);
    demandPanel.hidden = demand.length === 0;
    demandPanel.innerHTML = demand.length
      ? '<strong class="santino-global-cart-demand-title">Volume solicitado por fragrância</strong><ul>' +
        demand.map(function (group) {
          return '<li><span><strong>' + globalCartEscape(group.name) + '</strong><small>' +
            globalCartEscape(group.brand) + ' · ' + group.totalMl + ' ml solicitados · ' + group.units + ' unidade(s)</small></span></li>';
        }).join("") + '</ul><p>O volume acima representa a solicitação do cliente, não estoque físico disponível. A SANTINO confirma a compra com o fornecedor antes de aceitar o prazo.</p>'
      : "";
    const list = globalCartRoot.querySelector("#santinoGlobalCartItems");
    if (!items.length) {
      list.innerHTML = '<div class="santino-global-cart-empty"><span aria-hidden="true">✦</span><strong>Seu carrinho está vazio.</strong><p>Escolha uma fragrância para começar sua compra.</p><div class="santino-global-cart-empty-actions"><a href="frascos.html">Ver frascos inteiros</a><a href="decants.html">Explorar decants</a></div></div>';
      list.appendChild(demandPanel);
      return;
    }
    list.innerHTML = items.map(function (item) {
      const key = globalCartEscape(item.key);
      const qty = Math.max(1, Number(item.qty) || 1);
      const itemPrice = typeof item.price === "number" && Number.isFinite(item.price) ? globalCartMoney(item.price * qty) : "A confirmar";
      const imageSource = resolveGlobalCartImage(item);
      const image = imageSource
        ? '<div class="santino-global-cart-image"><img src="' + globalCartEscape(imageSource) + '" alt="' + globalCartEscape(item.name || "Perfume") + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentElement.hidden=true"></div>'
        : '<div class="santino-global-cart-image santino-global-cart-image-missing" aria-hidden="true"></div>';
      return '<article class="santino-global-cart-item">' + image +
        '<div class="santino-global-cart-product"><strong>' + globalCartEscape(item.name) + '</strong>' +
        '<small>' + globalCartEscape(item.brand) + ' · ' + globalCartEscape(item.category || "Produto") + ' · ' + globalCartEscape(item.ml) + ' ml</small>' +
        '<div class="santino-global-cart-actions"><button type="button" data-global-cart-minus="' + key + '" aria-label="Diminuir quantidade">−</button><span>' + qty + '</span><button type="button" data-global-cart-plus="' + key + '" aria-label="Aumentar quantidade">＋</button><button type="button" data-global-cart-remove="' + key + '">Remover</button></div></div>' +
        '<strong class="santino-global-cart-item-price">' + itemPrice + '</strong></article>';
    }).join("");
    list.appendChild(demandPanel);
  }

  function openGlobalCart() {
    if (!globalCartRoot) return;
    renderGlobalCart();
    globalCartRoot.classList.add("is-open");
    globalCartRoot.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    const closeButton = globalCartRoot.querySelector(".santino-global-cart-close");
    if (closeButton) closeButton.focus();
  }

  function closeGlobalCart() {
    if (!globalCartRoot) return;
    globalCartRoot.classList.remove("is-open");
    globalCartRoot.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function updateGlobalCartItem(key, action) {
    const items = readCartItems();
    const item = items.find(function (entry) { return String(entry.key) === key; });
    if (!item) return;
    if (action === "remove") {
      saveGlobalCart(items.filter(function (entry) { return String(entry.key) !== key; }));
      return;
    }
    item.qty = (Number(item.qty) || 0) + (action === "plus" ? 1 : -1);
    saveGlobalCart(items.filter(function (entry) { return (Number(entry.qty) || 0) > 0; }));
  }

  function checkoutGlobalCart() {
    const items = readCartItems();
    if (!items.length) { showGlobalCartToast("Adicione ao menos um produto ao carrinho."); return; }
    const delivery = currentCartDelivery(true);
    if (!delivery || delivery === false) { showGlobalCartToast("Informe o bairro ou CEP para solicitar a cotação da entrega."); return; }
    const message = buildGlobalCartMessage(items, delivery);
    window.open("https://wa.me/5531996312579?text=" + encodeURIComponent(message), "_blank", "noopener,noreferrer");
  }

  if (globalCartRoot) {
    globalCartRoot.addEventListener("click", function (event) {
      if (event.target.closest("[data-global-cart-close]")) { closeGlobalCart(); return; }
      const minus = event.target.closest("[data-global-cart-minus]");
      const plus = event.target.closest("[data-global-cart-plus]");
      const remove = event.target.closest("[data-global-cart-remove]");
      if (minus) updateGlobalCartItem(minus.dataset.globalCartMinus, "minus");
      if (plus) updateGlobalCartItem(plus.dataset.globalCartPlus, "plus");
      if (remove) updateGlobalCartItem(remove.dataset.globalCartRemove, "remove");
    });
    globalCartRoot.querySelector("#santinoGlobalCartCheckout").addEventListener("click", checkoutGlobalCart);
    globalCartRoot.querySelector("#santinoGlobalCartCopy").addEventListener("click", copyGlobalCartOrder);
    globalCartRoot.querySelector("#santinoGlobalCartDeliveryType").addEventListener("change", updateCartDeliveryMode);
    globalCartRoot.querySelector("#santinoGlobalCartDeliveryValue").addEventListener("input", formatCartCepInput);
    globalCartRoot.querySelector("#santinoGlobalCartDeliveryValue").addEventListener("blur", lookupCartCep);
    updateCartDeliveryMode();
    document.addEventListener("click", function (event) {
      const trigger = event.target.closest("a.cart-link, button.cart-link, .cart-button, [data-santino-open-cart]");
      if (!trigger) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      openGlobalCart();
    }, true);
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && globalCartRoot.classList.contains("is-open")) closeGlobalCart();
    });
    window.addEventListener("storage", function () { updateCartCounters(); renderGlobalCart(); });
    window.addEventListener("santino:cart-updated", function () { updateCartCounters(); renderGlobalCart(); });
    renderGlobalCart();
    if (params.get("openCart") === "1") openGlobalCart();
  }

  function productImageFor(button) {
    const card = button.closest(".product, .home-product-card, .kit-card, article");
    const cardImage = card && card.querySelector(
      ".home-product-image > img:not(.home-decant-vials):not([hidden]), " +
      ".home-full-bottle-image > img:not(.home-decant-vials):not([hidden]), " +
      ".product-art img.product-photo:not([hidden]), .product-art img:not([hidden])"
    );
    if (cardImage && (cardImage.currentSrc || cardImage.src)) return cardImage.currentSrc || cardImage.src;
    const detailImage = document.querySelector("#mainImage");
    if (detailImage && (detailImage.currentSrc || detailImage.src)) return detailImage.currentSrc || detailImage.src;
    return "";
  }

  function animateProductToCart(imageUrl, clickedButton) {
    const cartTarget = document.querySelector(".cart-link, .cart-button");
    if (!cartTarget || !imageUrl) return;

    const imageElement = document.createElement("img");
    imageElement.src = imageUrl;
    imageElement.alt = "";
    imageElement.draggable = false;

    const bubble = document.createElement("span");
    bubble.className = "santino-cart-flight";
    bubble.setAttribute("aria-hidden", "true");
    bubble.appendChild(imageElement);

    const targetRect = cartTarget.getBoundingClientRect();
    const card = clickedButton && clickedButton.closest ? clickedButton.closest(".product, article") : null;
    const visual = card && card.querySelector(".product-art");
    const sourceRect = visual ? visual.getBoundingClientRect() : clickedButton?.getBoundingClientRect?.();
    const startX = sourceRect ? sourceRect.left + sourceRect.width / 2 : window.innerWidth / 2;
    const startY = sourceRect ? sourceRect.top + sourceRect.height / 2 : window.innerHeight / 2;
    const endX = targetRect.left + targetRect.width / 2;
    const endY = targetRect.top + targetRect.height / 2;
    const dx = endX - startX;
    const dy = endY - startY;

    bubble.style.left = (startX - 27) + "px";
    bubble.style.top = (startY - 27) + "px";
    document.body.appendChild(bubble);

    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const reduced = bubble.animate(
        [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.65)" }],
        { duration: 180, easing: "ease-out" }
      );
      reduced.onfinish = function () { bubble.remove(); };
      return;
    }

    const animation = bubble.animate([
      { opacity: 1, transform: "translate3d(0,0,0) scale(1)", offset: 0 },
      { opacity: 1, transform: "translate3d(" + (dx * .48) + "px," + (dy * .35 - 54) + "px,0) scale(.76)", offset: .48 },
      { opacity: .12, transform: "translate3d(" + dx + "px," + dy + "px,0) scale(.12)", offset: 1 }
    ], { duration: 720, easing: "cubic-bezier(.2,.7,.2,1)" });
    animation.onfinish = function () {
      bubble.remove();
      cartTarget.classList.remove("santino-cart-pulse");
      void cartTarget.offsetWidth;
      cartTarget.classList.add("santino-cart-pulse");
    };
  }

  /* A animação só ocorre quando o armazenamento confirma que o item entrou no carrinho. */
  document.addEventListener("click", function (event) {
    const button = event.target.closest("#addButton, [data-add], [data-add-full], .home-product-add");
    if (!button || button.disabled) return;
    const before = readCartCount();
    const imageUrl = productImageFor(button);
    if (before === null || !imageUrl) return;
    window.setTimeout(function () {
      const after = readCartCount();
      updateCartCounters();
      renderGlobalCart();
      if (after !== null && after > before) animateProductToCart(imageUrl, button);
    }, 45);
  }, true);

  document.querySelectorAll('label.quantity-label').forEach(function (label) {
    label.childNodes.forEach(function (node) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent.trim() === "Qtd.") {
        node.textContent = "Quantidade";
      }
    });
  });

  document.querySelectorAll(".toast").forEach(function (toast) {
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
  });

  /* CTA persistente: transforma a intenção de compra em atendimento imediato. */
  if (!document.querySelector("[data-santino-whatsapp]") && !/wa\.me/.test(window.location.href)) {
    const link = document.createElement("a");
    link.href = "https://wa.me/5531996312579?text=" + encodeURIComponent("Olá! Vim pelo site da SANTINO e gostaria de ajuda para escolher uma fragrância.");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.className = "santino-whatsapp-float";
    link.dataset.santinoWhatsapp = "true";
    link.setAttribute("aria-label", "Falar com a SANTINO pelo WhatsApp");
    link.innerHTML = '<span class="whatsapp-mark" aria-hidden="true"><svg viewBox="0 0 32 32" focusable="false"><path fill="currentColor" d="M16.02 3.2A12.72 12.72 0 0 0 5.1 22.43L3.4 28.7l6.42-1.68A12.72 12.72 0 1 0 16.02 3.2Zm0 23.1c-2 0-3.96-.54-5.66-1.57l-.4-.24-3.8 1 .99-3.7-.26-.42A10.36 10.36 0 1 1 16.02 26.3Zm5.69-7.76c-.31-.16-1.83-.9-2.11-1-.28-.1-.49-.16-.69.16-.2.31-.79 1-.97 1.2-.18.2-.36.23-.67.08-.31-.16-1.31-.48-2.5-1.53-.92-.82-1.54-1.83-1.72-2.14-.18-.31-.02-.48.14-.63.14-.14.31-.36.47-.54.16-.18.2-.31.31-.52.1-.2.05-.39-.03-.55-.08-.15-.69-1.67-.95-2.29-.25-.6-.5-.52-.69-.53h-.59c-.2 0-.54.08-.82.39-.28.31-1.08 1.05-1.08 2.57s1.1 2.98 1.26 3.19c.15.2 2.17 3.32 5.26 4.66.73.31 1.3.5 1.74.64.73.23 1.4.2 1.93.12.59-.09 1.83-.75 2.09-1.47.26-.72.26-1.34.18-1.47-.08-.13-.28-.2-.59-.36Z"/></svg></span><b>Fale conosco</b>';
    document.body.appendChild(link);
  }
})();


/* SANTINO — menu lateral compartilhado */
(function(){
 "use strict";
 const header=document.querySelector(".santino-site-header");
 if(!header)return;
 const openButton=header.querySelector("[data-santino-menu-open]");
 const closeIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
 const icons={
  home:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9M9 21v-7h6v7"/></svg>',
  bottle:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v4l-3 3v10a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V10l-3-3V3M8 12h8"/></svg>',
  drop:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2s7 8 7 13a7 7 0 1 1-14 0c0-5 7-13 7-13Z"/></svg>',
  gift:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="9" width="18" height="12" rx="1"/><path d="M2 6h20v3H2zM12 6v15M12 6H8a2 2 0 1 1 2-2c0 1.1 2 2 2 2Zm0 0h4a2 2 0 1 0-2-2c0 1.1-2 2-2 2Z"/></svg>',
  bag:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16l1 13H3L4 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/></svg>',
  info:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7h.01"/></svg>',
  chat:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.7 8.7 0 0 1-3.5-.7L4 20l1.3-3.3A7.2 7.2 0 0 1 4 12c0-4.4 3.6-8 8-8s8 3.1 8 7.5Z"/></svg>'
 };
 const cartCounter=header.querySelector(".santino-header-cart .cart-count");
 const menu=document.createElement("div");
 menu.className="santino-menu-layer";
 menu.id="santinoMenuLayer";
 menu.hidden=true;
 menu.setAttribute("aria-hidden","true");
 menu.innerHTML=
  '<button type="button" class="santino-menu-backdrop" data-santino-menu-close aria-label="Fechar menu"></button>'+
  '<aside class="santino-menu-panel" role="dialog" aria-modal="true" aria-labelledby="santinoMenuTitle" tabindex="-1">'+
   '<div class="santino-menu-head"><a href="index.html" class="santino-menu-brand" id="santinoMenuTitle">SANTINO<small>DECANTS &amp; FRAGRÂNCIAS</small></a><button type="button" class="santino-menu-close" data-santino-menu-close aria-label="Fechar menu">×</button></div>'+
   '<nav class="santino-menu-group" aria-label="Categorias">'+
    '<a class="santino-menu-link" href="index.html" data-menu-page="index.html">'+icons.home+'<span>Início</span></a>'+
    '<a class="santino-menu-link" href="frascos.html" data-menu-page="frascos.html">'+icons.bottle+'<span>Frascos inteiros</span></a>'+
    '<a class="santino-menu-link" href="decants.html" data-menu-page="decants.html">'+icons.drop+'<span>Decants</span></a>'+
    '<a class="santino-menu-link" href="kits.html" data-menu-page="kits.html">'+icons.gift+'<span>Kits</span></a>'+
   '</nav>'+
   '<div class="santino-menu-group">'+
    '<a class="santino-menu-link" href="#" data-santino-menu-cart>'+icons.bag+'<span>Meu carrinho</span><span class="santino-menu-count" data-menu-cart-count>0</span></a>'+
    '<a class="santino-menu-link" href="index.html#beneficios">'+icons.info+'<span>Sobre a SANTINO</span></a>'+
    '<a class="santino-menu-link" href="politicas.html">'+icons.info+'<span>Políticas e informações</span></a>'+
    '<a class="santino-menu-link" href="https://wa.me/5531996312579" target="_blank" rel="noopener noreferrer">'+icons.chat+'<span>Fale com a SANTINO</span></a>'+
   '</div>'+
   '<div class="santino-menu-footer"><strong>SANTINO</strong><span>DECANTS &amp; FRAGRÂNCIAS</span></div>'+
  '</aside>';
 document.body.appendChild(menu);
 const panel=menu.querySelector(".santino-menu-panel");
 const closeButtons=menu.querySelectorAll("[data-santino-menu-close]");
 const page=(window.location.pathname.split("/").pop()||"index.html");
 let previousFocus=null,closeTimer=0;
 menu.querySelectorAll("[data-menu-page]").forEach(function(link){
  if(link.dataset.menuPage===page||(page==="produto.html"&&((new URLSearchParams(location.search).get("id")||"").startsWith("full-")?link.dataset.menuPage==="frascos.html":link.dataset.menuPage==="decants.html"))){
   link.setAttribute("aria-current","page");
  }
 });
 function countItems(){
  try{
   const items=JSON.parse(localStorage.getItem("santino_nobre_cart")||"[]");
   return Array.isArray(items)?items.reduce((sum,item)=>sum+(Number(item&&item.qty)||0),0):0;
  }catch(e){return 0;}
 }
 function updateMenuCount(){
  const count=countItems();
  const output=menu.querySelector("[data-menu-cart-count]");
  if(output)output.textContent=String(count);
  if(cartCounter)cartCounter.textContent=String(count);
 }
 function openMenu(){
  window.clearTimeout(closeTimer);
  previousFocus=document.activeElement;
  menu.hidden=false;
  menu.setAttribute("aria-hidden","false");
  document.body.classList.add("santino-menu-open");
  if(openButton)openButton.setAttribute("aria-expanded","true");
  window.requestAnimationFrame(function(){
   menu.classList.add("is-open");
   menu.querySelector(".santino-menu-close").focus();
  });
 }
 function closeMenu(restoreFocus){
  if(menu.hidden)return;
  menu.classList.remove("is-open");
  menu.setAttribute("aria-hidden","true");
  document.body.classList.remove("santino-menu-open");
  if(openButton)openButton.setAttribute("aria-expanded","false");
  closeTimer=window.setTimeout(function(){
   menu.hidden=true;
   if(restoreFocus!==false&&previousFocus&&typeof previousFocus.focus==="function")previousFocus.focus();
  },230);
 }
 if(openButton)openButton.addEventListener("click",openMenu);
 closeButtons.forEach(function(button){button.addEventListener("click",function(){closeMenu(true);});});
 menu.querySelectorAll(".santino-menu-panel a[href]:not([data-santino-menu-cart])").forEach(function(link){
  link.addEventListener("click",function(){closeMenu(false);});
 });
 const cartAction=menu.querySelector("[data-santino-menu-cart]");
 if(cartAction)cartAction.addEventListener("click",function(event){
  event.preventDefault();
  closeMenu(false);
  window.setTimeout(function(){
   const cartLink=header.querySelector(".santino-header-cart");
   if(cartLink)cartLink.click();
  },40);
 });
 menu.addEventListener("keydown",function(event){
  if(event.key==="Escape"){event.preventDefault();closeMenu(true);return;}
  if(event.key!=="Tab")return;
  const focusable=Array.from(menu.querySelectorAll('a[href],button:not([disabled])')).filter(el=>el.offsetParent!==null);
  if(!focusable.length)return;
  const first=focusable[0],last=focusable[focusable.length-1];
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
 });
 const searchButton=header.querySelector("[data-santino-focus-search]");
 if(searchButton)searchButton.addEventListener("click",function(){
  const input=header.querySelector(".santino-header-search input");
  if(input){input.focus();input.scrollIntoView({behavior:"smooth",block:"nearest"});}
 });
 window.addEventListener("storage",updateMenuCount);
 window.addEventListener("santino:cart-updated",updateMenuCount);
 updateMenuCount();
})();

/* SANTINO — interações globais sem ocultar seções ou depender de rolagem. */
(function () {
  "use strict";
  const header = document.querySelector(".santino-site-header");
  const progress = document.createElement("div");
  const fill = document.createElement("span");
  progress.className = "santino-scroll-progress";
  progress.setAttribute("role", "progressbar");
  progress.setAttribute("aria-label", "Progresso da página");
  progress.setAttribute("aria-valuemin", "0");
  progress.setAttribute("aria-valuemax", "100");
  progress.setAttribute("aria-valuenow", "0");
  progress.appendChild(fill);
  document.body.appendChild(progress);
  let pending = false;
  function update() {
    const root = document.documentElement;
    const top = window.scrollY || root.scrollTop || 0;
    const range = Math.max(0, root.scrollHeight - window.innerHeight);
    const value = range ? Math.max(0, Math.min(100, Math.round(top / range * 100))) : 0;
    fill.style.transform = "scaleX(" + (value / 100) + ")";
    progress.setAttribute("aria-valuenow", String(value));
    if (header) header.classList.toggle("is-compact", top > 40);
    pending = false;
  }
  function schedule() {
    if (pending) return;
    pending = true;
    window.requestAnimationFrame(update);
  }
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  update();
})();


/* Anima elementos somente quando entram na tela; nunca os oculta antes disso. */
(function () {
  "use strict";
  const reducedMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion || !("IntersectionObserver" in window)) return;

  const selector = [
    "main > .hero",
    "main > .home-hero",
    "main > .section:not(.faq-section)",
    "main > .home-pathways",
    "main > .home-featured",
    "main > .home-kits",
    "main > .product-layout",
    "main > .content-section",
    ".products > .product",
    ".home-product-grid > .home-product-card",
    ".home-pathway-grid > .home-pathway",
    ".home-kit-grid > .home-kit-card",
    ".results > .result-card",
    ".kit-grid > .kit-card"
  ].join(", ");

  const targets = Array.from(new Set(document.querySelectorAll(selector)))
    .filter(function (element) {
      return !element.closest("[hidden]") && !element.hasAttribute("hidden");
    });

  if (!targets.length) return;

  const observer = new IntersectionObserver(function (entries, instance) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      const element = entry.target;
      const parent = element.parentElement;
      const siblings = parent
        ? Array.from(parent.children).filter(function (child) {
            return child.matches(selector);
          })
        : [];
      const index = Math.max(0, siblings.indexOf(element));
      element.style.setProperty(
        "--santino-motion-delay",
        String(Math.min(index, 4) * 65) + "ms"
      );
      element.classList.add("santino-motion-enter");
      instance.unobserve(element);
    });
  }, {
    root: null,
    rootMargin: "0px 0px -24px 0px",
    threshold: 0.06
  });

  targets.forEach(function (element) {
    observer.observe(element);
  });
})();
