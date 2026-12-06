---
title: Abrir uma peça padrão
summary: Comece uma peça a partir de um parafuso, porca, arruela, pino, rolamento ou chaveta dimensionados pelo seu padrão, com cada tamanho da tabela do padrão como uma configuração.
keywords: peça padrão, peças padrão, parafuso, cabeça sextavada, porca, arruela, pino, cavilha, rolamento, rolamento rígido de esferas, chaveta, fixador, iso 4017, iso 4014, iso 4032, iso 7089, iso 2338, iso 15, din 6885, asme, modelo, biblioteca
from: 38972acc
---

O PartCraft abre peças mecânicas comuns já prontas: as dimensões vêm das tabelas dos padrões, e cada tamanho da tabela é uma configuração para a qual você pode trocar.

## Abrir uma

1. Clique em {{ui:Peça padrão}} no grupo Arquivo.
2. Em {{ui:Peça}}, escolha o tipo, por exemplo {{ui:Parafuso de cabeça sextavada (ISO 4017)}}.
3. Em {{ui:Tamanho}}, escolha o tamanho, por exemplo `M10 × 40`.
4. Clique em {{ui:Abrir}}.

A peça abre como uma nova peça, não salva. Salve-a para mantê-la ({{key:Mod+S}}).

| Peça | Padrão | Parâmetros |
|---|---|---|
| Parafuso de cabeça sextavada, parafuso sextavado | ISO 4017, ISO 4014, ASME B18.2.1 (polegada) | `d` tamanho da rosca, `s` distância entre faces, `k` altura da cabeça, `l` comprimento |
| Porca sextavada | ISO 4032, ASME B18.2.2 (polegada) | `d`, `s`, `height` |
| Arruela lisa | ISO 7089 | `d1` interno, `d2` externo, `h` espessura |
| Pino cilíndrico | ISO 2338 | `d`, `l` |
| Rolamento rígido de esferas | ISO 15 | `d` furo, `D` diâmetro externo, `B` largura |
| Chaveta paralela | DIN 6885-1, forma A | `b` largura, `h` altura, `l` comprimento |

Em uma montagem, parafusos, porcas, arruelas e rolamentos abertos desta forma lembram como se encaixam e se prendem no lugar; {{ui:Fixar}} posiciona um parafuso, arruelas e porca dimensionados para um furo em uma etapa. Veja [Fixar um furo, e peças que encaixam no lugar](topic:fasten-and-snap).

## Mudar o tamanho

Cada tamanho é uma configuração (veja [Configurações e tabelas de projeto](topic:design-tables)): abra {{ui:Parâmetros}} e escolha outro, ou altere um parâmetro, como `l` para um parafuso mais longo, e salve-o como uma configuração sua.

## O que é modelado

- Parafusos e pinos: a cabeça sextavada e um corpo liso. Porcas: o sextavado com um furo do diâmetro nominal da rosca. Roscas não são modeladas; acrescente uma com {{ui:Rosca}} se precisar (veja [Roscas](topic:threads)).
- Pinos: um cilindro liso; os chanfros das extremidades ficam de fora.
- Rolamentos: apenas o envelope externo (um anel do furo, o diâmetro externo e a largura), que é o que você precisa para posicionar um.
- Chavetas: a chaveta de extremidades arredondadas.

O material da peça é aço, então o painel de massa mostra o seu peso. A engrenagem cilíndrica de dentes retos é um recurso Engrenagem com dentes de evolvente (módulo, 20 dentes, uma largura de face de 10 módulos, uma configuração por módulo): veja [Engrenagens e serrilhado](topic:gear-and-knurl).
