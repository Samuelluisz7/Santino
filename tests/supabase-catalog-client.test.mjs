import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import test from "node:test";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const adapterSource = await readFile(path.join(ROOT, "catalog-data.js"), "utf8");
const decantsPageSource = await readFile(path.join(ROOT, "decants.html"), "utf8");
const bottlesPageSource = await readFile(path.join(ROOT, "frascos.html"), "utf8");
const productPageSource = await readFile(path.join(ROOT, "produto.html"), "utf8");

function createCatalog(fetchImpl) {
  const window = { fetch: fetchImpl };
  vm.runInNewContext(adapterSource, { window, console });
  return window.SANTINO_CATALOG;
}

function response(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return data;
    },
  };
}

test("keeps the existing static catalog as the default and makes no network request", async () => {
  let calls = 0;
  const catalog = createCatalog(async () => {
    calls += 1;
    throw new Error("unexpected network request");
  });
  const decants = [{ id: "local-decant" }];
  const fullSize = [{ id: "full-local" }];

  const result = await catalog.load({ decants, fullSize });

  assert.equal(result.source, "static");
  assert.equal(result.decants, decants);
  assert.equal(result.fullSize, fullSize);
  assert.equal(result.error, null);
  assert.equal(calls, 0);
});

test("loads only active Supabase products and maps price cents to the existing storefront shape", async () => {
  const calls = [];
  const products = [
    {
      id: 52,
      slug: "le-male",
      name: "Le Male Le Parfum",
      brand: "Jean Paul Gaultier",
      badge: null,
      description: "Cardamomo, lavanda e baunilha.",
      image_url: "https://images.example/le-male.webp",
      is_active: true,
      sort_order: 2,
    },
    {
      id: 99,
      slug: "hidden-product",
      name: "Produto inativo",
      brand: "Marca",
      is_active: false,
      sort_order: 0,
    },
  ];
  const variants = [
    {
      id: 1, product_id: 52, presentation_type: "decant", display_label: "2 ml",
      volume_ml: 2, price_cents: 1590, price_on_request: false, is_active: true, sort_order: 0,
      image_url: "https://images.example/le-male-decant.webp",
    },
    {
      id: 2, product_id: 52, presentation_type: "decant", display_label: "5 ml",
      volume_ml: 5, price_cents: 2990, price_on_request: false, is_active: true, sort_order: 1,
    },
    {
      id: 3, product_id: 52, presentation_type: "decant", volume_ml: 10,
      price_cents: 5490, price_on_request: false, is_active: false, sort_order: 2,
    },
    {
      id: 4, product_id: 99, presentation_type: "decant", volume_ml: 5,
      price_cents: 1000, price_on_request: false, is_active: true, sort_order: 0,
    },
  ];
  const catalog = createCatalog(async (url, options) => {
    calls.push({ url, options });
    return calls.length === 1 ? response(products) : response(variants);
  });
  const result = await catalog.load({
    source: "supabase",
    decants: [{
      id: "le-male",
      concentration: "Eau de Parfum Intense",
      tag: "Importado",
      image: "legacy-image.webp",
      prices: { 2: 10, 5: 20 },
      volumes: [{ ml: 2, price: 10, referencePrice: 20 }],
    }],
    fullSize: [],
  });

  assert.equal(result.error, null);
  assert.equal(result.source, "supabase");
  assert.equal(result.decants.length, 1);
  assert.equal(result.decants[0].id, "le-male");
  assert.equal(result.decants[0].name, "Le Male Le Parfum");
  assert.equal(result.decants[0].brand, "Jean Paul Gaultier");
  assert.equal(result.decants[0].image, "https://images.example/le-male-decant.webp");
  assert.equal(Object.hasOwn(result.decants[0], "prices"), false);
  assert.equal(result.decants[0].concentration, "Eau de Parfum Intense");
  assert.equal(result.decants[0].tag, "Importado");
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.decants[0].volumes)),
    [
      { ml: 2, label: "2 ml", price: 15.9, referencePrice: 20 },
      { ml: 5, label: "5 ml", price: 29.9 },
    ],
  );
  assert.ok(calls.every((call) => call.options.headers.apikey.startsWith("sb_publishable_")));
  assert.ok(calls.every((call) => call.url.includes("is_active=eq.true")));
  assert.ok(calls.every((call) => call.options.headers.Authorization.startsWith("Bearer sb_publishable_")));
});

test("maps bottle variants to the full-size ID and preserves consultation-only prices", async () => {
  const catalog = createCatalog(async (url) => url.includes("/products?")
    ? response([{
      id: 1, slug: "full-malbec-black", name: "Malbec Black",
      brand: "O Boticário", image_url: "https://images.example/malbec.webp",
      is_active: true, sort_order: 0,
    }])
    : response([
      {
        id: 10, product_id: 1, presentation_type: "bottle", volume_ml: 100,
        display_label: "100 ml", price_cents: 20690, price_on_request: false,
        is_active: true, sort_order: 0,
      },
      {
        id: 11, product_id: 1, presentation_type: "bottle", volume_ml: 200,
        display_label: "200 ml", price_cents: null, price_on_request: true,
        is_active: true, sort_order: 1,
      },
    ]));
  const result = await catalog.load({
    source: "supabase",
    decants: [],
    fullSize: [],
  });

  assert.equal(result.error, null);
  assert.equal(result.fullSize.length, 1);
  assert.equal(result.fullSize[0].id, "full-malbec-black");
  assert.equal(result.fullSize[0].ml, 100);
  assert.equal(result.fullSize[0].price, 206.9);
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.fullSize[0].volumes)),
    [
      { ml: 100, label: "100 ml", price: 206.9 },
      { ml: 200, label: "200 ml", price: null },
    ],
  );
});

test("fails closed when either catalog query fails instead of exposing static inactive products", async () => {
  let calls = 0;
  const catalog = createCatalog(async () => {
    calls += 1;
    return calls === 1 ? response([], 200) : response({ message: "denied" }, 403);
  });
  const result = await catalog.load({
    source: "supabase",
    decants: [{ id: "must-not-fallback" }],
    fullSize: [{ id: "must-not-fallback-full" }],
  });

  assert.equal(result.source, "supabase");
  assert.ok(result.error);
  assert.match(result.error.message, /HTTP 403/);
  assert.deepEqual(JSON.parse(JSON.stringify(result.decants)), []);
  assert.deepEqual(JSON.parse(JSON.stringify(result.fullSize)), []);
});


test("prefers the presentation-specific variant image over the product fallback image", () => {
  const catalog = createCatalog(async () => response([]));
  const mapped = catalog.mapProducts(
    [{
      id: 1, slug: "image-priority", name: "Image Priority", image_url: "product.webp",
      is_active: true,
    }],
    [{
      id: 10, product_id: 1, presentation_type: "decant", volume_ml: 5,
      price_cents: 1500, price_on_request: false, is_active: true,
      image_url: "decant.webp",
    }],
    [],
    [],
  );
  assert.equal(mapped.decants[0].image, "decant.webp");
});

test("catalog pages preserve static data if the adapter script did not load", () => {
  for (const [name, source] of [
    ["decants.html", decantsPageSource],
    ["frascos.html", bottlesPageSource],
    ["produto.html", productPageSource],
  ]) {
    assert.match(source, /const catalogAdapter = window\.SANTINO_CATALOG;/, name);
    assert.match(source, /requested(?:Catalog)?Source\s*===\s*"supabase"/, name);
    assert.match(source, /source:\s*"static",\s*decants:\s*PRODUCTS,\s*fullSize:\s*FULL_SIZE_PRODUCTS/, name);
  }
});

test("product detail displays a consultation state instead of formatting a null price as zero", () => {
  const updatePriceSource = productPageSource.match(/function updatePrice\(\)\s*\{[\s\S]*?\n\}/);
  assert.ok(updatePriceSource, "updatePrice() must be present");
  assert.match(productPageSource, /fullVolumes\[0\]\.price\)\?money\(fullVolumes\[0\]\.price\):"Sob consulta"/);
  const elements = {
    productPrice: {
      textContent: "",
      pending: false,
      classList: {
        toggle(name, enabled) { if (name === "pending") elements.productPrice.pending = enabled; },
      },
    },
    addButton: { textContent: "" },
    productReferencePrice: { hidden: false, innerHTML: "" },
  };
  const context = {
    currentVolume: { ml: 200, price: null },
    isFull: true,
    product: {},
    money: (value) => "R$ " + Number(value).toFixed(2),
    $: (id) => elements[id],
  };
  vm.runInNewContext(updatePriceSource[0], context);
  vm.runInNewContext("updatePrice()", context);
  assert.equal(elements.productPrice.textContent, "Sob consulta");
  assert.equal(elements.productPrice.pending, true);
  assert.equal(elements.addButton.textContent, "Consultar pelo WhatsApp");

  context.currentVolume = { ml: 100, price: 206.9 };
  vm.runInNewContext("updatePrice()", context);
  assert.equal(elements.productPrice.textContent, "R$ 206.90");
  assert.equal(elements.productPrice.pending, false);
  assert.equal(elements.addButton.textContent, "Adicionar 100 ml — R$ 206.90");
});
