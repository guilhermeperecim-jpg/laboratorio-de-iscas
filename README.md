# Laboratório de Iscas

Projete uma isca artificial e descubra, antes de imprimir, se ela **boia, afunda ou fica suspensa**, e em que ângulo para na água.

> **Em construção.** A física, a tela e o arquivo para impressão estão prontos. Nenhuma isca foi impressa ainda, e o cálculo não foi comparado com uma isca de verdade.

## O que já funciona
- Isca em 3D na água, que balança e assenta na posição calculada. Dá para girar e ver os chumbos por dentro.
- Corte lateral em que se puxam o contorno e as peças, com mouse, toque ou teclado.
- Três iscas de exemplo, três pinturas, desfazer e refazer, português e inglês, computador e celular.
- A isca fica guardada no navegador, cabe inteira num link e pode ser baixada e aberta como `.json`. Não há servidor.
- STL com as duas metades deitadas, com as cavidades dos chumbos e os furos dos pitões. Se a parede ficar com menos de 1,2 mm, o programa não gera o arquivo e aponta a peça.
- Corpo da isca a partir de poucas medidas, virando uma malha 3D fechada.
- Chumbos internos, garateias, argolas e pesos livres.
- Água doce e salgada.
- Posição de repouso, para frente e para os lados. Se a isca gira livre ou não tem posição definida, o programa diz isso.
- Medida errada, chumbo saindo do corpo ou pesos encostados viram um erro com motivo.

## O que o cálculo ignora
- Nado, linha, correnteza e barbela.
- A força da água na queda: para isca que afunda, o ângulo vale para ela parada.
- Ar preso e água que entra no corpo.
- Variação de peso dentro do corpo: o material conta como espalhado por igual.
- Garateia fora da água: quando a isca boia, as peças contam sempre como submersas.

## Rodar
Precisa de Node 26.

```powershell
npm install
npm run dev
```

| Comando | Para quê |
|---|---|
| `npm run dev` | Abre a tela em `http://localhost:5188` |
| `npm test` | Testes da física, da forma e do movimento |
| `npm run e2e` | Testes da tela, no Edge já instalado |
| `npm run check` | Confere os tipos |
| `npm run medir` | Mede a precisão e o tempo do cálculo |
| `npm run medir:tela` | Mede a fluidez; antes, rode `npm run build` e `npm run preview` |

## Fluidez medida
Arrastando o comprimento por 10 segundos, em 1366 × 768, num notebook com placa de vídeo integrada (Intel UHD):

| | Mediana | 95% até | Meta |
|---|---|---|---|
| Trabalho da tela por mexida | 2,5 ms | 4,0 ms | 8 ms |
| Tempo entre quadros | 16,7 ms | 16,8 ms | 17 ms |
| Da mexida ao resultado | 14,2 ms | 27,1 ms | 50 ms |

A física roda num Web Worker, e as cores e escamas são calculadas na placa de vídeo.

## Impressão 3D
O corte usa a biblioteca [Manifold](https://github.com/elalish/manifold), que só é baixada quando alguém pede o STL. Da primeira vez, o arquivo de 2 MB sai em cerca de 0,4 s no mesmo notebook, com o programa servido do próprio computador.

Folga das cavidades: 0,3 mm no diâmetro. Furo do pitão: 1,2 mm de diâmetro e 8 mm de fundo.

## Código
Exemplo de uso em [`src/exemplos.ts`](src/exemplos.ts); a função principal é `simular`, em [`src/simular.ts`](src/simular.ts).

## Documentos
- [Desenho do projeto](docs/desenho.md)
- [Plano da etapa 1](docs/plano-etapa-1.md)
- [Plano da etapa 2](docs/plano-etapa-2.md)
- [Plano da etapa 3](docs/plano-etapa-3.md)
