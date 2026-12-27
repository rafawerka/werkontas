# werkontas

Dinheiro, tarefas e rotina num lugar só (um único usuário), em português, mobile-first e instalável como PWA.

- Next.js (App Router) + TypeScript + Tailwind
- Postgres (Neon ou Supabase) com Drizzle ORM
- Login por senha única (variável de ambiente) com cookie de sessão assinado
- Open Finance via Pluggy (conector MeuPluggy), com sincronização diária pelo Vercel Cron
- Importação de CSV/OFX como alternativa

## Telas

| Tela | O que tem |
| --- | --- |
| Hoje | Compromissos, tarefas e hábitos do dia, quanto dá para gastar por dia, contas dos próximos 7 dias e anotação rápida de tarefa ou gasto |
| Dinheiro: Resumo | Saldo do mês, receitas, despesas, saldo por conta, dinheiro guardado (cofrinhos), gastos por categoria, navegação entre meses |
| Dinheiro: Lançamentos | Lista do mês por dia, busca em todos os meses por nome, categoria e conta; compras parceladas (até 24x) |
| Dinheiro: Fatura | Fatura aberta e fechada do cartão, dias de fechamento e vencimento, limite, compras da fatura e aviso diário no celular |
| Dinheiro: Fixas | Contas e receitas que se repetem todo mês; lançadas sozinhas no vencimento ou marcadas à mão |
| Dinheiro: Orçamento | Limite mensal por categoria com barra (amarela acima de 80%, vermelha acima de 100%) |
| Dinheiro: Metas | Quanto falta juntar e quanto guardar por mês até o prazo |
| Dinheiro: Análise | Receitas e despesas dos últimos 6 meses, comparação com o mês anterior e parcelas futuras |
| Dinheiro: Categorizar | Lançamento rápido por texto ("gastei 50 com comida"), gastos agrupados por recebedor e regras automáticas |
| Dinheiro: Contas | Renomear contas, conectar banco, importar CSV/OFX, criar categorias, baixar planilha CSV, sair |
| Tarefas | Atrasadas, hoje, próximas e sem data; com repetição, detalhes e prioridade |
| Agenda | Calendário do mês com compromissos, tarefas com data e contas fixas |
| Mais | Hábitos (com sequência), listas (mercado etc.), notas e atalho para contas |

## Rodando localmente

Requer Node.js 20.12 ou mais novo.

```bash
npm install
cp .env.example .env.local   # no Windows: copy .env.example .env.local
```

Preencha em `.env.local` pelo menos `APP_PASSWORD` e `SESSION_SECRET`. Para gerar o segredo:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Se `DATABASE_URL` ficar vazio, o app usa um Postgres embutido (PGlite) na pasta `.pglite`. Crie as tabelas e suba o servidor:

```bash
npm run db:push
npm run dev
```

Abra http://localhost:3000. As contas "Mercado Pago (débito)" e "Nubank (crédito)" são criadas no primeiro acesso.

Testes (formatação de valores, repetições, parcelas, mapeamento da Pluggy e importação):

```bash
npm test
```

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
| --- | --- | --- |
| `APP_PASSWORD` | sim | Senha para entrar. Trocar a senha encerra as sessões abertas. |
| `SESSION_SECRET` | sim | Segredo aleatório (mínimo 16 caracteres) para assinar o cookie. |
| `DATABASE_URL` | sim na Vercel | URL do Postgres (use a URL com pooler). |
| `PLUGGY_CLIENT_ID` | para Open Finance | Client ID da Pluggy. Só no servidor. |
| `PLUGGY_CLIENT_SECRET` | para Open Finance | Client Secret da Pluggy. Só no servidor. |
| `PLUGGY_CONNECTOR_ID` | não | Id do conector MeuPluggy. Se vazio, é buscado pelo nome. |
| `NEXT_PUBLIC_PLUGGY_SANDBOX` | não | `true` para mostrar conectores de teste no widget. |
| `CRON_SECRET` | para o cron | Segredo que a Vercel envia ao chamar `/api/cron/sync`. |

## Configuração em produção

### 1. Banco de dados (escolha um)

**Neon:** crie um projeto em https://neon.tech, abra "Connection Details", marque "Pooled connection" e copie a URL (`postgresql://...-pooler...neon.tech/neondb?sslmode=require`).

**Supabase:** crie um projeto em https://supabase.com, vá em "Connect" e copie a URL do "Transaction pooler" (porta 6543).

A URL vai em `DATABASE_URL`. As tabelas são criadas automaticamente no deploy (o script `vercel-build` roda `drizzle-kit push` antes do build).

### 2. Pluggy (Open Finance)

Segue o guia oficial de uso pessoal: https://docs.pluggy.ai/en/docs/guides/meu-pluggy-personal-use

1. Crie sua conta em https://meu.pluggy.ai e conecte o Mercado Pago e o Nubank. Cada banco pede a autorização do Open Finance no app do próprio banco.
2. Em "Acesso à API", ative o acesso e escolha as conexões que o app pode ler.
3. Copie o Client ID e o Client Secret para `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET`.
4. Reinicie o app (ou refaça o deploy) e, em Dinheiro > Contas, cole o itemId de cada banco em "Conectar pelo itemId".
5. Em Dinheiro > Fatura, confira os dias de fechamento e vencimento do cartão.
6. A primeira sincronização busca os últimos 12 meses. Depois, o cron diário e o botão "Sincronizar agora" buscam os 15 dias anteriores à última sincronização, sem duplicar nada (o id da transação da Pluggy é único no banco).

O que vem de cada banco:
- **Fatura:** o Open Finance manda as faturas fechadas, o vencimento e o limite, mas não o dia do fechamento. O app sugere 7 dias antes do vencimento, e o dia pode ser corrigido na tela Fatura. A fatura aberta é a soma das compras desde o último fechamento.
- **Cofrinhos:** vêm separados do saldo da conta, no campo `bankData.reservedBalances`, que a Pluggy não documenta. Se o banco não mandar esse campo, eles não aparecem. Guardar ou retirar dinheiro do cofrinho não conta como gasto nem receita.
- **Lançamentos já anotados à mão:** se o banco trouxer um com mesmo valor e conta, com até 2 dias de diferença, o app liga os dois em vez de duplicar.

Limites do MeuPluggy, segundo a documentação:
- Gratuito para uso pessoal, até 5 conexões, sem uso comercial. Não expira com o trial de 15 dias do dashboard.
- A Pluggy atualiza os dados a cada 24 horas. Não é possível forçar uma atualização; o "Sincronizar agora" só traz o que a Pluggy já recebeu.
- A autorização vale 1 ano. Depois disso a conexão mostra "Reconectar": conecte o MeuPluggy de novo e remova a conexão antiga.
- Categoria e estabelecimento (merchant) da Pluggy são de planos pagos, então podem vir vazios. O app categoriza pela descrição e pelas suas regras.

### 3. Vercel

1. Suba o projeto para um repositório no GitHub e importe em https://vercel.com/new.
2. Em Settings > Environment Variables, cadastre todas as variáveis da tabela acima.
3. Faça o deploy. O `vercel.json` registra dois crons diários: 7h (Brasília) para sincronizar os bancos e 8h para mandar o aviso no celular. No plano gratuito, a Vercel pode atrasar até uma hora.
4. No celular, abra o site e use "Adicionar à tela inicial" para instalar o app. Depois, em Dinheiro > Fatura, toque em "Ligar aviso neste aparelho". No iPhone, o aviso só funciona com o app instalado na tela de início.

## Como os lançamentos são interpretados

- Conta corrente: valor negativo é despesa, positivo é receita.
- Cartão de crédito: compras são despesas. Estornos entram como receita na conta do cartão, e por isso a fatura mostrada é gastos menos estornos.
- Pagamentos de fatura são ignorados nos dois lados (conta corrente e cartão) para o gasto não ser contado duas vezes. Por isso o saldo da conta de débito no app não desconta o pagamento da fatura.
- Cada lançamento guarda o recebedor (ou pagador): CPF/CNPJ quando a Pluggy informa (Pix e estabelecimentos), senão o nome limpo da descrição ("PIX ENVIADO - JOAO DA SILVA" vira "joao da silva").
- A categoria segue esta ordem: regra do recebedor (criada na aba Categorizar ou ao editar um lançamento com "Sempre usar"), palavras-chave da descrição (`src/lib/categorize.ts`), categoria sugerida pela Pluggy, e por fim "Outros".
- Criar uma regra também move os lançamentos anteriores daquele recebedor. Edições não são sobrescritas pelas próximas sincronizações.
- Na importação de arquivo, o CSV de fatura de cartão costuma trazer compras como valores positivos. A opção "Valores positivos são despesas" já vem marcada quando a conta de destino é de crédito.
- Arquivos importados e transações da Pluggy usam chaves diferentes. Se você importar um arquivo do mesmo período que já foi sincronizado, os lançamentos vão aparecer duplicados.

## Estrutura

```
src/app/(app)/          telas (início, lançamentos, orçamento, contas)
src/app/actions.ts      server actions (todas validam sessão e dados com zod)
src/app/api/cron/sync   rota do Vercel Cron
src/lib/money.ts        formatação e leitura de valores (centavos)
src/lib/pluggy/         cliente da API, mapeamento e sincronização
src/lib/import/         leitura de CSV/OFX e mapeamento
src/lib/db/schema.ts    tabelas
src/proxy.ts            exige login em todas as páginas
tests/                  testes (vitest)
```
