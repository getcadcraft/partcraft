---
title: Ilustrações técnicas: desenho de linhas, imagens e folhas
summary: Exporte qualquer vista como desenho de linhas vetorial (SVG ou PDF) com três espessuras de linha, linhas ocultas tracejadas ou omitidas, faces de corte hachuradas e preenchimentos opcionais, ou como PNG; coloque várias vistas em uma folha.
keywords: illustrate, desenho de linhas, ilustração técnica, svg, pdf, png, linhas ocultas, silhueta, hachura, folha, exportar
from: 3ad3c118
---

{{ui:Exportar}} no grupo {{ui:Saída}} abre a caixa de exportação:

- {{ui:O quê}}: a cena como está agora, uma vista, ou todas as vistas.
- {{ui:Como}}: **PDF** ou **SVG** (desenho de linhas vetorial; ambos são gerados a partir do mesmo desenho), **PNG do desenho de linhas**, ou um **PNG de imagem da vista 3D** (até 4096 pixels de largura), e o [arquivo 3D interativo](topic:illustrate-interactive).
- {{ui:Páginas}}: uma vista por página, ou todas as vistas em uma folha, com seu nome abaixo. {{ui:Papel}}: A4, A3, Carta ou Tabloide.
- {{ui:Linhas ocultas}}: tracejadas ou omitidas. {{ui:Preenchimentos}}: como a vista aparece, nenhum, cores chapadas ou sombreados. {{ui:Desenhar também arestas suaves}} acrescenta linhas de detalhe.

O desenho de linhas tem três espessuras: contornos (silhuetas e arestas abertas, e contornos de corte), arestas vivas e linhas de detalhe. Faces de corte de um corte ou de um recorte de caixa são hachuradas. Vistas explodidas recebem linhas de trajetória em traço e ponto a partir de onde cada peça está; balões, anotações, a lista de peças e a lupa também são desenhados.

O desenho de linhas é calculado a partir das formas das peças pelo método de malha (o mesmo que a folha de desenho do PartCraft usa sem o kernel exato), então superfícies curvas são desenhadas pelas suas facetas, como o modelo as guarda.

## Ainda não implementado

- As imagens PNG exportadas aqui têm o visual do próprio manual. Para uma imagem renderizada, faça-a no [ambiente Render](topic:render) e depois a coloque em uma vista com {{ui:Imagem renderizada}}.
