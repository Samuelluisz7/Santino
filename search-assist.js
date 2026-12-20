/* SANTINO — busca tolerante com correção de termos no vocabulário real do catálogo. */
(function (window) {
  "use strict";
  function normalize(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
  function tokensFor(value) {
    return normalize(value).split(/\s+/).filter(Boolean);
  }
  function hasDirectMatch(rows, query) {
    const queryTokens = tokensFor(query);
    if (!queryTokens.length) return false;
    return rows.some(function (row) {
      const searchable = normalize([row.name, row.brand, row.category, row.terms].join(" "));
      return queryTokens.every(function (token) { return searchable.includes(token); });
    });
  }
  // Damerau-Levenshtein restrita: além de inserir, remover e substituir,
  // conta a troca de dois caracteres adjacentes como um único erro.
  function editDistance(left, right) {
    if (left === right) return 0;
    if (!left.length) return right.length;
    if (!right.length) return left.length;
    let previousPrevious = null;
    let previous = Array.from({ length: right.length + 1 }, function (_, i) { return i; });
    for (let i = 1; i <= left.length; i += 1) {
      const current = [i];
      for (let j = 1; j <= right.length; j += 1) {
        current[j] = Math.min(
          current[j - 1] + 1,
          previous[j] + 1,
          previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1)
        );
        if (i > 1 && j > 1 && previousPrevious &&
            left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1]) {
          current[j] = Math.min(current[j], previousPrevious[j - 2] + 1);
        }
      }
      previousPrevious = previous;
      previous = current;
    }
    return previous[right.length];
  }
  function catalogVocabulary(rows) {
    const vocabulary = new Map();
    (Array.isArray(rows) ? rows : []).forEach(function (row) {
      [row && row.name, row && row.brand, row && row.terms].forEach(function (value) {
        const displayWords = String(value || "").match(/[\p{L}\p{N}]+/gu) || [];
        displayWords.forEach(function (displayWord) {
          const normalizedWord = normalize(displayWord);
          if (normalizedWord.length >= 4 && !vocabulary.has(normalizedWord)) {
            vocabulary.set(normalizedWord, displayWord);
          }
        });
      });
    });
    return Array.from(vocabulary.entries()).map(function (entry) {
      return { normalized: entry[0], display: entry[1] };
    });
  }
  function scoreWord(queryToken, candidate) {
    const word = candidate.normalized;
    if (word === queryToken) return 0;
    const maxLength = Math.max(word.length, queryToken.length);
    if ((word.startsWith(queryToken) || queryToken.startsWith(word)) &&
        Math.min(word.length, queryToken.length) >= 4) return 0.04;
    const distance = editDistance(queryToken, word);
    const allowedDistance = maxLength >= 9 ? 2 : 1;
    // Uma alteração em quatro letras equivale a 25% do termo; ainda é
    // uma correção plausível quando existe um único candidato claro.
    const ratioLimit = maxLength <= 4 ? 0.30 : maxLength <= 5 ? 0.22 : 0.24;
    if (distance <= allowedDistance && distance / maxLength <= ratioLimit) {
      return 0.12 + distance * 0.04;
    }
    return Infinity;
  }
  function findSuggestion(rows, rawQuery) {
    const queryTokens = tokensFor(rawQuery);
    if (!queryTokens.length || hasDirectMatch(rows, rawQuery)) return null;
    const vocabulary = catalogVocabulary(rows);
    if (!vocabulary.length) return null;
    const correctedTokens = [];
    let totalScore = 0;
    for (const queryToken of queryTokens) {
      const exactWord = vocabulary.find(function (word) { return word.normalized === queryToken; });
      if (exactWord) {
        correctedTokens.push(exactWord.display);
        continue;
      }
      if (queryToken.length < 4) return null;
      const candidates = vocabulary.map(function (word) {
        return { word: word, score: scoreWord(queryToken, word) };
      }).filter(function (candidate) { return Number.isFinite(candidate.score); })
        .sort(function (a, b) {
          return a.score - b.score ||
            a.word.normalized.localeCompare(b.word.normalized, "pt-BR");
        });
      if (!candidates.length || candidates[0].score > 0.32) return null;
      // Produtos diferentes podem compartilhar a mesma palavra corrigida.
      // Só há ambiguidade quando as melhores palavras corrigidas são distintas.
      if (candidates.length > 1 && candidates[1].score - candidates[0].score < 0.08) return null;
      correctedTokens.push(candidates[0].word.display);
      totalScore += candidates[0].score;
    }
    if (totalScore <= 0 || totalScore > 0.32) return null;
    const suggestion = correctedTokens.join(" ");
    if (normalize(suggestion) === normalize(rawQuery)) return null;
    return { name: suggestion, brand: "", categories: [], score: totalScore };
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
      .slice(0, limit || 4).map(function (entry) { return entry[0]; });
  }
  window.SANTINO_SEARCH = {
    normalize: normalize,
    hasDirectMatch: hasDirectMatch,
    findSuggestion: findSuggestion,
    popularBrands: popularBrands
  };
})(window);
