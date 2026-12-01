# CONTEXTO E OBJETIVO
Atue como um Arquiteto de Software Sênior colaborando com um Engenheiro Civil para criar uma aplicação web interativa completa: um **Simulador de Compra de Ingressos em um Estádio com Engenharia de Arquibancadas**.

O objetivo é transformar esta ideia em um produto digital funcional, visualmente impactante e tecnicamente realista, utilizando apenas **HTML5, CSS3 e JavaScript puro (Vanilla JS)**, sem frameworks pesados ou etapa de build complexa.

# DIRETRIZES DE EXECUÇÃO (FLUXO ORQUESTRADO)
Execute o projeto em 3 fases sequenciais. Não pule etapas:
1. **Fase 1 - Arquitetura e Estrutura:** Crie a estrutura de arquivos (`index.html`, `style.css`, `app.js`, `stadiumData.js`) e defina o modelo de dados do estádio (anéis/setores, fileiras, assentos, preços, acessibilidade e parâmetros técnicos de engenharia).
2. **Fase 2 - Planta do Estádio e Interface:** Construa o layout com estética de plataforma esportiva moderna + painel técnico (dark mode elegante, alto contraste) e a planta interativa do estádio em SVG (campo central + setores clicáveis + zoom para mapa de assentos).
3. **Fase 3 - Experiência de Compra e Camada de Engenharia Civil:** Implemente a seleção de assentos, carrinho com resumo dinâmico, prévia de visibilidade (isóptica) e o modo "Raio-X de Engenharia" (lotação e tempo estimado de evacuação por setor).

# REQUISITOS FUNCIONAIS DO PRODUTO

## 1. Mapa Interativo do Estádio (2 Níveis de Navegação)
- **Nível 1 (Visão Geral do Estádio):** Representação em SVG do campo de futebol cercado por setores distintos (ex.: *Norte Popular*, *Sul Visitante*, *Leste Inferior*, *Oeste VIP / Camarotes*), cada um com cor, faixa de preço e taxa de ocupação atual.
- **Nível 2 (Mapa de Assentos do Setor):** Ao clicar em um setor, abra a grade interativa de fileiras e cadeiras com estados visuais claros:
  - **Disponível** (verde/ciano)
  - **Selecionado** (âmbar/destaque)
  - **Ocupado** (cinza escuro)
  - **Acessível / PCD** (azul com ícone)
- **Zoom e Navegação:** Botão simples para voltar à visão geral do estádio mantendo os assentos já selecionados no carrinho.

## 2. Camada de Engenharia Civil (Diferencial Técnico)
Integre dados reais de engenharia de arenas diretamente na experiência do usuário:
- **Simulador de Isóptica (Visão do Assento):** Ao passar o mouse ou selecionar um assento, exiba um mini-indicador técnico com **distância estimada até o centro do campo (m)**, **ângulo de visão/inclinação da arquibancada** e classificação de visibilidade (*Ótima, Boa, Obstrução parcial*).
- **Painel "Raio-X Estrutural e Fluxo" (Toggle opcional):** Um botão que alterna a visualização para mostrar:
  - Capacidade máxima vs. ocupação atual por setor.
  - **Tempo estimado de evacuação (min)** do setor com base na largura dos acessos/escadas (vomitórios) e número de torcedores alocados.
  - Alerta visual se um setor ultrapassar 90% da capacidade (indicador de alta densidade).

## 3. Fluxo de Compra e Resumo do Pedido
- **Painel Lateral (Carrinho):** Lista todos os assentos selecionados (Setor, Fileira, Assento, Tipo: Inteira / Meia-entrada / PCD) com opção de remover individualmente.
- **Precificação Dinâmica:** Permite alternar entre *Inteira* e *Meia-entrada (50%)* por ingresso, calculando automaticamente subtotal, taxa de conveniência e total.
- **Checkout Simulado:** Botão "Finalizar Compra" que abre um modal com **Ingresso Digital (QR Code simulado em SVG)** contendo resumo completo, portão de acesso recomendado e setor. Após confirmar, os assentos comprados passam imediatamente para o estado **Ocupado** no mapa.

# REQUISITOS DE DESIGN E UX
- **Visual:** Estilo *Arena Tech / Matchday Premium* (fundo `#0b1120`, gramado em verde estilizado `#15803d` com marcações sutis, cards translúcidos, tipografia limpa e badges claros para preços e status).
- **Responsividade:** Layout em CSS Grid fluido para desktop (1280px+) com o mapa do estádio em destaque à esquerda e o resumo da compra fixo à direita.
- **Zero dependências quebradas:** Use apenas SVG inline ou ícones via CDN (Lucide), sem exigir `npm install`.

# CRITÉRIOS DE VALIDAÇÃO
Antes de finalizar, verifique:
- A aplicação abre diretamente no navegador sem erros no console.
- É possível navegar entre pelo menos 4 setores diferentes, selecionar múltiplos assentos, alternar inteira/meia e concluir a compra.
- Os indicadores de Engenharia Civil (isóptica do assento + tempo de evacuação no modo Raio-X) atualizam dinamicamente conforme os ingressos são vendidos.