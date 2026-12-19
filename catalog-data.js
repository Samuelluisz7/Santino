(function (root) {
  "use strict";

  // Troque para "supabase" somente depois de aprovar os produtos que devem ficar ativos.
  // O padrão "static" mantém o catálogo público atual durante a migração gradual.
  const DEFAULT_SOURCE = "static";
  const SUPABASE_URL = "https://optloyhbkkrptuwsizrc.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_pht-hePlTrWZlBr8gsZGYA__c56gemG";

  function isFinitePrice(value) {
    return value !== null && value !== undefined && Number.isFinite(Number(value));
  }

  function priceFromCents(value, priceOnRequest) {
    if (priceOnRequest || !isFinitePrice(value)) return null;
    return Number(value) / 100;
  }

  function getStaticRecord(records, slug) {
    return records.find((record) => record.id === slug) || null;
  }

  function sortRows(rows, staticRecords) {
    const originalOrder = new Map(staticRecords.map((record, index) => [record.id, index]));
    return rows.slice().sort((a, b) => {
      const orderDifference = Number(a.sort_order || 0) - Number(b.sort_order || 0);
      if (orderDifference) return orderDifference;
      const aId = String(a.slug || "");
      const bId = String(b.slug || "");
      const aOrder = originalOrder.has(aId) ? originalOrder.get(aId) : Number.MAX_SAFE_INTEGER;
      const bOrder = originalOrder.has(bId) ? originalOrder.get(bId) : Number.MAX_SAFE_INTEGER;
      return aOrder - bOrder || aId.localeCompare(bId, "pt-BR");
    });
  }

  function mapProducts(products, variants, staticDecants, staticFullSize) {
    const activeProducts = products.filter((product) => product && product.is_active === true);
    const activeProductIds = new Set(activeProducts.map((product) => Number(product.id)));
    const activeVariants = variants.filter((variant) =>
      variant &&
      variant.is_active === true &&
      activeProductIds.has(Number(variant.product_id))
    );

    function buildRecords(presentationType, staticRecords, includeOnRequest) {
      return sortRows(activeProducts, staticRecords).flatMap((product) => {
        const productVariants = activeVariants
          .filter((variant) => Number(variant.product_id) === Number(product.id) && variant.presentation_type === presentationType)
          .slice()
          .sort((a, b) =>
            Number(a.sort_order || 0) - Number(b.sort_order || 0) ||
            Number(a.volume_ml || 0) - Number(b.volume_ml || 0)
          );

        const usableVariants = productVariants.filter((variant) =>
          Number.isInteger(Number(variant.volume_ml)) &&
          Number(variant.volume_ml) > 0 &&
          (includeOnRequest || priceFromCents(variant.price_cents, variant.price_on_request) !== null)
        );
        if (!usableVariants.length) return [];

        const existing = getStaticRecord(staticRecords, product.slug) || {};
        const volumes = usableVariants.map((variant) => {
          const ml = Number(variant.volume_ml);
          const referenceVolume = Array.isArray(existing.volumes)
            ? existing.volumes.find((item) => Number(item.ml) === ml)
            : null;
          return {
            ml,
            label: variant.display_label || String(ml) + " ml",
            price: priceFromCents(variant.price_cents, variant.price_on_request),
            ...(isFinitePrice(referenceVolume && referenceVolume.referencePrice)
              ? { referencePrice: Number(referenceVolume.referencePrice) }
              : {}),
          };
        });

        const firstVariant = usableVariants[0];
        const firstVolume = volumes[0];
        const record = {
          ...existing,
          id: product.slug,
          name: product.name,
          brand: product.brand || existing.brand || "",
          concentration: existing.concentration || "Não informada",
          image: firstVariant.image_url || product.image_url || existing.image || "",
          description: product.description || existing.description || "",
          tag: product.badge || existing.tag || "",
          volumes,
          ml: firstVolume.ml,
          price: firstVolume.price,
          priceOnRequest: firstVolume.price === null,
        };

        if (isFinitePrice(existing.referencePrice)) {
          record.referencePrice = Number(existing.referencePrice);
        } else {
          delete record.referencePrice;
        }
        return [record];
      });
    }

    return {
      decants: buildRecords("decant", staticDecants, false),
      fullSize: buildRecords("bottle", staticFullSize, true),
    };
  }

  async function fetchActiveCatalog(fetchImpl) {
    const request = typeof fetchImpl === "function" ? fetchImpl : root.fetch;
    if (typeof request !== "function") throw new Error("A API de rede não está disponível.");

    const headers = {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: "Bearer " + SUPABASE_PUBLISHABLE_KEY,
      Accept: "application/json",
    };
    const base = SUPABASE_URL + "/rest/v1/";
    const urls = [
      base + "products?select=id,slug,name,brand,badge,description,image_url,is_active,sort_order&is_active=eq.true&order=sort_order.asc,slug.asc",
      base + "product_variants?select=id,product_id,presentation_type,display_label,volume_ml,price_cents,price_on_request,is_active,sort_order,image_url&is_active=eq.true&order=sort_order.asc,volume_ml.asc",
    ];

    const responses = await Promise.all(urls.map((url) => request(url, { method: "GET", headers })));
    for (const response of responses) {
      if (!response || !response.ok) {
        const status = response && Number.isFinite(response.status) ? response.status : "desconhecido";
        throw new Error("A consulta do catálogo falhou (HTTP " + status + ").");
      }
    }

    const [products, variants] = await Promise.all(responses.map((response) => response.json()));
    if (!Array.isArray(products) || !Array.isArray(variants)) {
      throw new Error("A API do catálogo retornou um formato inválido.");
    }
    return { products, variants };
  }

  async function load(options) {
    const settings = options || {};
    const decants = Array.isArray(settings.decants) ? settings.decants : [];
    const fullSize = Array.isArray(settings.fullSize) ? settings.fullSize : [];
    const source = settings.source || (root.SANTINO_CATALOG_CONFIG && root.SANTINO_CATALOG_CONFIG.source) || DEFAULT_SOURCE;

    if (source !== "supabase") {
      return { source: "static", decants, fullSize, error: null };
    }

    try {
      const data = await fetchActiveCatalog(settings.fetchImpl);
      const mapped = mapProducts(data.products, data.variants, decants, fullSize);
      return { source: "supabase", decants: mapped.decants, fullSize: mapped.fullSize, error: null };
    } catch (error) {
      return {
        source: "supabase",
        decants: [],
        fullSize: [],
        error: error instanceof Error ? error : new Error("Falha ao carregar o catálogo."),
      };
    }
  }

  root.SANTINO_CATALOG = Object.freeze({
    fetchActiveCatalog,
    load,
    mapProducts,
  });
})(window);
