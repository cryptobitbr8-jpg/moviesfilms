# Steady Brasil — MVP inicial

Este pacote contém o código-fonte de uma primeira versão funcional de interface com autenticação Supabase, tarefas, carteira baseada em livro-razão, pedido de saque e área administrativa protegida por função.

## O que está incluído
- Interface responsiva roxa/azul.
- Cadastro e login por e-mail/senha via Supabase Auth.
- Perfil participante/administrador.
- Campanhas e tarefas em rascunho, com listagem de tarefas ativas.
- Função de banco de dados para concluir tarefa uma única vez e creditar recompensa dentro do orçamento da campanha.
- Livro-razão de transações.
- Pedido de saque com mínimo de R$ 10 e reserva do saldo.
- Área administrativa para usuários com role `admin`.

## O que NÃO está pronto
- Não há integração Pix real, recebimento de depósitos, transferências ou webhook de pagamento.
- Não existe verificação automática de visualização de vídeo.
- A área administrativa ainda não possui fluxo completo de revisão/pagamento de saques nem gestão completa de campanha/tarefa.
- Não há análise jurídica, fiscal, antifraude ou auditoria externa.
- Não use com dinheiro real nem anuncie rendimentos garantidos nesta etapa.

## Requisitos
- Node.js 20 ou superior
- Conta Supabase

## Instalação local
1. Instale Node.js: https://nodejs.org/
2. Descompacte este projeto.
3. Abra um terminal dentro da pasta do projeto.
4. Execute `npm install`.
5. No Supabase, crie um projeto.
6. Abra SQL Editor e execute todo o conteúdo de `supabase/schema.sql`.
7. Copie `.env.example` para `.env`.
8. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os dados do painel Supabase (Project Settings > API).
9. Execute `npm run dev` e abra o endereço local indicado no terminal.

## Tornar-se administrador
1. Crie sua conta pelo próprio site.
2. No Supabase, abra Authentication > Users e copie seu UUID.
3. No SQL Editor, execute:
   `update public.profiles set role='admin' where id='SEU-UUID-AQUI';`
4. Saia e entre novamente no site.

## Publicação
Depois de testar localmente, conecte o repositório GitHub à Vercel e configure as mesmas variáveis de ambiente no painel da Vercel. O domínio pode ser conectado depois.

## Segurança
- Nunca coloque `service_role` do Supabase no frontend.
- Nunca envie senha, token, código SMS ou credenciais bancárias por chat.
- A chave `anon/public` é apropriada para frontend somente com RLS corretamente configurado.
- Antes de operar, solicite revisão técnica de segurança do SQL, regras de saldo e fluxo de saques.
- Receber Pix e pagar Pix são operações distintas. A integração de payout exige credenciais e elegibilidade específicas do provedor, webhooks e conciliação.
