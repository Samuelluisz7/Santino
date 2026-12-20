import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import test from "node:test";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [helperSource, searchPage, liveSearch, sharedCart, orderHelperSource] = await Promise.all([
  readFile(path.join(ROOT, "search-assist.js"), "utf8"),
  readFile(path.join(ROOT, "buscar.html"), "utf8"),
  readFile(path.join(ROOT, "search-catalog-live.js"), "utf8"),
  readFile(path.join(ROOT, "santino-ui.js"), "utf8"),
  readFile(path.join(ROOT, "cart-order.js"), "utf8"),
]);

function createOrderHelpers() {
  const window = {};
  vm.runInNewContext(orderHelperSource, { window });
  return window.SANTINO_ORDER_HELPERS;
}

function createSearchAssist() {
  const window = {};
  vm.runInNewContext(helperSource, { window });
  return window.SANTINO_SEARCH;
}

const rows = [
  { id: "nautica-voyage", name: "Nautica Voyage", brand: "Nautica", category: "Decant", terms: "nautica voyage perfume" },
  { id: "full-nautica-voyage", name: "Nautica Voyage", brand: "Nautica", category: "Frasco inteiro", terms: "nautica voyage perfume" },
  { id: "sauvage", name: "Sauvage", brand: "Dior", category: "Decant", terms: "sauvage dior" },
  { id: "club-6-voyage", name: "Club 6 Voyage", brand: "Eudora", category: "Frasco inteiro", terms: "club 6 voyage eudora" },
];

test("search suggestions normalize accents and case but preserve existing exact and partial matches", () => {
  const assist = createSearchAssist();
  assert.equal(assist.findSuggestion(rows, "VOYAGE"), null);
  assert.equal(assist.findSuggestion(rows, "nautica voy"), null);
  assert.equal(assist.normalize("Órbita ÁRABE"), "orbita arabe");
});

test('"Voage" suggests the corrected word shared by multiple catalog products', () => {
  const assist = createSearchAssist();
  const suggestion = assist.findSuggestion(rows, "Voage");
  assert.ok(suggestion);
  assert.equal(suggestion.name, "Voyage");
  const correctedTokens = assist.normalize(suggestion.name).split(/\s+/);
  const matches = rows.filter(row => correctedTokens.every(token =>
    assist.normalize([row.name, row.brand, row.category, row.terms].join(" ")).includes(token)
  ));
  assert.ok(matches.some(row => row.name === "Nautica Voyage"));
  assert.ok(matches.some(row => row.name === "Club 6 Voyage"));
});

test("the actual search catalog resolves Voage without treating shared product words as ambiguous", () => {
  const match = searchPage.match(/const products = (\[[\s\S]*?\n  \]);\s*\n\s*const IMAGE_BY_PRODUCT_ID/);
  assert.ok(match, "the published search index should be extractable from buscar.html");
  const catalog = vm.runInNewContext(match[1]);
  const assist = createSearchAssist();
  const suggestion = assist.findSuggestion(catalog, "Voage");
  assert.ok(suggestion);
  assert.equal(suggestion.name, "Voyage");
  const matches = catalog.filter(product =>
    assist.normalize([product.name, product.brand, product.category, product.terms].join(" "))
      .includes(assist.normalize(suggestion.name))
  );
  assert.ok(matches.some(product => product.name === "Nautica Voyage"));
  assert.ok(matches.some(product => product.name === "Club 6 Voyage"));
});
test("the actual search catalog corrects a one-letter error in the four-letter Egeo name", () => {
  const match = searchPage.match(/const products = (\[[\s\S]*?\n  \]);\s*\n\s*const IMAGE_BY_PRODUCT_ID/);
  assert.ok(match, "the published search index should be extractable from buscar.html");
  const catalog = vm.runInNewContext(match[1]);
  const assist = createSearchAssist();
  const suggestion = assist.findSuggestion(catalog, "Egio");
  assert.ok(suggestion);
  assert.equal(suggestion.name, "Egeo");
  assert.ok(catalog.some(product =>
    assist.normalize([product.name, product.brand, product.category, product.terms].join(" "))
      .includes("egeo")
  ));
});

test("search suggestions recognize adjacent transpositions such as Voayge", () => {
  const assist = createSearchAssist();
  const suggestion = assist.findSuggestion(rows, "Voayge");
  assert.ok(suggestion);
  assert.equal(suggestion.name, "Voyage");
});

test("equally close catalog words remain ambiguous and do not produce a guess", () => {
  const assist = createSearchAssist();
  const ambiguousRows = [
    { name: "Bata", brand: "", terms: "" },
    { name: "Baca", brand: "", terms: "" }
  ];
  assert.equal(assist.findSuggestion(ambiguousRows, "Bada"), null);
});

test("unrelated misspellings are rejected while a transposed brand is corrected", () => {
  const assist = createSearchAssist();
  assert.equal(assist.findSuggestion(rows, "zxqplm"), null);
  const correctedBrand = assist.findSuggestion(rows, "diro");
  assert.ok(correctedBrand);
  assert.equal(correctedBrand.name, "Dior");
  assert.deepEqual(Array.from(assist.popularBrands(rows, 4)), ["Nautica"]);
});

test("search page preserves the typed text while applying an explicitly selected suggestion", () => {
  assert.match(searchPage, /id="searchSuggestion"/);
  assert.match(searchPage, /search-assist\.js/);
  assert.ok(searchPage.indexOf("search-assist.js") < searchPage.indexOf("const products ="));
  assert.match(searchPage, /params\.get\("suggest"\)/);
  assert.match(searchPage, /const effectiveQuery = selectedSuggestion \|\| query/);
  assert.match(searchPage, /link\.href = "buscar\.html\?q=" \+ encodeURIComponent\(query\) \+ "&suggest="/);
  assert.match(searchPage, /showAlternatives\(products\)/);
  assert.match(liveSearch, /searchAssist\.findSuggestion\(rows, query\)/);
  assert.match(liveSearch, /showAlternatives\(rows\)/);
});

test("shared cart labels the displayed amount as products only, exposes copy, and delegates order calculations", () => {
  const order = createOrderHelpers();
  assert.match(sharedCart, /Total dos produtos, sem frete/);
  assert.match(sharedCart, /O frete só entra no total depois que a taxa e o prazo forem confirmados/);
  assert.match(sharedCart, /Enviar pedido para conferência/);
  assert.match(sharedCart, /Copiar pedido/);
  assert.match(sharedCart, /function summarizeDecantDemand\(items\)/);
  assert.match(sharedCart, /SANTINO_ORDER_HELPERS/);
  assert.ok(sharedCart.includes("function buildGlobalCartMessage(items, delivery)"));
  assert.ok(sharedCart.includes("function copyGlobalCartOrder()"));
  assert.ok(sharedCart.includes("navigator.clipboard.writeText"));
  assert.ok(orderHelperSource.includes("group.totalMl += volume * quantity"));
  assert.ok(orderHelperSource.includes("const discount = decantSubtotal >= 80 ? decantSubtotal * 0.10 : 0"));
  assert.ok(orderHelperSource.includes('item && item.category === "Decant"'));
});


test("ViaCEP lookup classifies Viçosa locally and other municipalities as carrier shipping", async () => {
  const order = createOrderHelpers();
  const local = await order.lookupPostalCode("36574-130", async () => ({
    ok: true, json: async () => ({ cep: "36574-130", logradouro: "Rua Exemplo", bairro: "Centro", localidade: "Viçosa", uf: "MG" })
  }));
  assert.equal(local.postalCode, "36574-130");
  assert.equal(local.type, "local");
  assert.equal(local.city, "Viçosa");
  const external = await order.lookupPostalCode("35590-000", async () => ({
    ok: true, json: async () => ({ cep: "35590-000", logradouro: "Rua Exemplo", bairro: "Centro", localidade: "Arcos", uf: "MG" })
  }));
  assert.equal(external.type, "carrier");
  assert.equal(external.city, "Arcos");
});

test("ViaCEP lookup rejects malformed, unknown, and unavailable addresses", async () => {
  const order = createOrderHelpers();
  await assert.rejects(order.lookupPostalCode("123"), /8 números/);
  await assert.rejects(order.lookupPostalCode("12345678", async () => ({ ok: true, json: async () => ({ erro: true }) })), /CEP não encontrado/);
  await assert.rejects(order.lookupPostalCode("12345678", async () => ({ ok: false, json: async () => ({}) })), /indisponível/);
});

test("delivery validation requires a resolved CEP and street number", async () => {
  const order = createOrderHelpers();
  const address = await order.lookupPostalCode("36574130", async () => ({
    ok: true, json: async () => ({ cep: "36574-130", logradouro: "Rua Exemplo", bairro: "Centro", localidade: "Viçosa", uf: "MG" })
  }));
  assert.match(order.validateDelivery(null, "10", "").error, /Consulte/);
  assert.match(order.validateDelivery(address, "", "").error, /número/);
  assert.deepEqual(JSON.parse(JSON.stringify(order.validateDelivery(address, "10", "Casa 2"))), {
    valid: true, type: "local", label: "Entrega local", postalCode: "36574-130",
    street: "Rua Exemplo", neighborhood: "Centro", number: "10", complement: "Casa 2",
    city: "Viçosa", state: "MG"
  });
});
test("decant demand sums every presentation by fragrance without inventing a stock threshold", () => {
  const order = createOrderHelpers();
  const demand = order.summarizeDecantDemand([
    { id: "nautica", name: "Nautica Voyage", category: "Decant", ml: 5, qty: 100 },
    { id: "nautica", name: "Nautica Voyage", category: "Decant", ml: 10, qty: 23 },
    { id: "full-nautica", name: "Nautica Voyage", category: "Frasco inteiro", ml: 100, qty: 3 },
  ]);
  assert.equal(demand.length, 1);
  assert.equal(demand[0].totalMl, 730);
  assert.equal(demand[0].units, 123);
});

test("order message includes locality, requested volumes and product-only totals; discounts decants only", () => {
  const order = createOrderHelpers();
  const message = order.buildOrderMessage([
    { name: "Decant A", category: "Decant", ml: 5, qty: 18, price: 5 },
    { name: "Frasco B", category: "Frasco inteiro", ml: 100, qty: 1, price: 200 },
    { name: "Frasco C", category: "Frasco inteiro", ml: 50, qty: 1, price: null },
  ], { valid: true, type: "local", label: "Entrega local", postalCode: "36574-130", street: "Rua Exemplo", neighborhood: "Centro", number: "10", complement: "", city: "Viçosa", state: "MG" }, value => "R$ " + value.toFixed(2));
  assert.match(message, /CEP de destino: 36574-130/);
  assert.ok(message.includes("\n"), "the order message must contain real line breaks");
  assert.equal(message.includes("\\n"), false, "the order message must not contain literal backslash-n text");
  assert.match(message, /Decant A — 5 ml ×18 — R\$ 90\.00/);
  assert.match(message, /Desconto nos decants: −R\$ 9\.00/);
  assert.match(message, /Total dos produtos, sem frete: R\$ 281\.00/);
  assert.match(message, /Frasco C — 50 ml ×1 — preço a confirmar/);
  assert.match(message, /Entrega local em Viçosa: taxa e prazo aguardam configuração/);
  assert.match(message, /Origem de envio cadastrada: 36574-130/);
  const noLocality = order.buildOrderMessage([], null, value => "R$ " + value.toFixed(2));
  assert.match(noLocality, /Destino: não informado/);
});

test("cart requires a neighborhood or CEP before sending and keeps copy available", () => {
  assert.match(sharedCart, /id="santinoGlobalCartPostalCode"/);
  assert.match(sharedCart, /id="santinoGlobalCartLookupCep"/);
  assert.match(sharedCart, /id="santinoGlobalCartAddressNumber"/);
  assert.match(sharedCart, /lookupCartPostalCode/);
  assert.match(sharedCart, /currentCartDelivery\(true\)/);
  assert.match(sharedCart, /currentCartDelivery\(false\)/);
  assert.match(sharedCart, /window\.SANTINO_ORDER_HELPERS/);
  assert.doesNotMatch(sharedCart, /GLOBAL_CART_HIGH_VOLUME_ML/);
  assert.doesNotMatch(sharedCart, /group\.totalMl > 100/);
  assert.match(orderHelperSource, /peso e dimensões reais dos produtos embalados/);
});
