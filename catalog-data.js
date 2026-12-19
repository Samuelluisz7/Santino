(function (root) {
  "use strict";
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
  function getSource() {
    const configured = root.SANTINO_CATALOG_CONFIG && root.SANTINO_CATALOG_CONFIG.source;
    return configured === "supabase" ? "supabase" : DEFAULT_SOURCE;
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
      variant && variant.is_active === true && activeProductIds.has(Number(variant.product_id))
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
            ? existing.volumes.find((item) => Number(item.ml) === ml) : null;
          return {
            ml,
            label: variant.display_label || String(ml) + " ml",
            price: priceFromCents(variant.price_cents, variant.price_on_request),
            ...(isFinitePrice(referenceVolume && referenceVolume.referencePrice)
              ? { referencePrice: Number(referenceVolume.referencePrice) } : {}),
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
        // Static price maps must never travel with a record fetched from Supabase.
        delete record.prices;
        if (isFinitePrice(existing.referencePrice)) record.referencePrice = Number(existing.referencePrice);
        else delete record.referencePrice;
        return [record];
      });
    }
    return {
      decants: buildRecords("decant", staticDecants, false),
      fullSize: buildRecords("bottle", staticFullSize, true),
    };
  }

  function apiHeaders() {
    return {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: "Bearer " + SUPABASE_PUBLISHABLE_KEY,
      Accept: "application/json",
    };
  }
  async function fetchTables(paths, fetchImpl) {
    const request = typeof fetchImpl === "function" ? fetchImpl : root.fetch;
    if (typeof request !== "function") throw new Error("A API de rede não está disponível.");
    const headers = apiHeaders();
    const base = SUPABASE_URL + "/rest/v1/";
    const responses = await Promise.all(paths.map((path) =>
      request(base + path, { method: "GET", headers })
    ));
    for (const response of responses) {
      if (!response || !response.ok) {
        const status = response && Number.isFinite(response.status) ? response.status : "desconhecido";
        throw new Error("A consulta do catálogo falhou (HTTP " + status + ").");
      }
    }
    const rows = await Promise.all(responses.map((response) => response.json()));
    if (rows.some((value) => !Array.isArray(value))) {
      throw new Error("A API do catálogo retornou um formato inválido.");
    }
    return rows;
  }
  async function fetchActiveCatalog(fetchImpl) {
    const [products, variants] = await fetchTables([
      "products?select=id,slug,name,brand,badge,description,image_url,is_active,sort_order&is_active=eq.true&order=sort_order.asc,slug.asc",
      "product_variants?select=id,product_id,presentation_type,display_label,volume_ml,price_cents,price_on_request,is_active,sort_order,image_url&is_active=eq.true&order=sort_order.asc,volume_ml.asc",
    ], fetchImpl);
    return { products, variants };
  }
  async function fetchActiveKits(fetchImpl) {
    const [kits, components, componentVariants] = await fetchTables([
      "kits?select=id,slug,name,display_label,description,image_url,is_active,sort_order&is_active=eq.true&order=sort_order.asc,slug.asc",
      "kit_components?select=id,kit_id,product_id,min_quantity,max_quantity,sort_order&order=sort_order.asc,id.asc",
      "kit_component_variants?select=kit_component_id,product_id,product_variant_id",
    ], fetchImpl);
    return { kits, components, componentVariants };
  }

  function mapKits(kits, components, componentVariants, catalog) {
    const products = (Array.isArray(catalog && catalog.products) ? catalog.products : [])
      .filter((product) => product && product.is_active === true);
    const variants = (Array.isArray(catalog && catalog.variants) ? catalog.variants : [])
      .filter((variant) => variant && variant.is_active === true);
    const productById = new Map(products.map((product) => [Number(product.id), product]));
    const links = new Set((Array.isArray(componentVariants) ? componentVariants : []).map((link) =>
      [Number(link.kit_component_id), Number(link.product_id), Number(link.product_variant_id)].join(":")
    ));

    return (Array.isArray(kits) ? kits : [])
      .filter((kit) => kit && kit.is_active === true)
      .slice()
      .sort((a, b) =>
        Number(a.sort_order || 0) - Number(b.sort_order || 0) ||
        String(a.slug || "").localeCompare(String(b.slug || ""), "pt-BR")
      )
      .map((kit) => {
        const kitComponents = (Array.isArray(components) ? components : [])
          .filter((component) => Number(component.kit_id) === Number(kit.id))
          .sort((a, b) =>
            Number(a.sort_order || 0) - Number(b.sort_order || 0) || Number(a.id) - Number(b.id)
          );
        if (!kitComponents.length) return null;
        const mappedComponents = kitComponents.map((component) => {
          const product = productById.get(Number(component.product_id));
          if (!product) return null;
          const allowedVariants = variants
            .filter((variant) =>
              Number(variant.product_id) === Number(component.product_id) &&
              variant.presentation_type === "decant" &&
              priceFromCents(variant.price_cents, variant.price_on_request) !== null &&
              links.has([Number(component.id), Number(component.product_id), Number(variant.id)].join(":"))
            )
            .map((variant) => ({
              id: Number(variant.id),
              ml: Number(variant.volume_ml),
              label: variant.display_label || String(variant.volume_ml) + " ml",
              price: priceFromCents(variant.price_cents, variant.price_on_request),
              image: variant.image_url || product.image_url || "",
              sort_order: Number(variant.sort_order || 0),
            }))
            .filter((variant) => Number.isInteger(variant.ml) && variant.ml > 0)
            .sort((a, b) => a.sort_order - b.sort_order || a.ml - b.ml);
          if (!allowedVariants.length) return null;
          return {
            id: Number(component.id),
            product: {
              id: product.slug,
              name: product.name,
              brand: product.brand || "",
              description: product.description || "",
              image: product.image_url || allowedVariants[0].image || "",
            },
            min_quantity: Number(component.min_quantity || 1),
            max_quantity: Number(component.max_quantity || 5),
            sort_order: Number(component.sort_order || 0),
            variants: allowedVariants,
          };
        });
        // Exclude an entire kit if any declared component lacks a published linked variant.
        if (mappedComponents.some((component) => !component)) return null;
        return {
          id: kit.slug,
          name: kit.name,
          label: kit.display_label || "",
          description: kit.description || "",
          image: kit.image_url || "",
          sort_order: Number(kit.sort_order || 0),
          components: mappedComponents,
        };
      })
      .filter(Boolean);
  }

  async function load(options) {
    const settings = options || {};
    const decants = Array.isArray(settings.decants) ? settings.decants : [];
    const fullSize = Array.isArray(settings.fullSize) ? settings.fullSize : [];
    const source = settings.source || getSource();
    if (source !== "supabase") {
      return { source: "static", decants, fullSize, raw: null, error: null };
    }
    try {
      const data = await fetchActiveCatalog(settings.fetchImpl);
      const mapped = mapProducts(data.products, data.variants, decants, fullSize);
      return { source: "supabase", decants: mapped.decants, fullSize: mapped.fullSize, raw: data, error: null };
    } catch (error) {
      return {
        source: "supabase", decants: [], fullSize: [], raw: null,
        error: error instanceof Error ? error : new Error("Falha ao carregar o catálogo."),
      };
    }
  }
  async function loadKits(options) {
    const settings = options || {};
    if ((settings.source || getSource()) !== "supabase") return { source: "static", kits: [], error: null };
    try {
      const [catalog, kitData] = await Promise.all([
        fetchActiveCatalog(settings.fetchImpl),
        fetchActiveKits(settings.fetchImpl),
      ]);
      return {
        source: "supabase",
        kits: mapKits(kitData.kits, kitData.components, kitData.componentVariants, catalog),
        error: null,
      };
    } catch (error) {
      return {
        source: "supabase", kits: [],
        error: error instanceof Error ? error : new Error("Falha ao carregar os kits."),
      };
    }
  }

  root.SANTINO_CATALOG = Object.freeze({
    fetchActiveCatalog, fetchActiveKits, getSource, load, loadKits, mapProducts, mapKits,
  });
})(window);
