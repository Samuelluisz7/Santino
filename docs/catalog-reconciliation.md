# Conciliação das fontes de catálogo

Auditoria automatizada atualizada em 18/12/2026. O comando `node scripts/audit-catalog-sources.mjs` lê apenas os arquivos atuais do site e imprime contagens e diferenças por ID/campo; não altera catálogo, preços, imagens nem o banco.

## Cobertura

| Fonte | Registros |
| --- | ---: |
| Decants | 33 |
| Frascos inteiros | 53 |
| IDs presentes nas duas listas | 27 |
| Produtos únicos | 59 |
| Detalhes compartilhados em `produto.html` | 59 |

Todos os 59 IDs de catálogo têm um registro na página compartilhada de detalhes, sem IDs duplicados nas três fontes.

## Diferenças entre as listas

- Imagem: 26 IDs — `asad-bourbon`, `clash`, `essencial-sentir`, `eudora-h-acqua`, `fakhar-black`, `full-afnan-9pm`, `full-asad`, `full-asad-bourbon`, `full-cebolinha`, `full-clash`, `full-eros`, `full-eudora-h-acqua`, `full-invictus`, `full-le-male`, `full-myslf`, `full-nautica-voyage`, `full-quasar-ice`, `full-sauvage`, `homem-dom`, `homem-essence`, `homem-sagaz`, `k-max`, `kingdom`, `nautica-voyage`, `quasar-ice` e `the-blend-bourbon`.
- Nome ou marca: 1 ID — `k-max`.
- Descrição: 2 IDs — `full-cebolinha` e `full-nautica-voyage`.

A auditoria registra IDs e campos divergentes, sem copiar URLs, preços ou textos comerciais. As diferenças de imagem incluem fotos distintas entre apresentações e páginas. A auditoria não decide qual valor deve prevalecer em nome, marca ou descrição.

## Estado do catálogo no Supabase

A importação inicial `20261115145000_staged_catalog_import.sql` inseriu 51 produtos e 116 variantes, todas inativas. A auditoria no banco encontrou 36 anomalias de apresentação: 24 linhas `bottle` de 5 ml/10 ml duplicavam variantes `decant` equivalentes; 12 linhas `decant` de 100 ml/125 ml eram placeholders de consulta com variante `bottle` correspondente.

A nova migration `20261218120000_catalog_staging_integrity.sql`:
- preserva imagens de variante não nulas antes de remover as 36 linhas duplicadas/inconsistentes;
- adiciona os cinco produtos sem conflito que faltavam na importação: `le-male`, `full-malbec-pure-gold`, `full-malbec-bleu`, `full-malbec-magnetic` e `full-malbec-black`;
- cria três variantes de decant para Le Male (2 ml, 5 ml e 10 ml) e uma variante de frasco de 100 ml para cada um dos quatro Malbec;
- mantém todos os produtos e variantes inativos.

Após a migração, a expectativa automatizada é de 56 produtos e 87 variantes, sem `bottle` de até 10 ml ou `decant` acima de 10 ml. Os preços inseridos para os cinco produtos foram copiados dos dados atuais do site; os preços dos registros já existentes não são atualizados por esta migration.

A migration `20261115131834_product_variant_images.sql` acrescenta `product_variants.image_url` como campo opcional para preservar imagens distintas por apresentação. Ela consta no histórico de migrations do projeto remoto; quando a imagem da variante é nula, `products.image_url` continua sendo o fallback.

Os conflitos de identidade/descrição em `k-max`, `full-cebolinha` e `full-nautica-voyage` permanecem excluídos. Nenhum produto deve ser ativado antes da revisão comercial.

## Validação

O teste `supabase/tests/staged_catalog_import.test.sql` verifica contagens, classificação por volume, inclusão dos cinco IDs, preços provenientes das fontes e inatividade. O teste `tests/catalog-source-audit.test.mjs` compara os conflitos observados com esta auditoria. Uma mudança nos campos deve passar por revisão e atualização explícita do registro de diferenças.
