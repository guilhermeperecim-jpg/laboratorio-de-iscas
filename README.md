# Laboratório de Iscas

[![Testes](https://github.com/guilhermeperecim-jpg/laboratorio-de-iscas/actions/workflows/testes.yml/badge.svg)](https://github.com/guilhermeperecim-jpg/laboratorio-de-iscas/actions/workflows/testes.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-20232a?style=flat-square&logo=react)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=three.js)](https://threejs.org/)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue?style=flat-square)](LICENSE)

Projete uma isca de pesca no navegador e descubra, antes de imprimir em 3D, se ela **boia, afunda ou fica suspensa**, e em que ângulo para na água.

![Arrastando o chumbo no corte, a isca muda de ângulo; depois, outras águas e a lanterna à noite](docs/imagens/demonstracao.webp)

> **In English:** design a fishing lure in the browser and find out, before 3D printing it, whether it floats, sinks or suspends, and at what angle it comes to rest. The app itself is available in English and Portuguese.

## Por que existe
Quem faz a própria isca costuma acertar o chumbo por tentativa: imprime, cola, põe na água, vê que ficou torta e começa de novo. Aqui, mexer 1 mm no chumbo mostra na hora o que muda.

## O que faz
- **Isca em 3D na água**, que balança e assenta na posição calculada. Dá para girar e ver os chumbos por dentro.
- **Cinco cores de água, de dia e de noite:** limpa, verde, cor de chá, barrenta e azul. À noite, a lanterna segue o mouse.
- **Quatro acabamentos:** fosca, com verniz, cromada e holográfica, que reflete a luz escama por escama.
- **Corte lateral editável:** puxe o contorno, os chumbos, as garateias e as argolas com mouse, dedo ou teclado.
- **Resultado em palavras:** o estado, o ângulo, o peso e quantos gramas faltam ou sobram para ficar suspensa.
- **Arquivo para impressão 3D:** um STL com as duas metades, as cavidades dos chumbos e os furos dos pitões. Se a parede ficar fina demais, o programa não gera o arquivo e diz qual peça mudar.
- **Link com a isca dentro:** o projeto inteiro vai no endereço, sem servidor e sem conta. Também salva sozinho no navegador e em arquivo.
- Português e inglês, computador e celular, desfazer e refazer.

<table>
  <tr>
    <td width="70%"><img src="docs/imagens/stl.png" alt="STL com as duas metades da isca; embaixo, o lado do corte com a cavidade do chumbo e os furos"></td>
    <td width="30%"><img src="docs/imagens/celular.png" alt="Tela no tamanho de celular, com a isca suspensa"></td>
  </tr>
  <tr>
    <td align="center">O STL gerado: por fora e pelo lado do corte</td>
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

### Como a visibilidade é estimada
Cada água tem a sua transparência, medida em campo com o [disco de Secchi](https://pt.wikipedia.org/wiki/Disco_de_Secchi): a fundura em que ele some de vista. Dela sai quanto de cada cor atravessa 10 cm de água. À noite, a luz da lanterna faz esse caminho duas vezes e também acende a sujeira da água. A [barrenta](https://en.wikipedia.org/wiki/Whitewater_river_(river_type)) (40 cm) e a [limpa](https://en.wikipedia.org/wiki/Clearwater_river_(river_type)) (2,4 m) ficam dentro das faixas publicadas para rios da Amazônia; as outras três são estimativas.

### O que a conta ignora
- Nado, linha, correnteza e barbela.
- A força da água na queda: para a isca que afunda, o ângulo vale para ela parada.
- Ar preso e água que entra no corpo.
- Variação de peso dentro do corpo: o material conta como espalhado por igual.
- Olho de peixe: a visibilidade é a de uma câmera a 10 cm, e cada rio muda com a época.
- Garateia fora da água: quando a isca boia, as peças contam como submersas.

## O que já foi conferido, e o que não foi

| | |
|---|---|
| Volume de esfera e elipsoide contra a fórmula exata | erro de até 0,5% |
| Ângulo de um caso com resposta conhecida (esfera com chumbo fora do centro) | erro de até 0,3° |
| Ângulo com malha mais fina | muda até 0,5° |
| STL | fechado, e com o volume esperado das duas metades |
| **Isca impressa, na água** | **ainda não testada** |

As quatro primeiras linhas são testes automáticos. A última é o próximo passo: imprimir, pôr na água e publicar aqui o previsto e o medido, inclusive os erros.

## Decisões técnicas
- **Tudo no navegador.** Sem servidor, não há espera de rede nem dado de ninguém para guardar.
- **Física fora da tela.** A conta roda num Web Worker, uma por vez: enquanto uma roda, só o pedido mais novo espera. Por isso, arrastar não trava nem mostra resultado velho.
- **React só nos controles.** A cena 3D tem o próprio laço de desenho, que para quando a isca assenta.
- **Pintura calculada na placa de vídeo.** Escamas, listras e brilho saem de um shader, sem imagem para baixar nem borrar.
- **Corte 3D sob demanda.** A biblioteca [Manifold](https://github.com/elalish/manifold), em WebAssembly, só é baixada quando alguém pede o STL.
- **Nada de fora é confiável.** Link, arquivo e memória do navegador passam pela mesma conferência: ou entram inteiros, ou nada muda.

### Fluidez medida
Arrastando o comprimento por 10 segundos em 1366 × 768, num notebook com placa de vídeo integrada (Intel UHD):

| | Mediana | 95% até | Meta |
|---|---|---|---|
| Trabalho da tela por mexida | 2,4 ms | 3,7 ms | 8 ms |
| Tempo entre quadros | 16,7 ms | 16,8 ms | 17 ms |
| Da mexida ao resultado | 13,0 ms | 22,7 ms | 50 ms |

À noite, com a lanterna seguindo o mouse, a cena se mantém em 60 quadros por segundo.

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
| `npm run medir:tela` | Mede a fluidez; antes, rode `npm run build` e `npm run preview` |

## Onde está cada coisa

| Pasta | Faz | Não sabe de |
|---|---|---|
| [`src/forma`](src/forma) | Transforma medidas em malha 3D | física e tela |
| [`src/fisica`](src/fisica) | Volume, peso e posição de repouso | tela |
| [`src/exportar`](src/exportar) | Corta as metades e gera o STL | tela |
| [`src/projeto`](src/projeto) | Formato do arquivo, conferência e link | cálculo da física |
| [`src/tela`](src/tela) | Controles, cena 3D e textos | contas |

A função principal é `simular`, em [`src/simular.ts`](src/simular.ts), e há três iscas prontas em [`src/exemplos.ts`](src/exemplos.ts).

## Próximos passos
- [x] Física e forma
- [x] Tela 3D com corte editável
- [x] Salvar, link e STL
- [ ] Refinar o arquivo de impressão
- [ ] Imprimir, testar na água e publicar o previsto contra o medido
- [ ] Página no ar

## Licença
[MIT](LICENSE)
