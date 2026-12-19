import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [homeStyles, product] = await Promise.all([
  readFile(path.join(ROOT, "home-refresh.css"), "utf8"),
  readFile(path.join(ROOT, "produto.html"), "utf8"),
]);

test("vitrine desktop usa duas colunas e preserva a proporção da fotografia", () => {
  assert.match(homeStyles, /width:min\(1120px,calc\(100% - 48px\)\)/);
  assert.match(homeStyles, /@media \(min-width: 901px\)/);
  assert.match(homeStyles, /\.home-explore\s*\{[^}]*display:\s*grid/s);
  assert.match(homeStyles, /grid-template-columns:\s*minmax\(0, \.9fr\) minmax\(0, 1\.1fr\)/);
  assert.match(homeStyles, /\.home-explore \.home-full-bottle-hero\s*\{[^}]*grid-column:\s*2/s);
  assert.match(homeStyles, /object-fit:\s*contain/);
  assert.match(homeStyles, /@media \(max-width: 900px\)/);
  assert.match(homeStyles, /\.home-explore \.home-full-bottle-actions\s*\{[^}]*grid-row:\s*4/s);
  assert.match(homeStyles, /\.home-explore \.home-full-bottle-hero\s*\{[^}]*grid-row:\s*5/s);
});

test("galeria oferece setas acessíveis, contador, teclado e gesto horizontal", () => {
  assert.match(product, /id="galleryMain" tabindex="0" role="region" aria-label="Galeria de fotos do perfume"/);
  assert.match(product, /id="mainImage" alt="" tabindex="0" role="button" aria-haspopup="dialog"/);
  assert.match(product, /event.key==="Enter"\|\|event.key===" "/);
  assert.match(product, /\$\("mainImage"\)\.focus\?\.\(\)/);
  assert.match(product, /clip-path:inset\(4px\)/);
  assert.match(product, /id="galleryPrevious" type="button" aria-label="Foto anterior"/);
  assert.match(product, /id="galleryNext" type="button" aria-label="Próxima foto"/);
  assert.match(product, /id="galleryCounter" aria-live="polite"/);
  assert.match(product, /function availableGalleryThumbs\(\)/);
  assert.match(product, /const hasMultiple=buttons\.length>1/);
  assert.match(product, /previous\.disabled=position===0/);
  assert.match(product, /next\.disabled=position===buttons\.length-1/);
  assert.match(product, /event\.key==="ArrowLeft"\|\|event\.key==="ArrowRight"/);
  assert.match(product, /addEventListener\("touchstart"/);
  assert.match(product, /addEventListener\("touchend"/);
  assert.match(product, /Math\.abs\(delta\)<45/);
});

test("prévia dá espaço integral à ocasião e empilha grupos de notas em telas estreitas", () => {
  assert.match(product, /\.detail-highlights\{grid-template-columns:minmax\(0,1fr\)!important\}/);
  assert.match(product, /\.detail-occasion,\.detail-note-preview\{grid-column:1\/-1/);
  assert.match(product, /\.detail-note-preview-stages\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(product, /overflow-wrap:anywhere/);
});

test("acordes são apresentados como etiquetas, sem sugerir escala de intensidade", () => {
  assert.match(product, /sem escala numérica de intensidade/);
  assert.doesNotMatch(product, /As barras coloridas destacam os acordes/);
  assert.match(product, /class="accord-tag"/);
  assert.match(product, /class="note-swatch"/);
  assert.doesNotMatch(product, /accordBars\)\.innerHTML=accords\.slice\(0,10\)\.map\(\(label,index\)/);
});
