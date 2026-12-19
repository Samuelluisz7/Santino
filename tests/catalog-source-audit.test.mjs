import assert from "node:assert/strict";
import test from "node:test";
import { auditCatalogSources } from "../scripts/audit-catalog-sources.mjs";

const report = await auditCatalogSources();

test("every catalog product has one matching shared detail record", () => {
  assert.deepEqual(report.entries, {
    decants: 33,
    fullBottles: 53,
    sharedIds: 27,
    uniqueProducts: 59,
    productDetails: 59,
  });
  assert.deepEqual(report.duplicates, {
    decants: 0,
    fullBottles: 0,
    productDetails: 0,
  });
  assert.deepEqual(report.detailCoverage, { missing: [], orphan: [] });
});

test("cross-catalog differences are explicit and cannot silently drift", () => {
  assert.deepEqual(report.differences, {
    image: [
      "asad-bourbon",
      "clash",
      "essencial-sentir",
      "eudora-h-acqua",
      "fakhar-black",
      "full-afnan-9pm",
      "full-asad",
      "full-asad-bourbon",
      "full-cebolinha",
      "full-clash",
      "full-eros",
      "full-eudora-h-acqua",
      "full-invictus",
      "full-le-male",
      "full-myslf",
      "full-nautica-voyage",
      "full-quasar-ice",
      "full-sauvage",
      "homem-dom",
      "homem-essence",
      "homem-sagaz",
      "k-max",
      "kingdom",
      "nautica-voyage",
      "quasar-ice",
      "the-blend-bourbon",
    ],
    identity: ["k-max"],
    description: ["full-cebolinha", "full-nautica-voyage"],
  });
});
