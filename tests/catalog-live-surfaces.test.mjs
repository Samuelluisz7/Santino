import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import test from "node:test";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (name) => readFile(path.join(ROOT, name), "utf8");
const adapterSource = await read("catalog-data.js");
const homepage = await read("index.html");
const searchPage = await read("buscar.html");
const kitsPage = await read("kits.html");
const homeLive = await read("home-catalog-live.js");
const searchLive = await read("search-catalog-live.js");
const kitsLive = await read("kits-catalog-live.js");

function loadAdapter(fetchImpl, config) {
  const window = { fetch: fetchImpl, SANTINO_CATALOG_CONFIG: config || undefined };
  vm.runInNewContext(adapterSource, { window, console });
  return window.SANTINO_CATALOG;
}
function response(data, status = 200) {
  return { ok: status >= 200 && status < 300, status, async json() { return data; } };
}

test("keeps Supabase disabled by default and exposes an explicit source selector", async () => {
  let calls = 0;
  const adapter = loadAdapter(async () => { calls += 1; throw new Error("unexpected"); });
  assert.equal(adapter.getSource(), "static");
  const enabledAdapter = loadAdapter(async () => response([]), { source: "supabase" });
  assert.equal(enabledAdapter.getSource(), "supabase");
  const result = await adapter.load({ decants: [{ id: "static" }], fullSize: [] });
  assert.equal(result.source, "static");
  assert.equal(result.decants[0].id, "static");
  const kits = await adapter.loadKits();
  assert.equal(kits.source, "static");
  assert.deepEqual(JSON.parse(JSON.stringify(kits.kits)), []);
  assert.equal(calls, 0);
});

test("maps only active kits with complete components and explicitly linked, active, priceable decant variants", () => {
  const adapter = loadAdapter(async () => response([]));
  const catalog = {
    products: [
      { id: 1, slug: "fresh", name: "Fresh", brand: "Brand", is_active: true, image_url: "fresh.webp" },
      { id: 2, slug: "hidden", name: "Hidden", brand: "Brand", is_active: false },
    ],
    variants: [
      { id: 11, product_id: 1, presentation_type: "decant", display_label: "5 ml", volume_ml: 5, price_cents: 1290, price_on_request: false, is_active: true },
      { id: 12, product_id: 1, presentation_type: "bottle", display_label: "100 ml", volume_ml: 100, price_cents: 10000, price_on_request: false, is_active: true },
      { id: 13, product_id: 1, presentation_type: "decant", display_label: "10 ml", volume_ml: 10, price_cents: 2490, price_on_request: false, is_active: false },
    ],
  };
  const kits = [
    { id: 100, slug: "kit-ready", name: "Kit pronto", is_active: true, sort_order: 1 },
    { id: 101, slug: "kit-hidden", name: "Kit oculto", is_active: false, sort_order: 0 },
  ];
  const components = [
    { id: 200, kit_id: 100, product_id: 1, min_quantity: 1, max_quantity: 3, sort_order: 0 },
    { id: 201, kit_id: 101, product_id: 1, min_quantity: 1, max_quantity: 3, sort_order: 0 },
  ];
  const links = [
    { kit_component_id: 200, product_id: 1, product_variant_id: 11 },
    { kit_component_id: 200, product_id: 1, product_variant_id: 12 },
    { kit_component_id: 200, product_id: 1, product_variant_id: 13 },
  ];
  const mapped = adapter.mapKits(kits, components, links, catalog);
  assert.equal(mapped.length, 1);
  assert.equal(mapped[0].id, "kit-ready");
  assert.equal(mapped[0].components.length, 1);
  assert.equal(mapped[0].components[0].product.id, "fresh");
  assert.deepEqual(
    JSON.parse(JSON.stringify(mapped[0].components[0].variants)),
    [{ id: 11, ml: 5, label: "5 ml", price: 12.9, image: "fresh.webp", sort_order: 0 }],
  );
});

test("loads products, variants, kits and component links with read-only GET requests", async () => {
  const calls = [];
  const data = {
    products: [{ id: 1, slug: "fresh", name: "Fresh", brand: "Brand", is_active: true }],
    product_variants: [{ id: 11, product_id: 1, presentation_type: "decant", display_label: "5 ml", volume_ml: 5, price_cents: 1290, price_on_request: false, is_active: true }],
    kits: [{ id: 100, slug: "starter", name: "Starter", is_active: true }],
    kit_components: [{ id: 200, kit_id: 100, product_id: 1, min_quantity: 1, max_quantity: 2 }],
    kit_component_variants: [{ kit_component_id: 200, product_id: 1, product_variant_id: 11 }],
  };
  const adapter = loadAdapter(async (url, options) => {
    calls.push({ url, options });
    const key = Object.keys(data).find((name) => url.includes("/" + name + "?"));
    return response(data[key]);
  });
  const result = await adapter.loadKits({ source: "supabase" });
  assert.equal(result.error, null);
  assert.equal(result.kits.length, 1);
  assert.equal(result.kits[0].components[0].variants[0].price, 12.9);
  assert.equal(calls.length, 5);
  assert.ok(calls.every((call) => call.options.method === "GET"));
  assert.ok(calls.every((call) => call.options.headers.apikey.startsWith("sb_publishable_")));
  assert.ok(calls.every((call) => call.options.headers.Authorization.startsWith("Bearer sb_publishable_")));
});

test("fails closed when one of the kit data requests fails", async () => {
  let calls = 0;
  const adapter = loadAdapter(async () => {
    calls += 1;
    return calls === 1 ? response([], 200) : response({ message: "denied" }, 403);
  });
  const result = await adapter.loadKits({ source: "supabase" });
  assert.equal(result.source, "supabase");
  assert.ok(result.error);
  assert.deepEqual(JSON.parse(JSON.stringify(result.kits)), []);
});

test("homepage, search and kits only invoke their live adapters when Supabase is explicitly selected", () => {
  assert.match(homepage, /catalog-data\.js[\s\S]*home-featured\.js[\s\S]*home-catalog-live\.js/);
  assert.match(searchPage, /catalog-data\.js[\s\S]*SANTINO_STATIC_SEARCH_INDEX[\s\S]*search-catalog-live\.js/);
  assert.match(kitsPage, /catalog-data\.js[\s\S]*kits-catalog-live\.js[\s\S]*catalogSource === "supabase"/);
  assert.match(homeLive, /source !== "supabase"/);
  assert.match(searchLive, /source !== "supabase"/);
  assert.match(kitsPage, /catalogSource === "supabase"/);
  assert.match(kitsPage, /typeof window\.SANTINO_KITS_CATALOG\.initialize === "function"/);
  assert.match(adapterSource, /const DEFAULT_SOURCE = "static"/);
  assert.match(homeLive, /recommendedCardNodes = Array\.from\(document\.querySelectorAll\("\.recommended-card"\)\)/);
  assert.ok(homeLive.indexOf("recommendedCardNodes") < homeLive.indexOf("recommendedGrid.replaceChildren"));
  assert.match(homeLive, /className = metadata\.className \|\| "recommended-card"/);
});

test("live kit and search interfaces use database values rather than static price maps", () => {
  assert.match(adapterSource, /kit_component_variants\?select=kit_component_id,product_id,product_variant_id/);
  assert.match(adapterSource, /variant\.presentation_type === "decant"/);
  assert.match(adapterSource, /priceFromCents\(variant\.price_cents, variant\.price_on_request\)/);
  assert.match(kitsLive, /variant\.price/);
  assert.match(homeLive, /existing\.price = amount/);
  assert.match(kitsLive, /existing\.price = Number\(variant\.price\)/);
  assert.match(searchLive, /catalog\.decants/);
  assert.match(searchLive, /catalog\.fullSize/);
  assert.doesNotMatch(kitsLive, /prices:\s*\{/);
});
