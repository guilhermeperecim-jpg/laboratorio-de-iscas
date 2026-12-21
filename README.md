# Laboratório de Iscas

[![Testes](https://github.com/guilhermeperecim-jpg/laboratorio-de-iscas/actions/workflows/testes.yml/badge.svg)](https://github.com/guilhermeperecim-jpg/laboratorio-de-iscas/actions/workflows/testes.yml)
[![Demo ao vivo](https://img.shields.io/badge/demo-ao%20vivo-2ea44f?style=flat-square)](https://guilhermeperecim-jpg.github.io/laboratorio-de-iscas/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-20232a?style=flat-square&logo=react)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=three.js)](https://threejs.org/)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue?style=flat-square)](LICENSE)

Projete uma isca de pesca no navegador e descubra, antes de imprimir em 3D, se ela **boia, afunda ou fica suspensa**, e em que ângulo para na água. Depois, puxe a linha e veja **como ela nada**.

**[▶ Abrir demonstração ao vivo](https://guilhermeperecim-jpg.github.io/laboratorio-de-iscas/)**

![Arrastando o chumbo no corte, a isca muda de ângulo; depois, outras águas e a lanterna à noite](docs/imagens/demonstracao.webp)

> **In English:** design a fishing lure in the browser and find out, before 3D printing it, whether it floats, sinks or suspends, and at what angle it comes to rest. Then reel it in and watch it dive with a lip, or swim with joints. The app itself is available in English and Portuguese.

## Por que existe
Quem faz a própria isca costuma acertar o chumbo por tentativa: imprime, cola, põe na água, vê que ficou torta e começa de novo. Aqui, mexer 1 mm no chumbo mostra na hora o que muda.

## O que faz
- **Isca em 3D na água**, que balança e assenta na posição calculada. Dá para girar e ver os chumbos por dentro.
- **Modo recolhendo:** escolha a velocidade e veja, do alto, como a isca trabalha puxada pela linha. O programa diz quantas vezes ela bate a cauda por segundo e quanto varre de um lado ao outro.
- **Isca inteira ou articulada,** em 2 ou 3 partes. A articulação pode ser arrastada no corte, com a isca nadando.
- **Com ou sem barbela:** arraste a ponta para mudar o tamanho e o ângulo, e veja até que fundura a isca mergulha e em que ritmo balança.
- **Cinco cores de água, de dia e de noite:** limpa, verde, cor de chá, barrenta e azul. À noite, a lanterna segue o mouse.
- **Quatro acabamentos:** fosca, com verniz, cromada e holográfica, que reflete a luz escama por escama.
- **Corte lateral editável:** puxe o contorno, os chumbos, as garateias e as argolas com mouse, dedo ou teclado.
- **Resultado em palavras:** o estado, o ângulo, o peso e quantos gramas faltam ou sobram para ficar suspensa. O botão “Deixar suspensa” acerta o peso do chumbo sozinho.
- **Arquivo para impressão 3D:** um STL com as duas metades, as cavidades dos chumbos, os furos dos pitões e os furos para dois pinos de alinhamento, feitos de pedaços de filamento. Na articulada, cada parte sai separada, com o canal do pino de aço e os rasgos onde os olhais giram. A barbela sai deitada e separada, para colar no encaixe que o corpo já traz. Se a parede ficar fina demais, o programa não gera o arquivo e diz qual peça mudar.
- **Prévia em 3D antes de baixar:** gire as peças do próprio arquivo e veja a isca montada, por dentro ou deitada na mesa da impressora.
- **Ajuste para a impressora:** uma peça de teste com quatro folgas de cada furo, e do encaixe da barbela, mostra qual medida usar antes de gastar plástico na isca.
- **Link com a isca dentro:** o projeto inteiro vai no endereço, sem servidor e sem conta. Também salva sozinho no navegador e em arquivo.
- Português e inglês, computador e celular, desfazer e refazer.

![Com a isca sendo recolhida, a ponta da barbela é arrastada e a fundura muda](docs/imagens/mergulho.webp)

![A isca articulada em três partes, nadando em S enquanto é recolhida](docs/imagens/recolhendo.webp)

<table>
  <tr>
    <td width="70%"><img src="docs/imagens/stl.png" alt="STL da isca articulada: três partes, cada uma em duas metades; embaixo, o lado do corte com as cavidades, os furos e as articulações"></td>
    <td width="30%"><img src="docs/imagens/celular.png" alt="Tela no tamanho de celular, com a isca suspensa"></td>
  </tr>
  <tr>
    <td align="center">O STL da articulada: por fora e pelo lado do corte</td>
    <td align="center">No tamanho de celular</td>
  </tr>
</table>

![Água limpa, verde, barrenta e azul, de dia e de noite, com a isca holográfica](docs/imagens/aguas.jpg)

## Como a conta funciona
1. **Forma.** As medidas viram uma malha 3D fechada, com curvas separadas para o dorso e a barriga.
2. **Peso.** Volume e centro saem da própria malha, somando tetraedros. O corpo é estimado pelo plástico e pelo preenchimento, ou pesado na balança.
3. **Boia ou afunda.** O peso total é comparado com o da água que a isca inteira desloca. Diferença de até 1% conta como suspensa.
4. **Posição.** Para a isca que boia, o programa procura a inclinação de menor energia. A cada tentativa, acha o nível da água em que o volume submerso equilibra o peso. Submersa, ela para com o centro do volume acima do centro de massa.

Quando não existe uma posição definida, ele diz isso em vez de inventar um ângulo.

### Como o nado é calculado
A isca recolhida é uma fila de partes rígidas, ligadas por pinos em pé e puxadas pelo nariz. O corpo é cortado em 32 fatias, e em cada uma a água age pela massa que o corpo desvia ([teoria do corpo esbelto](https://doi.org/10.1017/S0022112060001110), de Lighthill), pelo arrasto de lado e pelo atrito. Somam-se o arrasto das garateias, a linha e o batente das articulações.

**O balanço não é uma animação pronta.** Ele nasce dessas forças ou não aparece: nos exemplos, a isca inteira vai reta, a de duas partes faz curvas abertas e a de três nada mais fechado e mais rápido. A mesma conta move a cena e gera os números.

Ela não é exata. Num [ensaio em tanque](https://repository.kulib.kyoto-u.ac.jp/server/api/core/bitstreams/03ea96f0-89ba-46fe-bf13-da96645dda3f/content), uma isca inteira, com a barbela retirada, ainda balançou de 8 a 20 graus; aqui ela aparece reta. As constantes de arrasto são valores usuais, não medidos nestas iscas. Por isso a tela chama o resultado de estimativa. O limite é de três partes porque, com quatro, o resultado muda demais com pequenas trocas nas constantes.

### Como o mergulho é calculado
A barbela é uma placa inclinada: a água a empurra para baixo e para trás. O programa procura a posição em que essa força, o arrasto do corpo e das garateias, o peso, a flutuação e o puxão da linha se equilibram. Depois segue a linha até a vara, somando o arrasto dela, e daí sai a fundura, com 20 m de linha de 0,3 mm.

O ritmo do balanço vem do redemoinho que a barbela solta e da tendência da isca de voltar a ficar em pé. É uma estimativa: contra o ensaio em tanque, erra até 20%, e até 35% nas puxadas mais lentas. O ensaio não publica onde fica o chumbo da isca, e aqui ele foi suposto.

**A largura do balanço não é calculada.** Tentei, e a conta não chegou perto do que foi medido. A cena usa cerca de 15 graus para cada lado, dentro do que o ensaio registrou, e a tela avisa que é ilustrativa.

### Como a visibilidade é estimada
Cada água tem a sua transparência, medida em campo com o [disco de Secchi](https://pt.wikipedia.org/wiki/Disco_de_Secchi): a fundura em que ele some de vista. Dela sai quanto de cada cor atravessa 10 cm de água. À noite, a luz da lanterna faz esse caminho duas vezes e também acende a sujeira da água. A [barrenta](https://en.wikipedia.org/wiki/Whitewater_river_(river_type)) (40 cm) e a [limpa](https://en.wikipedia.org/wiki/Clearwater_river_(river_type)) (2,4 m) ficam dentro das faixas publicadas para rios da Amazônia; as outras três são estimativas.

### O que a conta ignora
- Correnteza, toques de vara e o giro da isca no próprio eixo.
- A largura do balanço de quem tem barbela e, na articulada, o efeito da barbela no nado de lado.
- No recolhimento, a esteira que a frente da isca deixa para a cauda.
- A força da água na queda: para a isca que afunda, o ângulo vale para ela parada.
- Ar preso e água que entra no corpo.
- Variação de peso dentro do corpo: o material conta como espalhado por igual.
- Olho de peixe: a visibilidade é a de uma câmera a 10 cm, e cada rio muda com a época.
- Garateia fora da água: quando a isca boia, as peças contam como submersas.

## Precisão

| Conferência | Resultado |
|---|---|
| Volume de esfera e elipsoide contra a fórmula exata | erro de até 0,5% |
| Ângulo de um caso com resposta conhecida (esfera com chumbo fora do centro) | erro de até 0,3° |
| Ângulo com malha mais fina | muda até 0,5° |
| STL | fechado, e com o volume esperado das duas metades |
| STL fatiado em camadas de 0,2 mm | os exemplos saem sem precisar de suporte |
| Arrasto de uma isca com barbela, contra o [valor publicado](https://www.kurims.kyoto-u.ac.jp/~kyodo/kokyuroku/contents/pdf/1940-11.pdf) | dentro de 15% de 0,065 N |
| Fundura dessa isca, contra a [faixa do fabricante](https://www.rapala.com/us_en/countdown) (2,7 a 3,9 m) | 2,5 a 3 m |
| Ritmo do balanço, contra o ensaio em tanque | erro de até 20%; 35% nas puxadas lentas |
| Nado de 60 iscas sorteadas, na puxada mais rápida | em nenhuma a conta estoura |

Volume, ângulo, STL fechado e nado são conferidos por testes automáticos; as camadas, com a biblioteca de corte. São todas conferências de cálculo: nenhum número aqui vem de medição com isca impressa na água. As três linhas da barbela usam medições publicadas por outras pessoas, com iscas de fábrica.

## Decisões técnicas
- **Tudo no navegador.** Sem servidor, não há espera de rede nem dado de ninguém para guardar.
- **Física fora da tela.** A conta roda num Web Worker, uma por vez: enquanto uma roda, só o pedido mais novo espera. Por isso, arrastar não trava nem mostra resultado velho.
- **React só nos controles.** A cena 3D tem o próprio laço de desenho, que para quando a isca assenta.
- **Pintura calculada na placa de vídeo.** Escamas, listras e brilho saem de um shader, sem imagem para baixar nem borrar.
- **Corte 3D sob demanda.** A biblioteca [Manifold](https://github.com/elalish/manifold), em WebAssembly, só é baixada quando alguém abre o painel de impressão.
- **Nada de fora é confiável.** Link, arquivo e memória do navegador passam pela mesma conferência: ou entram inteiros, ou nada muda.

### Fluidez medida
Arrastando o comprimento por 10 segundos em 1366 × 768, num notebook com placa de vídeo integrada (Intel UHD):

| | Mediana | 95% até |
|---|---|---|
| Trabalho da tela por mexida | 2,4 ms | 3,7 ms |
| Tempo entre quadros | 16,7 ms | 16,8 ms |
| Da mexida ao resultado | 13,0 ms | 22,7 ms |

Com a isca articulada nadando ao mesmo tempo, o trabalho por mexida fica em 5,1 ms (95% até 7,3 ms) e o resultado chega em 24 ms, sem perder quadros. À noite, com a lanterna seguindo o mouse, também não.

O STL de 2 MB sai em cerca de 0,4 s, com o programa servido do próprio computador.

## Rodar
Precisa de Node 26.

```bash
npm install
npm run dev
```

Depois, abra `http://localhost:5188`.

| Comando | Para quê |
|---|---|
| `npm test` | Testes da física, da forma, do STL e do formato do arquivo |
| `npm run e2e` | Testes da tela, no Microsoft Edge já instalado |
| `npm run build` | Confere os tipos e gera a versão final em `dist/` |
| `npm run medir` | Mede o tempo do cálculo |
| `npm run medir:tela` | Mede a fluidez (com `-- recolhendo`, enquanto a isca nada); antes, rode `npm run build` e `npm run preview` |

## Onde está cada coisa

| Pasta | Faz | Não sabe de |
|---|---|---|
| [`src/forma`](src/forma) | Transforma medidas em malha 3D e em barbela | física e tela |
| [`src/fisica`](src/fisica) | Volume, peso, posição de repouso, nado e mergulho | tela |
| [`src/exportar`](src/exportar) | Corta as metades e gera o STL | tela |
| [`src/projeto`](src/projeto) | Formato do arquivo, conferência e link | cálculo da física |
| [`src/tela`](src/tela) | Controles, cena 3D e textos | contas |

A função principal é `simular`, em [`src/simular.ts`](src/simular.ts), e há quatro iscas prontas em [`src/exemplos.ts`](src/exemplos.ts).

```mermaid
flowchart LR
  UI["src/tela (React + corte SVG)"] --> Workers["Web Workers"]
  UI --> Cena["Three.js (shader procedural)"]
  Workers --> Sim["src/simular.ts"]
  Sim --> Forma["src/forma (malha 3D)"]
  Sim --> Fisica["src/fisica (equilíbrio e nado)"]
  UI --> Projeto["src/projeto (validação e link)"]
  Workers --> Export["src/exportar (Manifold WASM -> STL)"]
```

## Licença
[MIT](LICENSE)
