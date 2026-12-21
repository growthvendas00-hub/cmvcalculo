# Ativação do banco da StudioBurguer

## Estado verificado em 21/12/2026

Aplicação disponível em [cmvcalculo.vercel.app](https://cmvcalculo.vercel.app/). Banco dedicado `studio-burguer-prod`, criado na conta da StudioBurguer no Upstash, região São Paulo. Plano Free selecionado, sem cartão ou contratação de plano pago. A tela informa 250 MB, 500 mil comandos por mês e 10 GB de transferência. Conferir os limites no painel antes de aumentar o volume.

Persistência e TLS ativos. Eviction desativada para preservar os registros ao atingir capacidade. Limite gratuito continua exigindo monitoramento. Credenciais `STUDIO_REDIS_URL` e `STUDIO_REDIS_TOKEN` cadastradas como Sensitive na Vercel, somente em Production. Nenhuma credencial de produção foi atribuída a Preview ou Development. Conexões antigas permaneceram intactas e não são usadas pelo adaptador em produção.

O banco começou vazio. Não houve cópia da prévia, importação dos JSON legados, lançamento de saldo, preço, compra ou venda fictícia. Foi criado somente o gestor inicial, com senha aleatória entregue em arquivo privado fora do repositório. O cadastro da cozinha cabe aos responsáveis, com dados reais.

## Ativação e persistência

1. Publicação do commit `8d20b3e` com a conexão dedicada, implantação `dpl_37H22G2pK11ooFwrcbZ2cM3M5TsT`.
2. Consulta pública de estado retornou HTTP 200, banco não configurado e ativação protegida. Tentativa com código inválido retornou 403.
3. Gestor criado pela API. Login retornou 200 e cookie com Secure, HttpOnly e SameSite=Lax. Segunda ativação retornou 409.
4. Código de ativação desativado. O conector disponível não oferece exclusão de variável, por isso `STUDIO_SETUP_CODE` ficou com valor vazio. Uma nova instalação permanece impedida sem código válido. Não reutilizar essa variável como mecanismo de recuperação.
5. Nova publicação `dpl_6bQGqA8spZaKHSETfnQSq4soLZrT` atingiu READY. Login real no navegador confirmou que o gestor persistiu depois da implantação, sem novo setup.

## Verificações executadas

|Verificação|Resultado observado|
|---|---|
|Estoque, operação e exportação sem sessão|401|
|Lista de usuários sem sessão|403|
|Ingredientes, fichas, fornecedores, estoque, caixa, custos fixos e operação com sessão|200|
|Informações de backup e exportação autenticada|200|
|Exportação inicial|Ingredientes, fichas, fornecedores, movimentos e turnos vazios. Sem settings ou credenciais|
|Primeiro acesso no navegador após publicação seguinte|Painel Hoje, gestor autenticado, primeiros passos 0 de 4|
|Navegação|Estoque, Calculadora CMV, Recebimentos, Financeiro, Fechamento, Resultados, Equipe, Auditoria e backup e Hoje acessíveis|
|Recebimentos e financeiro sem turno|Solicitam turno, preservando o fluxo operacional|
|Erros de console nesse percurso|Nenhum registrado|

Uma exportação inicial foi guardada em arquivo privado fora do Git. Ela não contém senha ou segredo de sessão. Uma cópia no mesmo computador não substitui cópia externa. Não foi executada restauração no banco de produção, nem criado um dia financeiro fictício para teste. Os ensaios de domínio e os limites de homologação estão em [18-VALIDACAO.md](18-VALIDACAO.md).

## Começar a configuração real

1. Entrar como Gestor usando o arquivo privado de acesso entregue no computador. Trocar a senha pelo botão de cadeado no cabeçalho. Criar usuários individuais em Equipe conforme suas funções.
2. Cadastrar ingredientes e embalagens com unidades consistentes e custos comprovados. Informar o inventário inicial medido e os mínimos.
3. Montar fichas técnicas, rendimentos e os modelos impressos. Validar um produto conhecido e comparar o resultado manualmente.
4. Abrir o primeiro turno com fundo contado. Registrar vendas e valores das plataformas manualmente no fim do dia. Não há integração obrigatória nem OCR.
5. Acompanhar os primeiros fechamentos com papel e fontes dos canais. Conferir caixa, estoque, taxas, entregas e custos antes de publicar. Resultado com dados ausentes continua provisório.
6. Baixar cópia em Auditoria e backup e guardar em local privado separado. Monitorar armazenamento, comandos e tráfego no Upstash.

## Limites da liberação

Infraestrutura e acesso inicial estão verificados. A homologação de todos os cálculos com dados e políticas reais da loja, impressão física, recuperação em cópia isolada e medição de duração do fechamento continuam pendentes. Não apresentar este checkpoint como garantia de ausência de falhas. Ver [12-RISCOS-E-PENDENCIAS.md](12-RISCOS-E-PENDENCIAS.md), [17-PLANO-OPERACIONAL.md](17-PLANO-OPERACIONAL.md) e [18-VALIDACAO.md](18-VALIDACAO.md).

Para continuidade, usar este registro como atualização do estado de infraestrutura descrito nos documentos anteriores. Nunca anexar senhas, tokens ou exports privados a commits, issues ou documentação pública.
