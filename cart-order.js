(function (root) {
  "use strict";

  function summarizeDecantDemand(items) {
    const grouped = new Map();
    (Array.isArray(items) ? items : []).forEach(function (item) {
      if (!item || item.category !== "Decant") return;
      const key = String(item.id || item.name || "").trim().toLocaleLowerCase("pt-BR");
      const quantity = Number(item.qty);
      const volume = Number(item.ml);
      if (!key || !Number.isFinite(quantity) || quantity <= 0 ||
          !Number.isFinite(volume) || volume <= 0) return;
      if (!grouped.has(key)) {
        grouped.set(key, {
          id: String(item.id || ""),
          name: String(item.name || "Fragrância"),
          brand: String(item.brand || ""),
          totalMl: 0,
          units: 0
        });
      }
      const group = grouped.get(key);
      group.totalMl += volume * quantity;
      group.units += quantity;
    });
    return Array.from(grouped.values()).sort(function (a, b) {
      return a.name.localeCompare(b.name, "pt-BR");
    });
  }

  function validateDelivery(type, rawValue) {
    const value = String(rawValue == null ? "" : rawValue).trim();
    if (type === "vicosa") {
      if (!value) {
        return { valid: false, error: "Informe o bairro para entrega em Viçosa." };
      }
      if (value.length > 80 || value.includes(String.fromCharCode(10)) || value.includes(String.fromCharCode(13))) {
        return { valid: false, error: "Informe um bairro válido, com até 80 caracteres." };
      }
      return { valid: true, type: "vicosa", label: "Bairro (Viçosa)", value: value };
    }
    if (type === "other") {
      const digits = value.split("").filter(function (character) { return character >= "0" && character <= "9"; }).join("");
      if (digits.length !== 8) {
        return { valid: false, error: "Informe um CEP com 8 números para solicitar a cotação do envio." };
      }
      return {
        valid: true,
        type: "other",
        label: "CEP",
        value: digits.slice(0, 5) + "-" + digits.slice(5)
      };
    }
    return { valid: false, error: "Selecione se a entrega será em Viçosa ou em outra cidade." };
  }

  function normalizeCepLookup(data, expectedCep) {
    if (!data || typeof data !== "object") return null;
    const cep = String(data.cep || "").replace(/\\D/g, "");
    const city = String(data.city || "").trim();
    const state = String(data.state || "").trim().toUpperCase();
    if (cep !== String(expectedCep || "").replace(/\\D/g, "") ||
        !/^\\d{8}$/.test(cep) || !city || !/^[A-Z]{2}$/.test(state)) return null;
    return {
      city: city.slice(0, 100),
      state: state,
      neighborhood: String(data.neighborhood || "").trim().slice(0, 100),
      street: String(data.street || "").trim().slice(0, 140)
    };
  }

  function buildOrderMessage(items, delivery, formatMoney) {
    const rows = Array.isArray(items) ? items : [];
    const money = typeof formatMoney === "function"
      ? formatMoney
      : function (value) {
          return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
        };
    const decantSubtotal = rows.reduce(function (sum, item) {
      const quantity = Number(item && item.qty) || 0;
      return sum + (item && item.category === "Decant" &&
        typeof item.price === "number" && Number.isFinite(item.price)
        ? item.price * quantity : 0);
    }, 0);
    const knownSubtotal = rows.reduce(function (sum, item) {
      const quantity = Number(item && item.qty) || 0;
      return sum + (item && typeof item.price === "number" && Number.isFinite(item.price)
        ? item.price * quantity : 0);
    }, 0);
    const discount = decantSubtotal >= 80 ? decantSubtotal * 0.10 : 0;
    const lines = rows.map(function (item) {
      const quantity = Number(item && item.qty) || 0;
      const price = item && typeof item.price === "number" && Number.isFinite(item.price)
        ? money(item.price * quantity)
        : "preço a confirmar";
      return "• " + String(item && item.name || "Produto") +
        " — " + String(item && item.ml || "—") + " ml ×" + quantity + " — " + price;
    });
    const demandLines = summarizeDecantDemand(rows).map(function (group) {
      return "• " + group.name + ": " + group.totalMl +
        " ml solicitados em " + group.units + " unidade(s)";
    });
    const locality = delivery && delivery.valid
      ? delivery.label + ": " + delivery.value
      : "Localidade: não informada; completar para cotação do frete";
    const destination = delivery && delivery.city && delivery.state
      ? "Destino identificado pelo CEP: " + delivery.city + " / " + delivery.state +
        (delivery.neighborhood ? " — " + delivery.neighborhood : "") +
        (delivery.street ? " — " + delivery.street : "")
      : null;
    return [
      "Gostaria de enviar este pedido para conferência:",
      "",
      lines.join("\n"),
      demandLines.length ? "" : null,
      demandLines.length ? "Volume solicitado por fragrância:" : null,
      demandLines.length ? demandLines.join("\n") : null,
      "",
      locality,
      destination,
      "Subtotal dos produtos com preço conhecido: " + money(knownSubtotal),
      "Desconto nos decants: " + (discount > 0 ? "−" + money(discount) : "não aplicado"),
      "Total conhecido dos produtos, sem frete: " + money(knownSubtotal - discount),
      "Frete e prazo: não cotados; não incluídos no total",
      "",
      "Por favor, confirme disponibilidade com o fornecedor, valor final, custo e prazo da entrega antes do pagamento."
    ].filter(function (line) { return line !== null; }).join("\n");
  }

  root.SANTINO_ORDER_HELPERS = Object.freeze({
    summarizeDecantDemand: summarizeDecantDemand,
    validateDelivery: validateDelivery,
    normalizeCepLookup: normalizeCepLookup,
    buildOrderMessage: buildOrderMessage
  });
})(window);
