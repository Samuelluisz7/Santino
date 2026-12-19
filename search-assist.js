/* SANTINO — matching exato/parcial primeiro; sugestão aproximada só quando houver uma opção inequívoca. */
(function (window) {
  "use strict";

  function normalize(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function tokensFor(value) {
    return normalize(value).split(/\s+/).filter(Boolean);
  }

  function hasDirectMatch(rows, query) {
    const queryTokens = tokensFor(query);
    if (!queryTokens.length) return false;
    return rows.some(function (row) {
      const searchable = normalize([
        row.name, row.brand, row.category, row.terms
      ].join(" "));
      return queryTokens.every(function (token) {
        return searchable.includes(token);
      });
    });
  }

  function editDistance(left, right) {
    if (left === right) return 0;
    if (!left.length) return right.length;
    if (!right.length) return left.length;
    let previous = Array.from({ length: right.length + 1 }, function (_, i) { return i; });
    for (let i = 1; i <= left.length; i += 1) {
      const current = [i];
      for (let j = 1; j <= right.length; j += 1) {
        current[j] = Math.min(
          current[j - 1] + 1,
          previous[j] + 1,
          previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1)
        );
      }
      previous = current;
    }
    return previous[right.length];
  }

  function findSuggestion(rows, rawQuery) {
    const queryTokens = tokensFor(rawQuery);
    if (!queryTokens.length || hasDirectMatch(rows, rawQuery)) return null;
    if (queryTokens.some(function (token) { return token.length < 4; })) return null;

    const grouped = new Map();
    rows.forEach(function (row) {
      const name = String(row.name || "").trim();
      const brand = String(row.brand || "").trim();
      if (!name) return;
      const words = Array.from(new Set(tokensFor([name, brand, row.terms].join(" "))));
      let score = 0;

      for (const queryToken of queryTokens) {
        let best = Infinity;
        for (const word of words) {
          if (word === queryToken) { best = 0; break; }
          const maxLength = Math.max(word.length, queryToken.length);
          if ((word.startsWith(queryToken) || queryToken.startsWith(word)) &&
              Math.min(word.length, queryToken.length) >= 4) {
            best = Math.min(best, 0.04);
            continue;
          }
          const distance = editDistance(queryToken, word);
          const allowedDistance = maxLength >= 9 ? 2 : 1;
          if (distance <= allowedDistance && distance / maxLength <= 0.24) {
            best = Math.min(best, 0.12 + distance * 0.04);
          }
        }
        if (!Number.isFinite(best)) return;
        score += best;
      }

      const key = normalize(name + " " + brand);
      const existing = grouped.get(key);
      const categories = new Set(existing ? existing.categories : []);
      if (row.category) categories.add(String(row.category));
      if (!existing || score < existing.score) {
        grouped.set(key, { name, brand, score, categories });
      } else {
        existing.categories = categories;
      }
    });

    const candidates = Array.from(grouped.values()).sort(function (a, b) {
      return a.score - b.score || a.name.localeCompare(b.name, "pt-BR");
    });
    if (!candidates.length || candidates[0].score > 0.32) return null;
    if (candidates.length > 1 && candidates[1].score - candidates[0].score < 0.08) return null;
    return {
      name: candidates[0].name,
      brand: candidates[0].brand,
      categories: Array.from(candidates[0].categories),
      score: candidates[0].score
    };
  }

  function popularBrands(rows, limit) {
    const counts = new Map();
    rows.forEach(function (row) {
      const brand = String(row.brand || "").trim();
      if (brand) counts.set(brand, (counts.get(brand) || 0) + 1);
    });
    return Array.from(counts.entries())
      .filter(function (entry) { return entry[1] >= 2; })
      .sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"); })
      .slice(0, limit || 4)
      .map(function (entry) { return entry[0]; });
  }

  window.SANTINO_SEARCH = {
    normalize: normalize,
    hasDirectMatch: hasDirectMatch,
    findSuggestion: findSuggestion,
    popularBrands: popularBrands
  };
})(window);
