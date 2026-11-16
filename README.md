# werkontas

Controle financeiro pessoal (um único usuário), em português, mobile-first e instalável como PWA.

- Next.js (App Router) + TypeScript + Tailwind
- Postgres (Neon ou Supabase) com Drizzle ORM
- Login por senha única (variável de ambiente) com cookie de sessão assinado
- Open Finance via Pluggy (conector MeuPluggy), com sincronização diária pelo Vercel Cron
- Importação de CSV/OFX como alternativa

## Telas

| Tela | O que tem |
| --- | --- |
| Início | Saldo do mês, receitas, despesas, resumo por conta, gastos por categoria, navegação entre meses |
| Lançamentos | Lista do mês agrupada por dia; tocar edita, ícone de lixeira exclui (com confirmação); botão "+" cria |
| Categorizar | Lançamento rápido por texto ("gastei 50 com comida"), gastos agrupados por recebedor e regras automáticas |
| Orçamento | Limite mensal por categoria com barra (amarela acima de 80%, vermelha acima de 100%) |
| Contas | Renomear contas, conectar banco, sincronizar agora, importar CSV/OFX, sair |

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

Testes (formatação de valores, mapeamento da Pluggy e importação):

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
2. Entre em https://dashboard.pluggy.ai com a mesma conta e crie uma aplicação. Em Customization > Connectors (grupo Personal), confirme que o MeuPluggy está ativado.
3. Na página Applications, copie o Client ID. Gere o Client Secret com "Generate new secret": ele só aparece uma vez.
4. Coloque os dois em `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET`.
5. No app, em Contas, toque em "Conectar banco" e escolha MeuPluggy. Cada banco conectado vira uma conexão.
   Se o widget não abrir, use a opção "Conectar pelo itemId": no dashboard, abra Applications > sua aplicação > Demo, conecte o MeuPluggy e copie o itemId de cada banco em Connected Items.
6. A primeira sincronização busca os últimos 12 meses. Depois, o cron diário e o botão "Sincronizar agora" buscam os 15 dias anteriores à última sincronização, sem duplicar nada (o id da transação da Pluggy é único no banco).

Limites do MeuPluggy, segundo a documentação:
- Gratuito para uso pessoal, até 5 conexões, sem uso comercial. Não expira com o trial de 15 dias do dashboard.
- A Pluggy atualiza os dados a cada 24 horas. Não é possível forçar uma atualização; o "Sincronizar agora" só traz o que a Pluggy já recebeu.
- A autorização vale 1 ano. Depois disso a conexão mostra "Reconectar": conecte o MeuPluggy de novo e remova a conexão antiga.
- Categoria e estabelecimento (merchant) da Pluggy são de planos pagos, então podem vir vazios. O app categoriza pela descrição e pelas suas regras.

### 3. Vercel

1. Suba o projeto para um repositório no GitHub e importe em https://vercel.com/new.
2. Em Settings > Environment Variables, cadastre todas as variáveis da tabela acima.
3. Faça o deploy. O `vercel.json` registra um cron diário (`0 10 * * *`, ou seja, 7h no horário de Brasília) para `/api/cron/sync`.
4. No celular, abra o site e use "Adicionar à tela inicial" para instalar o app.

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
