---
title: Configurações do PartCraft
summary: Escolha qual botão do mouse gira a vista, faça um gesto de trackpad girar e deslocar a peça, ligue ou desligue as relações automáticas ao esboçar, e defina quantas threads os solvers da simulação usam.
keywords: configurações, preferências, opções, mouse, botão do meio, botão da roda, orbitar, girar, trackpad, touchpad, rolagem, deslizar, pinçar, relações, restrições, restrição automática, relações automáticas, encaixe, coincidente, threads, threads do solver, núcleos, processadores, multithread, solução mais rápida, paralelo, buscar configurações, encontrar uma configuração
from: 54c9fc66
---

Abra {{ui:Configurações}} com a engrenagem na barra do aplicativo ou com {{key:Mod+,}}. A primeira aba, {{ui:PartCraft}}, guarda as configurações que pertencem a este aplicativo; {{ui:Geral}} guarda as que todos os aplicativos CadCraft compartilham (tema, barra de ferramentas, painéis). As configurações do PartCraft existem só no aplicativo: você as altera aqui, e este navegador as lembra. {{ui:Redefinir configurações do PartCraft}} devolve tudo ao início.

## Girar a vista

- **Botão esquerdo** (o início): arraste com o botão esquerdo para girar a peça; arraste com o botão direito ou o do meio para deslocar.
- **Botão do meio**: pressione a roda e arraste para girar a peça; segure {{key:Shift}} (ou {{key:Ctrl}}, ou ⌘) com o botão do meio, ou arraste com o botão direito, para deslocar. O botão esquerdo só seleciona faces, arestas e planos, então um clique que se move um pouco nunca gira a peça. Muitos programas de CAD funcionam assim.

A roda dá zoom no ponteiro de qualquer forma. Em um esboço, os botões direito e do meio deslocam como antes.

## Rolagem: roda do mouse ou trackpad

- **Descobrir** (o início): o PartCraft observa a rolagem. Rolagem lateral ou de precisão, como a de um trackpad, gira a peça; os cliques inteiros da roda dão zoom.
- **Roda do mouse**: a rolagem sempre dá zoom na direção do ponteiro.
- **Trackpad**: deslize com dois dedos para girar a peça, segure {{key:Shift}} e deslize para deslocar, pinçe para dar zoom. Em um esboço, um deslize com dois dedos desloca o esboço.

Um pinçamento dá zoom em todas as escolhas. Se "Descobrir" errar para o seu mouse ou trackpad, escolha o que você tem. Mais em [Trackpad, toque e telas pequenas](topic:trackpad-and-touch).

## Esboçar: adicionar relações enquanto desenha

**Adicionar relações enquanto desenha** (ligado no início): um clique que encaixa em um ponto torna o novo ponto coincidente com ele, um clique sobre uma curva põe o ponto sobre essa curva, e uma linha desenhada quase na horizontal ou na vertical torna-se horizontal ou vertical. Veja [Relações e cotas](topic:relations-dimensions).

Desligue quando quiser posicionar geometria perto de outra geometria sem prendê-la a ela. O ponteiro ainda encaixa em pontos e curvas, mas nada é unido: linhas desenhadas em cadeia não compartilham as suas extremidades, então um arraste pode separá-las. Acrescente as relações que você quer por conta própria, pelo painel direito. Um perfil fechado ainda se extrude quando as suas extremidades se encontram.

:::note
A configuração altera apenas o que um novo desenho acrescenta. As relações já existentes em um esboço permanecem, e a ferramenta Arredondamento ainda cria o seu arco tangente e o seu raio.
:::

## Esboçar: cotar enquanto desenha

**Cotar enquanto desenha** (ligado no início): enquanto uma linha, um retângulo, um círculo ou um arco está sendo desenhado, digitar um número preenche a caixa de tamanho ao lado do ponteiro ({{key:Tab}} vai para a caixa seguinte), e {{key:Enter}} desenha a forma nesse tamanho, com uma cota dirigente para cada tamanho que você digitou. Desligado: digitar um número enquanto desenha não faz nada, e as formas são desenhadas só com cliques. Veja [Digitar o tamanho enquanto desenha](topic:sketch-basics#type-the-size-as-you-draw).

## Indicador de canto

O que aparece no canto da vista 3D: **Cubo de vista** (o início; no canto superior direito — clique em uma face, aresta ou canto para olhar dali, arraste-o para orbitar, arraste o seu anel da bússola para girar o modelo), **Ícone de eixos** (um pequeno marcador X, Y, Z no canto inferior esquerdo que gira com a vista: X vermelho, Y verde, Z azul) ou **Nenhum**. Nenhum dos dois aparece enquanto você esboça ou na folha de desenho. Veja [O cubo de vista](topic:view-cube).

## Threads do solver

Quantas threads os solvers da simulação podem usar. **{{ui:Automático}}** (o início) usa uma a menos que os processadores lógicos do computador (no máximo 16), para que a página continue responsiva enquanto um estudo resolve; ou escolha um número. Estudos voxel grandes, flambagem, tensão ao longo do tempo e escoamento resolvem mais rápido em várias threads (cerca de 2× com 4 threads para 80.000 cubos nas nossas medições, mais em um computador ocioso); modelos com menos de cerca de 20.000 incógnitas ficam em uma thread, porque iniciar as threads custa mais do que economizam. Uma resolução com threads dá a mesma resposta que uma thread (a menos de arredondamento: as somas são feitas em outra ordem). Os resultados de cada estudo mostram **N threads** ou **1 thread** com o motivo, sob **Solver**.

As threads precisam que a página seja **isolada por origem cruzada** (o navegador só deixa os workers compartilharem memória então). A página do laboratório é; onde não é, a configuração diz isso ("Esta página não é isolada por origem cruzada, então os solvers rodam em uma thread, qualquer que seja a escolha aqui.") e cada resolução usa uma thread. Todo o resto funciona do mesmo jeito, e as respostas são as mesmas.

Estudos de escoamento laminar também usam as threads (cerca de 2,5× com 4 threads para 54.000 células de fluido, a mesma resposta até o último dígito). O solver de tetraedros quadráticos e a transferência de calor rodam em uma thread: torná-los com threads foi medido como mais lento no nosso computador de teste (os solvers deles são limitados pela velocidade da memória e por uma etapa que não pode ser dividida).

### No seu próprio servidor web

Se você executa o PartCraft no seu próprio servidor, ele funciona como servido. Para as threads do solver, faça o servidor enviar dois cabeçalhos com a página do PartCraft:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

No Apache, no `.htaccess` da pasta (precisa do mod_headers):

```
Header set Cross-Origin-Opener-Policy "same-origin"
Header set Cross-Origin-Embedder-Policy "require-corp"
```

No nginx, no `location` que serve o PartCraft:

```
add_header Cross-Origin-Opener-Policy "same-origin" always;
add_header Cross-Origin-Embedder-Policy "require-corp" always;
```

Recarregue a página: Configurações › Threads do solver então oferece **Automático** com a contagem do seu computador. O segundo cabeçalho faz o navegador recusar qualquer coisa que a página carregue de outro site que não permita isso, o que está bem para o PartCraft sozinho (ele carrega tudo da própria pasta).

## Buscar nas configurações

Digite na caixa **Buscar configurações** no topo de {{ui:Configurações}} (ou pressione {{key:Ctrl+F}} com Configurações aberto) para encontrar uma configuração sem saber em que aba ou seção ela está. A busca olha o nome da configuração, o seu texto de ajuda e o nome da seção em que ela fica, nas duas abas. Cada palavra que você digita reduz a lista; uma seção cujo próprio nome corresponde mostra tudo o que há nela. Enquanto você busca, a lista de seções sai do caminho e cada correspondência é mostrada uma após a outra, com as partes dobradas que contêm uma correspondência abertas. Se nada corresponder, Configurações diz "Nenhuma configuração corresponde". Pressione {{key:Esc}} para limpar a caixa (pressione de novo para fechar Configurações), ou escolha uma aba para voltar à visão normal.
