---
title: Abrir um arquivo STEP e construir sobre ele
summary: Traga um modelo STEP do fornecedor ou de outro programa de CAD para o PartCraft como um corpo sólido, como uma nova peça ou adicionado à atual, defina qual lado é para cima, e adicione esboços e recursos a ele.
keywords: step, stp, importar, abrir step, ap203, ap214, ap242, modelo de fornecedor, sólido burro, sólido importado, eixo para cima, z para cima, y para cima, triângulos, facetado, montagem step
from: 02113abf
---

O PartCraft abre arquivos STEP (`.step` ou `.stp`, AP203, AP214 e AP242) como **corpos sólidos** nos quais você pode esboçar, cortar, furar e combinar com os seus próprios recursos. O corpo não tem histórico próprio: você não pode alterar as dimensões com que foi feito, só adicionar a ele ou cortar dele.

Esta versão constrói cada peça com o kernel de malha, então um arquivo STEP é **lido como triângulos**: faces planas continuam planas, e faces curvas (cilindros, cones, esferas, toros, superfícies B-spline) viram muitas pequenas faces planas. O volume dele fica a uma fração de um por cento do exato. Manter as faces curvas exatas exige um kernel exato, que não está nesta versão.

## Abrir um arquivo STEP

1. Escolha {{ui:Abrir}} ou pressione {{key:Mod+O}}, e selecione o arquivo `.step` ou `.stp`. Ou solte-o na vista 3D.
2. O PartCraft lê o arquivo e mostra o que encontrou, por exemplo: "Arquivo AP214: 1 sólido, 10 faces, lido como triângulos." Abaixo estão a contagem de triângulos, o que precisou deixar de fora ou unir, e se o resultado fecha.
3. Confira **Eixo para cima no arquivo**. Um arquivo STEP informa a própria unidade (milímetros, polegadas, metros…); o PartCraft converte para milímetros, então **Unidades no arquivo** mostra Milímetros, "o arquivo diz isso". **Tamanho aqui** mostra quão grande ele vai ficar.
4. Escolha {{ui:Abrir como corpo}} para uma peça vazia, ou {{ui:Adicionar a esta peça}} / {{ui:Nova peça}} quando a peça já tem recursos. Adicionar pergunta o que **Usar para** fazer: somar, cortar ou manter somente a sobreposição.

Um recurso **Importado1** aparece no histórico, e a barra de status diz, por exemplo, "plate.step é um corpo sólido: 57995,937 mm³, 6 faces planas para esboçar."

## Um STEP de montagem

Uma montagem entra como **um corpo** com cada peça onde o arquivo a posiciona ("3 peças posicionadas no arquivo entram onde estão"). Uma peça usada duas vezes entra duas vezes. Os nomes das peças e a árvore da montagem não são mantidos.

## Definir qual lado é para cima

A maioria dos programas de CAD usa Z para cima; o PartCraft usa Y para cima. Por padrão, o PartCraft gira o arquivo para que o Z dele aponte para cima aqui. Se a peça chegar deitada de lado, selecione **Importado1** e defina **Eixo para cima no arquivo** como **Y para cima**. **Unidades no arquivo** e **Usar para** também podem ser alterados ali; cada alteração é uma etapa de desfazer.

## Construir sobre ele

- Clique em uma face plana do corpo e escolha {{ui:Esboço nesta face}}. As faces planas do modelo STEP mantêm seu lugar quando o corpo é reconstruído.
- Adicione cortes, furos, saliências, padrões e espelhos como em qualquer peça.
- Confira o tamanho na caixa **Peça**: volume, área superficial, tamanho.

Arredondamentos, chanfros e cascas precisam do kernel exato, como em qualquer peça desta versão ([O kernel de malha](topic:solid-kernels)).

## Onde ele fica guardado

Os triângulos ficam **dentro** do arquivo `.partcraft.json`, então o arquivo da peça é autocontido: você não precisa mais do arquivo STEP.

## Mensagens

| Mensagem | O que significa |
|---|---|
| '"peca.stp" não é um arquivo STEP (não começa com ISO-10303-21).' | O arquivo não é texto STEP simples. Peça ao remetente um arquivo STEP AP203, AP214 ou AP242 |
| "O arquivo STEP não pôde ser lido: a seção de dados está ausente ou danificada." | O arquivo está truncado ou danificado. Copie-o de novo |
| "O arquivo STEP não contém nenhum corpo sólido ou de superfície: não há nada a trazer." | O arquivo contém somente desenhos, pontos ou dados. Peça um sólido |
| "Esse arquivo STEP é grande demais (acima de 60 MB) para importar aqui." e os outros limites do leitor (entradas, faces, triângulos) | Simplifique o modelo na origem, ou envie as peças uma a uma |
| "… linhas danificadas no arquivo foram ignoradas." | Algumas linhas não puderam ser lidas; o restante entrou. Confira o corpo |
| "… faces não puderam ser transformadas em triângulos e foram deixadas de fora." | Essas faces deixam buracos, que o PartCraft tenta preencher; se o corpo não fechar, ele não é adicionado |
| "… faces de um tipo que não é lido (…) foram ignoradas." | Um tipo raro de superfície. Peça o modelo com superfícies simples ou B-spline |
| "Não fecha …" | As faces não formam um sólido fechado (um modelo de superfície, ou faces deixadas de fora). O PartCraft mostra as aberturas e não adiciona nada |

## Limites

- Faces curvas são desenhadas e medidas como facetas planas, como em toda peça que esta versão constrói. O PartCraft mantém com o corpo as faces planas, cilindros, cones, esferas e toros do próprio arquivo, então {{ui:Exportar}} › {{ui:STEP AP242 (sólido exato)}} os grava de volta como superfícies verdadeiras, furos como furos, junto com os recursos que você adicionar. Faces que o arquivo dá como splines, varreduras ou superfícies de revolução permanecem facetas na exportação. Uma peça salva antes da versão 0.9.1 não tem superfícies mantidas: abra o arquivo STEP de novo para obtê-las.
- {{ui:Exportar}} › {{ui:DXF do esboço ou da face plana}} com uma face plana escolhida grava um furo redondo do arquivo como círculo verdadeiro.
- Cores e PMI (tolerâncias no arquivo) não são lidas. {{ui:Abrir}} também não mantém os nomes de produto nem a estrutura de montagem do arquivo; {{ui:Abrir vários STEP}} mantém os nomes de produto e onde cada peça fica: [Abrir vários arquivos STEP de uma vez](topic:open-many-step-files).
- Além do STEP, o PartCraft abre malhas STL, OBJ e 3MF ([Abrir um STL, OBJ ou 3MF](topic:open-meshes)) e arquivos `.3dm` ([Abrir um modelo .3dm](topic:open-3dm-files)) como corpos sólidos. Arquivos `.FCStd` do FreeCAD abrem como uma nova peça ([Abrir um arquivo FreeCAD](topic:open-fcstd-files)), e projetos `.sc` e `.solidcraft` a partir dos seus sólidos salvos ([Abrir um arquivo de projeto .sc](topic:open-sc-files)). Arquivos `.sldprt` e `.sldasm` também abrem ([Abrir arquivos .sldprt e .sldasm](topic:open-solidworks-files)). IGES e outros arquivos nativos de outros programas não são suportados.
- Uma peça com um sólido STEP importado por uma versão que tinha o kernel exato mantém o texto STEP; esta versão pula esse recurso ("não implementado"). Abra o arquivo STEP de novo para trazê-lo como triângulos.
