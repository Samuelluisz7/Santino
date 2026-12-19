# Integração do catálogo com o Supabase

## Estado da integração

O arquivo `catalog-data.js` centraliza a leitura pública de `products` e `product_variants`. A integração das páginas de decants, frascos inteiros e detalhes do produto foi mantida. Esta etapa acrescenta homepage, busca e leitura dos kits.

A fonte padrão continua sendo `static`. A mudança para `supabase` só ocorre quando `window.SANTINO_CATALOG_CONFIG.source` for configurado explicitamente. Nenhuma página muda automaticamente a fonte.

## Leitura pública e segurança

- O frontend usa somente a chave publishable do projeto.
- Produtos e variantes são consultados com `is_active = true`; RLS continua sendo a autorização efetiva no banco.
- Kits, componentes e vínculos de variantes são lidos somente no modo Supabase.
- Um kit só é apresentado se estiver ativo, tiver componentes completos e cada componente possuir pelo menos uma variante de decant explicitamente vinculada, ativa e com preço.
- A integração não escreve no banco, não cria pedidos, não altera políticas RLS, não altera preços e não ativa produtos.
- Se a fonte Supabase falhar, as superfícies integradas limpam resultados e mostram indisponibilidade. Não há fallback para registros estáticos.

## Homepage

A estrutura original e seus cartões estáticos permanecem no HTML. Quando a fonte Supabase é explicitamente selecionada, a camada dinâmica substitui recomendações e seleção de decants somente por registros ativos que correspondam aos IDs destacados na homepage. Não são inventadas recomendações nem preços.

## Busca

A busca em modo Supabase usa os registros ativos mapeados pelo adaptador. Termos auxiliares e imagens existentes podem enriquecer um mesmo ID, mas não podem criar registros que não existam e estejam ativos no banco. O registro de métricas de pesquisa permanece separado da leitura do catálogo.

## Kits

No modo estático, a composição atual dos kits e suas regras permanecem inalteradas. No modo Supabase, a interface usa `kits`, `kit_components` e `kit_component_variants`; volumes e preços vêm exclusivamente das variantes vinculadas no banco. O frontend não calcula nem substitui preços com base nos valores antigos do HTML.

## Condição para ativação

A consulta remota de 19/12/2026 encontrou:
- 56 produtos cadastrados, 0 ativos.
- 87 variantes cadastradas, 0 ativas.
- 0 kits e 0 componentes de kits.

Portanto, **não habilitar a fonte Supabase para o público neste momento**. Em modo Supabase, o comportamento esperado hoje é uma lista vazia, sem conteúdo estático como fallback. A ativação só deve ser considerada depois da revisão e aprovação explícita dos produtos, variantes, preços e composições de kits que serão publicados.

## Mapeamento

- `products.slug` é mantido como ID usado por links e carrinho.
- `presentation_type = 'decant'` alimenta a seleção de decants e os componentes de kits.
- `presentation_type = 'bottle'` alimenta frascos inteiros.
- `price_cents` é convertido para reais; variantes sob consulta permanecem sem preço numérico.
- Imagens específicas de variantes têm prioridade sobre imagens do produto.
- Concentração, sinônimos e metadados ausentes no esquema só podem complementar um mesmo ID; nunca habilitam um produto inativo.
