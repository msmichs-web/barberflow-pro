# Reestruturação Metas + Dashboard + Equipe

Compatibilidade total. Schema, RLS, triggers, automações e cálculos financeiros preservados. Tudo é trabalho de frontend (mais 1 ajuste de menu).

---

## Mudanças de navegação

- **Remover** o item "Ranking" do menu (sidebar desktop + bottom nav mobile).
- Manter `/ranking` como rota **legada** (acessível via URL, mas escondida) para não quebrar deep-links existentes — sem mudanças na página.
- Bottom nav mobile vira: **Home · Metas · Caixa · Carteira** (4 abas grandes, alvos de toque generosos).
- Sidebar desktop reorganiza para: Home, Metas, Caixa, Carteira, Equipe, Perfil, Tipos de Meta, Empresa.

---

## Nova área de Metas (`/goals`)

A página vira o **painel central de desempenho**. Layout em 3 blocos verticais, mobile-first:

### 1. Cards superiores (KPIs do mês)
Grid 2 colunas no mobile, 4 no desktop:
- Faturamento total · Meta total · % atingido · Valor restante
- Lucro líquido · Ticket médio
Animação sutil de contagem nos números. Cores semânticas (verde acima da meta, âmbar próximo, cinza começo).

### 2. Gráfico principal de evolução
Componente novo `GoalsEvolutionChart`:
- Toggle Diário / Semanal / Mensal (chips grandes)
- Área chart (`recharts`) com:
  - linha de faturamento real
  - linha pontilhada de "ritmo necessário" para bater a meta
  - círculo de progresso lateral (% atingido)
- Atualiza em realtime via subscription Supabase em `transactions`.

### 3. Ranking integrado da equipe (substitui a página Ranking)
Componente novo `TeamRankingList`:
- Cards horizontais grandes (lista vertical no mobile, grid 2-col no desktop ≥ md).
- Cada card mostra:
  - posição (1º, 2º, 3º com medalha)
  - avatar colorido + nome
  - faturamento do mês · % da meta
  - barra de progresso colorida
  - atendimentos no mês · evolução vs semana anterior (▲/▼)
- Tap no card abre o detalhe daquele profissional (modal ou expansão) mostrando metas dele.
- Ordenado por % da meta atingida (com faturamento como tiebreaker).

### Remover/simplificar
- Tirar as "ScopeChips" pequenas atuais (Empresa + barbeiros) — substituídas pelo seletor de escopo via tap no card do ranking.
- Esconder o bloco "Salário detalhado" atrás de um botão sutil (mantém função, reduz poluição).
- Mover Campanhas para um expansível compacto no rodapé.

---

## Cadastro de meta simplificado

Reescrever `goal-modal.tsx` como wizard de 3 passos com indicador de progresso:

**Passo 1 — Escopo**
2 cards grandes lado-a-lado: 🏢 Empresa · 👤 Profissional (lista de avatares para escolher).

**Passo 2 — Valor + período**
- Input grande de valor (BRL formatado on-type)
- Toggle de período em chips grandes: Diária · Semanal · Mensal
- Métrica (Faturamento padrão pré-selecionado; outros expansíveis "+ Avançado")

**Passo 3 — Confirmar**
- Resumo visual: "R$ X / mês para [escopo]"
- Botão grande "Criar meta"

Insere uma linha em `goals` (schema atual, sem mudanças). Trigger existente já atualiza progresso conforme `transactions` chegam.

---

## Dashboard / Home

Adições visuais (sem remover nada que já funciona):

**Bloco novo "Destaques do dia"** acima dos atalhos:
- 🏆 Top do dia (avatar + nome + faturamento)
- 👑 Top do mês
- 📊 Progresso da equipe (% médio das metas ativas)
- 🎯 Meta geral da empresa

Card horizontal compacto, scroll horizontal no mobile (snap), grid no desktop.

**Mini-gráfico** dos últimos 7 dias já existe — mantém.

**Atualizar atalho "Ranking"** para apontar para `/goals` em vez de `/ranking` (ranking agora vive lá).

---

## Mobile-first

- Bottom nav com 4 alvos de toque grandes (mín. 44×44px).
- Listas e cards com `space-y-3` mínimo, padding generoso.
- Scroll horizontal com `snap-x snap-mandatory` nos blocos de destaques e chips.
- Tipografia: títulos grandes (text-2xl/3xl), corpo confortável (text-sm), números tabulares.
- Remover abas pequenas — substituir por chips com `min-h-11`.

---

## Arquivos tocados

**Modificados:**
- `src/routes/_authenticated.tsx` — remover Ranking do menu.
- `src/routes/_authenticated/dashboard.tsx` — bloco "Destaques do dia"; atalho ranking → /goals.
- `src/routes/_authenticated/goals.tsx` — nova arquitetura (KPIs → gráfico → ranking).
- `src/routes/_authenticated/-goals/goal-modal.tsx` — wizard 3 passos.

**Criados:**
- `src/components/team-ranking-list.tsx` — ranking integrado.
- `src/components/goals-evolution-chart.tsx` — gráfico de evolução.
- `src/components/daily-highlights.tsx` — bloco "Destaques do dia" do dashboard.

**Não alterados:**
- `src/routes/_authenticated/ranking.tsx` — rota legada, mantém funcionando.
- Schema do banco, RLS, triggers, RPCs.

---

## Compatibilidade

- Nenhuma migration.
- Nenhuma policy alterada.
- Cálculos de comissão, metas, XP, conquistas continuam pelos triggers atuais.
- Realtime: as subscriptions novas seguem o padrão atual (canal por shop, filtro `barbershop_id`).
- Profissional não-gestor: vê só os dados dele (filtro já aplicado nas queries).

---

## Ordem de execução

1. Componentes novos (`team-ranking-list`, `goals-evolution-chart`, `daily-highlights`).
2. Refatorar `goals.tsx` usando os novos componentes.
3. Reescrever `goal-modal.tsx` como wizard.
4. Atualizar Home com bloco de destaques + atalho.
5. Remover Ranking do menu.
6. QA rápido: criar meta, lançar venda na Home, ver ranking atualizar, ver % subir no gráfico.
