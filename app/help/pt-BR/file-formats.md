---
title: Formatos de arquivo
summary: Todos os arquivos que o PartCraft lê e grava, com extensões, unidades, eixos e o que cada um mantém ou perde.
keywords: formatos, tipos de arquivo, extensões, usd, usdz, 3dm, ifc, bim, partcraft.json, partcraft-asm.json, stl, 3mf, obj, malha, step, stp, brep, opencascade, ap242, dxf, r12, pdf, gltf, obj, iges, unidades, z para cima
from: b5c3d32c
---

| Formato | Extensão | Abrir | Salvar ou exportar | Unidades | Eixo para cima | Mantém |
|---|---|---|---|---|---|---|
| Peça do PartCraft | `.partcraft.json` | Sim | {{ui:Salvar}} | mm | Y | O histórico completo: esboços, relações, cotas, recursos, supressão, reversão, configuração de curvas, configurações do desenho e GD&T, texto STEP importado em uma versão anterior |
| Montagem do PartCraft | `.partcraft-asm.json` | Sim | {{ui:Salvar}} em uma montagem | mm | Y | Cada peça (incorporada), as cópias e as suas posições, as juntas |
| STL (binário ou texto) | `.stl` | Sim, como corpo sólido: [Abrir um STL, OBJ ou 3MF](topic:open-meshes) | {{ui:STL, para impressão 3D}} | mm (perguntado ao abrir) | Z | Apenas os triângulos do sólido |
| 3MF | `.3mf` | Sim, como corpo sólido | {{ui:3MF, para impressão 3D}} | mm (informado no arquivo) | Z | O sólido como um único objeto de malha |
| FBX | `.fbx` | Não | {{ui:FBX, com materiais e nomes (.fbx)}} | mm (informado no arquivo) | Y | Nomes, normais, um material e (em uma montagem) os posicionamentos |
| OBJ | `.obj` | Sim, como corpo sólido (apenas faces) | Não | perguntado ao abrir | Z ou Y | |
| STEP (AP203, AP214, AP242) | `.step`, `.stp` | Sim, como corpo sólido lido como triângulos (faces curvas desenhadas como facetas; as faces planas, cilindros, cones, esferas e toros do arquivo são mantidos para a exportação exata): [Abrir um arquivo STEP](topic:import-step) | | mm (da unidade do arquivo) | Z, ou Y se você indicar | Os sólidos e corpos de superfície, montagens com cada peça no lugar; sem cores, nomes, árvore de montagem nem PMI |
| BREP (OpenCASCADE) | `.brep` | Sim, como corpo sólido lido como triângulos (faces curvas desenhadas como facetas; as faces planas, cilindros, cones, esferas e toros do arquivo são mantidos para a exportação exata): [Abrir e salvar um arquivo BREP do OpenCASCADE](topic:brep-files) | {{ui:BREP (OpenCASCADE B-rep)}} | mm (o formato não tem; perguntado) | Z, ou Y se você indicar | Os sólidos, cascas e faces com as suas posições e vazios; sem cores, nomes nem árvore de montagem |
| `.3dm` | `.3dm` | Sim, como um corpo sólido a partir das suas malhas e superfícies (malhas de renderização salvas, ou tesseladas): [Abrir um modelo .3dm](topic:open-3dm-files) | | A partir da unidade do arquivo | Z, ou Y se você indicar | Malhas, polissuperfícies, extrusões e posicionamentos de blocos como um só corpo; sem curvas, cores, camadas nem nomes |
| Design .sc | `.sc` `.solidcraft` | Sim, a partir dos sólidos salvos no arquivo, como montagem ou uma peça, construídos com o kernel de malha (facetado, não exato); a geometria exata pode ser salva como STEP: [Abrir um arquivo de design .sc](topic:open-sc-files) | Não | mm | Z | Corpos com nomes e uma cor cada, e a lista de recursos para ler; sem histórico editável, esboços, juntas ou desenhos. Um arquivo sem sólidos salvos mostra apenas a sua lista de recursos e os arquivos importados |
| Peça e montagem do SolidWorks | `.sldprt` `.sldasm` | Sim, como nova peça ou montagem, construídas com o kernel de malha (facetado, não exato): [Abrir arquivos .sldprt e .sldasm](topic:open-solidworks-files) | Não | mm | Y | Corpos sólidos; as peças de uma montagem nas suas posições quando você também escolhe os arquivos de peça; a lista de recursos para ler. Sem histórico editável, esboços, encaixes, cores nem desenhos. Nem todo arquivo abre |
| FreeCAD | `.FCStd` | Sim, como nova peça, construída com o kernel de malha (facetado, não exato): [Abrir um arquivo do FreeCAD](topic:open-fcstd-files) | Não | mm | Z | Corpos sólidos a partir das formas salvas, esboços e o histórico de recursos de um corpo quando todas as etapas coincidem; sem cores, fórmulas, montagens nem desenhos |
| STEP AP242, exato | `.step` | | {{ui:STEP AP242 (sólido exato)}} | mm | Z | Um sólido exato: faces planas, cilindros, cones, esferas e toros em suas superfícies verdadeiras, círculos e retas verdadeiros como arestas; laterais de spline, roscas modeladas, corpos de arquivos de malha e faces de spline de arquivo STEP continuam como facetas. O STEP para outros programas de CAD e CAM |
| BREP, exato | `.brep` | | {{ui:BREP (OpenCASCADE B-rep)}} | mm | Z | O mesmo sólido exato do STEP exato, como B-rep de texto do OpenCASCADE: superfícies e curvas de aresta verdadeiras, uma curva em cada face, costuras onde uma face redonda se fecha sobre si mesma: [Abrir e salvar um arquivo BREP do OpenCASCADE](topic:brep-files) |
| STEP AP214, exato | `.step` | | {{ui:STEP AP214 (sólido exato)}} | mm | Z | O mesmo sólido exato no esquema AP214 mais antigo, para programas que leem apenas esse |
| STEP AP242, facetado | `.step` | | {{ui:STEP (facetado, kernel de malha)}} | mm | Y | Um sólido fechado de faces planas: superfícies redondas como facetas. Para um programa que recusa o arquivo exato |
| STEP AP214, facetado | `.step` | | {{ui:STEP AP214 (facetado, kernel de malha)}} | mm | Y | O mesmo sólido no esquema AP214 mais antigo, para programas que leem apenas esse |
| Pacote USD | `.usdz` | Não | {{ui:Pacote USD (.usdz)}} | m | Z | O sólido com o seu material, volume e massa; uma montagem com cada peça uma vez e cada cópia posicionada: [Exportar como USD](topic:usd) |
| IFC 4 | `.ifc` | Não | {{ui:IFC 4 (com todas as propriedades)}} | mm | Z | A forma como triângulos, o material, cada parâmetro, a legenda, as quantidades; as peças de uma montagem como tipos e as cópias posicionadas |
| DXF, como esboço | `.dxf` | Sim, como esboço em um plano que você escolhe: linhas, arcos, círculos, polilinhas, elipses, splines, pontos, cópias de blocos; unidades do arquivo ou da sua escolha: [Abrir um desenho DXF como esboço](topic:open-dxf-sketch) | | mm (da unidade do arquivo) | x, y do plano do esboço | DXF em texto e binário; sem texto, cotas ou hachuras |
| DXF 2000, esboço ou face | `.dxf` | Não | {{ui:DXF 2000}} | mm | x, y próprios do esboço ou da face | O mesmo que R12, com splines verdadeiras (um esboço) e polilinhas fechadas (uma face) |
| DXF R12, esboço | `.dxf` | Não | {{ui:DXF do esboço ou da face plana}} com um esboço selecionado | mm | x, y próprios do esboço | Linhas, arcos e círculos verdadeiros, pontos; camadas PROFILE, CONSTRUCTION, POINTS |
| DXF R12, face | `.dxf` | Não | {{ui:DXF do esboço ou da face plana}} com uma face plana selecionada | mm | x, y próprios da face | Os contornos da face: furos redondos como círculos verdadeiros, o restante como polilinhas fechadas (arestas redondas como facetas) |
| Desenho em PDF | `.pdf` | Não | {{ui:Desenho (PDF): vistas, corte, detalhe, GD&T}} | mm em uma folha A3 | | Vistas frontal, superior, direita, isométrica, corte e detalhe desenhadas a partir de facetas, linhas ocultas, dimensões totais, símbolos de GD&T, legenda |

## Os arquivos do PartCraft

Ambos são texto simples (JSON). O sólido nunca é armazenado: o PartCraft o reconstrói a partir do histórico, então os arquivos permanecem pequenos e sempre correspondem ao histórico.

- Cada arquivo tem um número de versão. Esta versão grava cada arquivo de peça com a menor versão que comporta o que ele usa (de 2 a 5; um corpo feito de malha precisa da 5) e abre todas as versões anteriores. Um arquivo de um PartCraft mais novo é recusado com uma mensagem que cita as duas versões.
- Cada valor é verificado ao abrir um arquivo. Nomes perdem os caracteres de controle; números fora da faixa, referências a recursos inexistentes e tipos de recurso desconhecidos são recusados com um motivo simples.
- Não edite estes arquivos à mão, a não ser que conheça o formato. Um arquivo que não passe nas verificações não será aberto.
- Uma peça com um sólido STEP grande importado em uma versão anterior pode passar de 50 MB, o máximo que o PartCraft abre como arquivo de peça (veja [Solução de problemas](topic:troubleshooting#file-problems)).

## Facetas e exatidão

STL e 3MF são sempre feitos de facetas, conforme a configuração **Curvas**, e assim também é o DXF da face, exceto nos furos redondos, que são círculos verdadeiros. O DXF do esboço tem arcos e círculos verdadeiros, porque vem diretamente do esboço. Esta versão constrói cada peça com o kernel de malha, então as vistas do desenho (inclusive os cortes) também são facetadas. A exportação de STEP exato é a exceção: o kernel conhece a superfície verdadeira de cada face a partir do esboço (ou do arquivo STEP de onde um corpo foi aberto), então faces redondas são gravadas como cilindros, cones, esferas e toros verdadeiros, qualquer que seja a configuração de **Curvas** (veja [Exportar para impressão, STEP e DXF](topic:export-files#for-other-cad-programs-step)).

## Não suportado nesta versão

| Formato | Situação |
|---|---|
| IGES, OpenUSD, Fusion, Inventor, CATIA V5, NX, Creo, Solid Edge, ACIS, Creo View, eDrawings, Alibre, IronCAD (somente abrir) | Sim, como corpo sólido feito de triângulos, pelo mecanismo de conversão (versão de laboratório): [Abrir IGES, Inventor, Fusion, CATIA e outros arquivos de CAD](topic:open-other-cad-files). Milímetros. Sem histórico, esboços, cores ou nomes; corpos que são apenas superfícies ou malhas ficam de fora; o relatório de cada leitor diz até onde foi testado |
| glTF, Parasolid (entrada ou saída); salvar IGES e ACIS; exportar OBJ | Não implementado |
| DWG | Gravado apenas pelo [pacote de variantes](topic:variant-pack), como folha de desenho de cada configuração. Não é lido, e não há outra exportação. Exporte DXF; todo programa de CAD abre DXF R12 |
| STEP de montagem e o desenho de uma montagem | Ainda não implementados. Exporte cada peça como STEP exato; STL, 3MF e a lista de materiais são exportados de uma montagem |
| Arquivos nativos de peça e montagem de outros programas (exceto `.3dm`, que abre como um corpo, `.FCStd` do FreeCAD, que abre como uma peça, designs `.sc` / `.solidcraft`, que abrem a partir dos sólidos salvos, e `.sldprt` / `.sldasm`, que abrem como corpos feitos de triângulos) | Não implementado |

Veja [O que ainda não está implementado](topic:not-built-yet).
