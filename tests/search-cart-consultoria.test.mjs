import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import test from "node:test";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [helperSource, searchPage, liveSearch, sharedCart] = await Promise.all([
  readFile(path.join(ROOT, "search-assist.js"), "utf8"),
  readFile(path.join(ROOT, "buscar.html"), "utf8"),
  readFile(path.join(ROOT, "search-catalog-live.js"), "utf8"),
  readFile(path.join(ROOT, "santino-ui.js"), "utf8"),
]);

function createSearchAssist() {
  const window = {};
  vm.runInNewContext(helperSource, { window });
  return window.SANTINO_SEARCH;
}

const rows = [
  { id: "nautica-voyage", name: "Nautica Voyage", brand: "Nautica", category: "Decant", terms: "nautica voyage perfume" },
  { id: "full-nautica-voyage", name: "Nautica Voyage", brand: "Nautica", category: "Frasco inteiro", terms: "nautica voyage perfume" },
  { id: "sauvage", name: "Sauvage", brand: "Dior", category: "Decant", terms: "sauvage dior" },
];

test("search suggestions normalize accents and case but preserve existing exact and partial matches", () => {
  const assist = createSearchAssist();
  assert.equal(assist.findSuggestion(rows, "VOYAGE"), null);
  assert.equal(assist.findSuggestion(rows, "nautica voy"), null);
  assert.equal(assist.normalize("Órbita ÁRABE"), "orbita arabe");
});

test('"Voage" suggests Nautica Voyage and not a random perfume', () => {
  const assist = createSearchAssist();
  const suggestion = assist.findSuggestion(rows, "Voage");
  assert.ok(suggestion);
  assert.equal(suggestion.name, "Nautica Voyage");
  assert.equal(suggestion.brand, "Nautica");
  assert.deepEqual(Array.from(suggestion.categories).sort(), ["Decant", "Frasco inteiro"]);
});

test("unrelated or ambiguous misspellings do not return a perfume suggestion", () => {
  const assist = createSearchAssist();
  assert.equal(assist.findSuggestion(rows, "zxqplm"), null);
  assert.equal(assist.findSuggestion(rows, "diro"), null);
  assert.deepEqual(Array.from(assist.popularBrands(rows, 4)), ["Nautica"]);
});

test("search page preserves the typed text while applying an explicitly selected suggestion", () => {
  assert.match(searchPage, /id="searchSuggestion"/);
  assert.match(searchPage, /search-assist\.js/);
  assert.match(searchPage, /params\.get\("suggest"\)/);
  assert.match(searchPage, /const effectiveQuery = selectedSuggestion \|\| query/);
  assert.match(searchPage, /link\.href = "buscar\.html\?q=" \+ encodeURIComponent\(query\) \+ "&suggest="/);
  assert.match(searchPage, /showAlternatives\(products\)/);
  assert.match(liveSearch, /searchAssist\.findSuggestion\(rows, query\)/);
  assert.match(liveSearch, /showAlternatives\(rows\)/);
});

test("shared cart labels the displayed amount as products only, exposes copy, and sums requested decant volume", () => {
  assert.match(sharedCart, /Total dos produtos, sem frete/);
  assert.match(sharedCart, /Frete desconhecido não é gratuito/);
  assert.match(sharedCart, /Enviar pedido para conferência/);
  assert.match(sharedCart, /Copiar pedido/);
  assert.match(sharedCart, /function summarizeDecantDemand\(items\)/);
  assert.match(sharedCart, /group\.totalMl \+= volume \* quantity/);
  assert.match(sharedCart, /Volume alto — confirmar fornecedor e prazo/);
  assert.match(sharedCart, /O volume acima representa a solicitação do cliente, não estoque físico disponível/);
  assert.match(sharedCart, /function buildGlobalCartMessage\(items\)/);
  assert.match(sharedCart, /function copyGlobalCartOrder\(\)/);
  assert.match(sharedCart, /navigator\.clipboard\.writeText/);
  assert.match(sharedCart, /const discount = decantSubtotal >= 80 \? decantSubtotal \* 0\.10 : 0/);
  assert.match(sharedCart, /item\.category === "Decant" && typeof item\.price === "number"/);
  assert.match(sharedCart, /santinoGlobalCartCopy/);
});
