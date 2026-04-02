# Offer Hub UI Plan

## Product north star
Plataforma de descoberta de ofertas para clique rapido.
Nao e loja. Nao e institucional.

## UX principles
1. Escaneavel em 3 segundos.
2. Preco como elemento principal.
3. Um CTA por card.
4. Repeticao visual (consistencia) em todos os blocos.
5. Mobile-first sempre.

## Visual system
- Background: #F4F6FA
- Surface: #FFFFFF
- Border: #DCE3EE
- Primary text: #0F172A
- Secondary text: #64748B
- Price blue: #1D4ED8
- CTA orange: #FF6A00
- CTA hover: #E85E00
- Badge dark: #0F172A
- Hot badge: #FFF3E8 + #D35400

## Grid and spacing
- Mobile grid: 2 colunas
- Desktop grid: 3-4 colunas
- Gap cards: 12-16px
- Card radius: 16px
- Card padding interno: 12-16px

## Product card template
1. Media area (square)
2. Badge principal no topo esquerdo
3. Badge secundario opcional no topo direito
4. Titulo (2 linhas)
5. Preco principal + preco antigo opcional
6. Loja (chip curto)
7. Social proof claro (linha com icone)
8. CTA full-width

## Coupon card template
Mesmo template do card de produto.
Mudam apenas:
- Badge principal = beneficio do cupom
- Conteudo = loja + descricao
- CTA = Ativar cupom / Ativar oferta

## Feed composition
1. Header compacto sticky
2. Chips de loja
3. Top strip (sem duplicar itens do feed principal)
4. Feed principal
5. Bloco de top cupons no meio do feed no mesmo sistema visual

## Interaction rules
- Hover: elevar levemente
- Tap: scale 0.97
- Transition: 150-250ms
- Skeleton para carregamento

## Content tone
- Frases curtas
- Sem texto institucional
- Linguagem de acao: "Ver oferta", "Aproveitar", "Ativar cupom"

## Anti-patterns
- Multi CTA no mesmo card
- Badges sobrepostos ilegiveis
- Loja truncada sem contexto
- Cards com alturas quebradas por falta de estrutura flex
- Blocos visualmente desconectados
