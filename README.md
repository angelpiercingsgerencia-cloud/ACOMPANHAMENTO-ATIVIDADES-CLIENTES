# Clientes inativos

Painel para acompanhar clientes que pararam de comprar, ligado à API do Tiny / Olist ERP.

- Informativo diário de quem completou 30 dias sem comprar (o número de dias pode ser mudado).
- Filtro por data, vendedor, número de pedidos e marcação.
- Cartões de clientes com telefone, botão de WhatsApp, histórico de pedidos e marcação de chamada (amarelo = solicitada, verde = confirmada).
- Sincronização automática com o Tiny todo dia às 6h (horário de Brasília) e botão "Sincronizar agora".
- Acesso protegido por senha.

## Como funciona

```
Tiny (API v2) ──► /api/sync (todo dia + botão) ──► banco Postgres (Neon)
                                                        │
Navegador ◄── /api/dados (com senha) ◄─────────────────┘
```

| Pasta / arquivo | O que faz |
|---|---|
| `public/index.html` | O painel (a página que você abre) |
| `public/parser.js` | Cálculo de inatividade e junção de nomes iguais |
| `api/sync.js` | Busca pedidos e contatos no Tiny, aos poucos, e grava no banco |
| `api/dados.js` | Entrega pedidos, contatos e marcações para o painel |
| `api/marca.js` | Salva as marcações de chamada |
| `api/contatos.js` | Importa contatos de planilhas XLSX exportadas do Tiny |
| `api/login.js`, `api/logout.js` | Entrar e sair |
| `lib/` | Banco, login, API do Tiny e cruzamento de contatos |
| `vercel.json` | Agenda diária e tempo máximo da sincronização |

## Passo a passo para publicar

### 1. GitHub

1. Entre em github.com e clique em **New repository**.
2. Dê um nome, por exemplo `clientes-inativos`, e marque **Private**.
3. Na página do repositório, clique em **uploading an existing file**, arraste **todos os arquivos e pastas** deste projeto e clique em **Commit changes**.

### 2. Vercel

1. Em vercel.com, clique em **Add New… → Project** e importe o repositório `clientes-inativos`.
2. Não mude nada nas configurações de build e clique em **Deploy**.

### 3. Banco de dados

1. No projeto da Vercel, abra a aba **Storage → Create Database → Neon (Postgres)**.
2. Escolha o plano gratuito, crie e clique em **Connect** para ligar ao projeto.
3. Isso cria sozinho a variável `DATABASE_URL`. As tabelas são criadas na primeira vez que o sistema roda.

### 4. Variáveis secretas

Em **Settings → Environment Variables**, crie:

| Nome | Valor |
|---|---|
| `TINY_TOKEN` | O token da tela **Integração com API do ERP** no Tiny |
| `APP_PASSWORD` | A senha que você vai usar para entrar no painel |
| `CRON_SECRET` | Um texto longo qualquer, por exemplo 40 letras e números aleatórios |

Opcionais:

| Nome | Para que serve | Padrão |
|---|---|---|
| `SYNC_DESDE` | Data a partir da qual a primeira carga busca pedidos (AAAA-MM-DD) | `2026-01-01` |
| `TINY_PAUSA_MS` | Pausa entre chamadas à API do Tiny, em milissegundos | `1200` |

Depois de salvar, vá em **Deployments**, abra o último e clique em **Redeploy** para as variáveis valerem.

### 5. Primeira carga

1. Abra o endereço do projeto (algo como `clientes-inativos.vercel.app`) e entre com a senha.
2. Role até **Sincronização com o Tiny** e clique em **Sincronizar agora**.
3. A primeira carga busca o ano inteiro e leva alguns minutos. Deixe a página aberta. Se fechar no meio, é só clicar de novo que ela continua de onde parou.
4. Para completar celular e vendedor, abra **Importar contatos por planilha** e solte os arquivos de contatos exportados do Tiny.

A partir daí, a Vercel roda a sincronização sozinha todo dia às 6h.

### 6. Segurança do token

O token do Tiny dá acesso à conta da empresa. Se ele já foi mostrado ou enviado para alguém, gere um novo no Tiny e troque o valor de `TINY_TOKEN` na Vercel (e faça Redeploy).

## Observações

- A API v2 do Tiny devolve, na busca de pedidos, só o **nome** do cliente. Por isso o painel liga os pedidos aos contatos pelo nome e junta cadastros que têm o mesmo CPF/CNPJ.
- A busca de contatos da API não traz o campo celular. A importação da planilha de contatos completa esse dado e nunca apaga o que já existe.
- Se o Tiny avisar excesso de acessos, a sincronização faz uma pausa de 1 minuto e continua sozinha.
- **Refazer carga completa** (em Regras de cálculo) busca tudo de novo desde `SYNC_DESDE`, sem apagar as marcações.
