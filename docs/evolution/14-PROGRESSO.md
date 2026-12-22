# Registro de continuidade

|Data operacional do registro|Etapa|Estado|Evidência / próxima ação|
|---|---|---|---|
|17/12/2026|Investigação do projeto|Concluída para o fonte entregue|35 arquivos de origem locais conferidos por hash de objeto Git contra 97d0af51c5ec33380bb2636742605d29275f8a87. Auditoria 01. Configuração instalada e dados reais aguardam validação.|
|17/12/2026|Verificação dirigida|Concluída em memória|Execução isolada de units/cmv/estoque/caixa com armazenamento sintético confirmou excesso de saída, efeito parcial na contagem e classificação de retirada no indicador de prejuízo. Sem banco de produção.|
|17/12/2026|Pesquisa e desenho|Documentados|Fontes em 02 e 05. Proprietário definiu lançamento manual das plataformas. Sem conectores no escopo.|
|17/12/2026|Revisão crítica|Concluída no planejamento|Cenários V01–V15, casos de dupla contagem e limitações de cobertura em 06/10. Piloto físico, usabilidade e OCR ainda não executados.|
|17/12/2026|Implementação T01–T12|Planejada, aguardando aprovação|Primeira tarefa T01. Nenhuma funcionalidade ou migração executada nesta etapa.|

**Próxima sessão:** confirmar versão implantada e backup disponível. Obter um resumo manual por canal anonimizado e uma folha preenchida, medir o tempo atual e priorizar as decisões de 12 que bloqueiam a tarefa em curso.

**Para cada atualização acrescentar uma linha:** data, responsável, tarefa/estado, revisão, mudança e motivo, evidência de teste ou medição, resultado da reconciliação, bloqueio com dono, ação de reversão e próximo passo. Registrar nova decisão com referência ao documento alterado. Não substituir histórico de sessões anteriores.

## Checkpoint de implementação local — 17/12/2026

A autorização local foi concedida na diretriz de implementação, com papel + transcrição manual + fechamento automatizado. A pasta é a cópia extraída cmvcalculo-main, sem checkout Git próprio. A referência auditada permanece 97d0af51c5ec33380bb2636742605d29275f8a87. A comparação final com os hashes Git confirmou que os oito arquivos de dados originais continuam idênticos e que não foi criado state.json em data/. Os ensaios usaram pastas temporárias e portas efêmeras. Nenhum push, deploy ou migração de dados reais foi executado.

|Tarefa|Estado no checkpoint|Evidência e limite|
|---|---|---|
|T01|Validada localmente|Node Test Runner, cenário financeiro independente, fixtures fictícias e restauração de backup com checksum.|
|T02|Validada em disco local|Contexto isolado, snapshot atômico, revisão otimista, recibos de idempotência, falha de escrita, concorrência e estado corrompido testados. Adaptador KV implementado com compare-and-set Lua, ainda sem teste em instância KV real descartável.|
|T03|Validada nas rotas exercitadas|Gestor, fechador e cozinha, credenciais individuais, alteração de senha, revogação, auditoria, restrições no servidor, cookie e escopo de acesso. WhatsApp de escrita e simulador suspensos. Limites de taxa são por processo. Fazer homologação de segurança completa antes de produção.|
|T04|Validada localmente|Bloqueio de saída superior ao saldo; lote inválido sem efeito; média de estoque com centavos conservados; produção transfere valor; perda e devolução auditáveis; compatibilidade de unidade e histórico.|
|T05|Validada localmente|Turno único aberto com dia operacional explícito, responsável, fundo, caixa, meios, transferências e divergências.|
|T06|Validada no sistema e navegador|Modelos diários/periódicos, instância congelada, impressão A4/PDF, rascunho versionado, zeros explícitos, transcrição, publicação única, retificação segura. Sem foto obrigatória.|
|T07|Validada localmente|Canais manuais exclusivos, zero confirmado, descontos, taxas, meios, entregadores e custódia, compras a prazo/pagas, reembolso, despesas, conciliação e baixa parcial. Taxa efetiva gera ajuste referenciado e diferença de repasse fica explícita.|
|T08|Validada nos cenários de teste|Consumo medido por abertura/encerramento, valor registrado fora da cobertura, estimativa adicional, custo médio em centavos, fixos por calendário aprovado ou informados e resultado gerencial por competência.|
|T09|Validada localmente|Checklist, publicação provisória com motivo, comprovante versionado e valores congelados; reabertura autorizada do último turno sem fatos dependentes. Retificação de períodos com turnos posteriores exige análise/recomposição cronológica; ajuste físico referenciado pode ser lançado no turno corrente.|
|T10|Adiada por escopo|Fotografia, OCR, reconhecimento e integrações externas futuras. Nenhuma dependência financeira ou operacional atual.|
|T11|Implementação e verificação de navegador concluídas; piloto real pendente|Nova navegação por tarefa e perfil, interface desktop/tablet/celular, transcrição, financeiro, resultados e histórico. Teste navegador completo e PDF gerado com dados fictícios. Cronometragem em cozinha, impressão física e política da loja dependem dos responsáveis.|
|T12|Condicional, pendente de medição|Avaliar volume, p95 e concorrência em instalação real após autorização; não alterar tecnologia por preferência.|

### Arquivos principais

- src/core/transaction.js, storage.js, auth.js, backup.js, server.js — gravação, segurança e recuperação.
- src/core/estoque.js, preparos.js, units.js, historico.js, caixa.js, src/api/routes.js — correções de domínio e compatibilidade.
- src/core/operacao.js e src/api/operacao.js — fluxo operacional e financeiro central.
- public/index.html, public/js/app.js, public/js/operacao.js e public/css/operacao.css — nova experiência com áreas legadas acessíveis em Cadastros e gestão.
- test/operacao.test.js, scripts/browser-smoke.js, package.json — verificação automatizada.
- README.md, CLAUDE.md, documentos 00, 03–14 afetados — decisões e continuidade. Auditoria técnica original mantida.

### Validações executadas

- npm test — 14 testes aprovados, sem falhas. Cenário principal conferiu bruto R$ 100,00, líquido R$ 85,00, CMV medido R$ 12,00, custos variáveis R$ 30,00, contribuição R$ 43,00, operacional R$ 38,00, caixa esperado/contado R$ 100,00, recebível R$ 30,00 e obrigações R$ 26,00. Repetição da publicação manteve saldos.
- npm run test:browser — Chrome headless com módulo Playwright já disponível na máquina. Setup, abertura, criação de modelo, geração, impressão A4, transcrição do zero e quantidade, publicação, três canais, conferência, publicação provisória, consulta de resultados e acesso ao legado. Sem erros de página e sem overflow horizontal em 390 px. Capturas em 1440 × 960, 1024 × 768, 390 × 844; PDF da folha de exemplo em pasta de visualizações desta sessão.
- Comparação contra os hashes Git da auditoria — dados originais intactos, 15 documentos e links internos verificados.

### Próximo passo para o piloto (registro anterior)

Obter exemplos anonimizados dos relatórios reais de Anota Aí, iFood e Chef Mio, acordos de entregadores, lista de itens e unidades que mais pesam no custo, calendário de contagem, regras fiscais e apropriação de fixos. Validar o turno de corte e a instalação que será usada. Confirmar backup restaurável em cópia antes de qualquer intervenção nos dados da loja. Rodar 5 turnos-piloto assistidos e medir duração total (inclusive contagem, coleta das fontes e transcrição), erros, cobertura e diferenças, com os próprios funcionários. Para KV, verificar CAS, repetição e recuperação com uma instância descartável autorizada. Para correções que alterariam um dia com outros fechamentos dependentes, definir política de lançamento retroativo e recomposição cronológica com o gestor.

Nenhuma política de tributo, custo fixo, materialidade, reaproveitamento de sobra ou corte real foi presumida. Os valores e cadastros dos testes são fictícios. A implantação depende de aprovação explícita.

## 21/12/2026 • Evolução da operação interna

Leia [mapa de uso](../../MAPEAMENTO-SISTEMA.md), [auditoria da versão bbc5465](15-AUDITORIA-ATUAL.md), [benchmark](16-BENCHMARK.md), [decisões e dependências](17-PLANO-OPERACIONAL.md) e [validação](18-VALIDACAO.md). As instruções atuais prevalecem sobre estimativas e estados antigos. A autorização posterior permitiu implementar e publicar o código. Banco novo limitado ao plano gratuito e isolado, sem copiar a prévia. Não confundir build publicado com operação homologada.

## 21/12/2026 • Banco dedicado ativado e acesso verificado

Concluída a criação do Redis gratuito exclusivo da StudioBurguer em São Paulo. Variáveis sensíveis restritas a Production, banco iniciado vazio, gestor inicial persistido e código de ativação desativado. Login, autorização, exportação inicial e nove destinos de navegação conferidos na aplicação publicada. Nova implantação preservou o acesso do gestor. Senha e backup inicial entregues em arquivos privados fora do repositório. Nenhum movimento financeiro ou de estoque fictício foi criado.

Leia [19-ATIVACAO-DO-BANCO.md](19-ATIVACAO-DO-BANCO.md) para a sequência, evidências, funcionamento do código de ativação desativado e limites. Próximo passo operacional é cadastrar a cozinha com dados reais e realizar os turnos assistidos. Recuperação em cópia isolada e validação financeira com políticas da loja permanecem pendentes.

## 21/12/2026 • Score de CMV e legibilidade das dicas

Adicionado score orientado por meta editável na ficha, prévia imediata, calculadora, cartões e relatório. Fichas anteriores usam referência inicial de 30%, atenção até cinco pontos acima e alerta depois disso. A lista oferece filtro e contagem dos estados. O índice expressa aderência à meta e não promete lucro. Custos incompletos ficam pendentes e contribuição negativa recebe aviso independente. Corrigido o contraste das dicas e incluído acesso por foco, teclado e toque.

33 testes de domínio/API aprovados. Dois roteiros de navegador em base descartável concluídos, percurso ampliado em 18 telas e duas larguras, 202 controles e 83 opções. Sem migração ou alteração de saldos reais. Leia [20-SCORE-CMV-E-AJUDA.md](20-SCORE-CMV-E-AJUDA.md) para fórmulas, decisões próprias, fonte, testes e reversão.

## 21/12/2026 • Funcionários por diária e motoboys por diária, entrega e km

Equipe agora prioriza pessoas sem senha ou login, conforme esclarecimento dos donos. Acessos ao painel ficaram recolhidos e opcionais. Cadastro de padrões e registro de trabalho no turno produzem custo individual, total, pago e saldo. Motoboy suporta parcelas combinadas, mínimo garantido e adicional. Fechamento mostra equipe e custo para operar. Pagamentos usam obrigações existentes, sem nova despesa. Versão, histórico, duplicidade e permissões verificados. Nenhuma pessoa real ou serviço fictício lançado em produção.

35 testes Node aprovados. Roteiros anteriores de navegador concluídos, com 18 telas, duas larguras, 215 controles e 85 opções no percurso ampliado. Novo roteiro específico passou com um funcionário, quatro motoboys, pagamento parcial, fechamento e histórico em 1440 e 390 px. Todos em base descartável. Contrato, exemplos, alertas de dupla contagem com salários mensais e reversão em [21-EQUIPE-DIARIAS-E-ENTREGAS.md](21-EQUIPE-DIARIAS-E-ENTREGAS.md).

