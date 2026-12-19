# Integração do catálogo com o Supabase

## Escopo desta etapa

O arquivo \`catalog-data.js\` centraliza a leitura pública de \`products\` e \`product_variants\` e converte os registros para o formato já consumido pelo storefront. As páginas \`decants.html\`, \`frascos.html\` e \`produto.html\` usam essa camada.

A integração não cria pedidos, não escreve no banco, não altera políticas RLS, não muda preços e não ativa produtos.

## Segurança e publicação

- A leitura usa apenas a chave publishable do projeto.
- As consultas pedem exclusivamente registros com \`is_active = true\`.
- As políticas RLS existentes continuam sendo a barreira efetiva no banco.
- O código falha fechado: se uma consulta falhar no modo Supabase, não volta a exibir listas estáticas que podem conter itens não publicados.
- O modo padrão permanece \`static\` em \`catalog-data.js\`. Essa escolha mantém o site atual durante a migração gradual.

## Como habilitar posteriormente

Depois de auditar e aprovar os produtos e variantes que poderão ser publicados, altere \`DEFAULT_SOURCE\` de \`static\` para \`supabase\` em \`catalog-data.js\`.

**Não habilite o modo Supabase neste momento:** a auditoria remota de 19/12/2026 encontrou 0 produtos ativos e 0 variantes ativas. Nesse estado, o catálogo dinâmico aparece vazio por projeto, que é o comportamento correto para não publicar itens por engano.

## Mapeamento

- \`products.slug\` permanece como ID usado pelos links e pelo carrinho.
- \`product_variants.presentation_type = 'decant'\` alimenta a listagem de decants.
- \`product_variants.presentation_type = 'bottle'\` alimenta a listagem de frascos.
- \`price_cents\` é convertido para reais.
- Variantes de decant sem preço são omitidas porque o fluxo atual de decants exige preço conhecido.
- Variantes de frasco com \`price_on_request = true\` permanecem consultáveis e seguem para o fluxo de WhatsApp.
- Imagens específicas de variantes têm prioridade sobre a imagem geral do produto; a imagem geral é usada como fallback.
- Concentração e demais informações que ainda não existem no esquema continuam vindo do registro estático correspondente, quando disponível. Não são inventadas.
- A ausência do módulo de integração preserva o catálogo estático por padrão. Se o modo Supabase tiver sido explicitamente configurado, a página falha fechada e informa a indisponibilidade.

## Fora do escopo

A página inicial, a busca global e os kits ainda mantêm seus próprios conjuntos de dados. A chave de modo não deve ser ativada globalmente até essas superfícies serem migradas e os kits terem dados ativos próprios.
