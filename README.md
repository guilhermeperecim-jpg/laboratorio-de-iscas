# Laboratório de Iscas

Projete uma isca artificial e descubra, antes de imprimir, se ela **boia, afunda ou fica suspensa**, e em que ângulo para na água.

> **Em construção.** A etapa 1 (física e forma) está pronta. Ainda não há tela, e o cálculo ainda não foi comparado com uma isca de verdade.

## O que já funciona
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
npm test
npm run check
npm run medir
```

Exemplo de uso em [`src/exemplos.ts`](src/exemplos.ts); a função principal é `simular`, em [`src/simular.ts`](src/simular.ts).

## Documentos
- [Desenho do projeto](docs/desenho.md)
- [Plano da etapa 1](docs/plano-etapa-1.md)
