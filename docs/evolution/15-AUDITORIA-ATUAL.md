# Auditoria de operação • 21/12/2026

Base inspecionada em main, bbc5465. Este levantamento atualiza o diagnóstico histórico 01/02. O [mapa de uso](../../MAPEAMENTO-SISTEMA.md) descreve a versão entregue. Prioridade P0 impede liberação, P1 afeta a rotina, P2 reduz risco ou trabalho futuro, P3 é opcional.

## Evidência e alcance

Li as rotas, persistência, regras e interfaces e confrontei com node --test e as duas jornadas de scripts/browser-*.js. Antes das mudanças passaram 19 testes, 18 telas em 1360/390 px, 192 identificadores de controle visível e 78 combinações campo/opção. O script procura funções inexistentes, obstrução, overflow e testa a atribuição das opções. Só os fluxos explicitamente dirigidos simulam mudanças com eventos e gravações reais. O teste de troca Resultados → Equipe mediu 2,4 ms até alterar o DOM local, sem medir pintura ou rede. Não há cronometragem de pessoas na cozinha. Não usei o banco real.

## Inventário por caminho

|Área e código|O que chega ao banco ou ao usuário|Limite constatado antes da evolução|
|---|---|---|
|Hoje, Studio.home, op.open|Checklist de cadastro, alertas, fundo, responsável, canais/modelos esperados, trânsito e fixos copiados|mesmo nome e data devolvem até turno já publicado, aparentando abertura|
|Folhas, template/generate/inventory/draft/publishSheet|modelo por setor, ordem, unidade, versão, papel A4, inventário em blocos de 150, rascunho local e servidor, publicação ordenada, cancelamento e retificação|financeiro e físico na mesma permissão, rascunho local em dispositivo compartilhado, estimado não movimenta|
|Ingredientes e Preparos, routes/units/preparos|cadastro padrão, pendência, preço, pacote, conversão, receita, prévia, produção por levas e rendimento, relação por id|cadastro exige preços/unidades disciplinados, rendimento real depende da pesagem|
|Estoque, estoque.panorama e historico|saldo, valor, mínimos, filtros, entradas e baixas, histórico, comparação, consumo|mínimo sinaliza ruptura, sem quantidade de compra operacional por pacote na tela Hoje|
|Recebimentos, receive/returnPurchase|compra, fornecedor, documento, custo de referência, estoque valorizado, obrigação, pagamento/reembolso, devolução parcial|comparação de documento literal, sem pedido prévio ou devolução de outro turno|
|Preços de compra, compras/analise|histórico de compras e comparação de fornecedores|o operador não vê o impacto do preço ao digitar a compra|
|Fichas, cmv.calcularCMV e Relatório|rascunho, confirmação, correção de quantidade, embalagem, margem bruta, classificação, custo com rateio|sem preço bloqueia, embalagem fixa e como insumo pode duplicar se preenchida duas vezes|
|Custos fixos, completo.js, custos.js|competência por categoria/volume, simulação rápida ou detalhada com metas e extra, importação para rateio do dia via config|simulação não grava, calendário diário não é automaticamente redistribuído entre turnos|
|Real × teórico, mix e Studio.compare|fotografia de componentes, preço e custo na gravação, histórico, quantidades comparadas|linha fora da ficha desaparece do detalhe, motivos de consumo misturados|
|Financeiro, channel, expense, delivery, cash|canais manuais, desconto, frete, imposto, taxas, custódia, obrigações, pagamentos e transferências|descobre diferença só ao salvar, despesa aceita tipo compra via API sem recebimento|
|Financeiro, settle e voidFinance|lote por turno/canal/meio, baixa parcial, taxa efetiva, diferença motivada, correções com vínculo|sem agenda de vencimento, sem regra confirmada para referência repetida de repasse|
|Fechamento, review/calculate/close/reopen|cobertura conta itens com abertura e final, bloqueios, publicação provisória motivada, revisão imutável|conferência pode ficar antiga após novo lançamento, dia com vários turnos pode repetir fixo|
|Resultados, overview e reports|período, comparação, barras, composição, perdas, trilha e versões|reaberto ainda incluído, data futura em filtro, sem ponte líquida por canal nem mix agregado|
|Equipe e autenticação, auth.js nos dois diretórios|gestor, fechador, cozinha, desativação, sessão assinada, troca de senha|primeiro acesso aberto em base vazia, sessão de 30 dias, consulta ampla de ingredientes|
|Auditoria/backup, auditoria, backup, transaction|diagnóstico, correções, exportação, validação, pré-cópia e restauração|restauração admitida com turno aberto, checksum não prova autor, cópia no mesmo provedor|
|Caixa anterior e WhatsApp|registros antigos separados, escrita externa suspensa no servidor|não somar ao fechamento. Webhook e scripts antigos não constituem integração ativa|

## Integridade e custo técnico

- **Crítica P0 • acesso**. src/server.js liberava GET de ingredientes para a cozinha. overview, generate e draft podiam transportar valores de folhas financeiras. Proteger também o servidor e impedir os mesmos acessos por reenvio. Primeiro gestor sem segredo externo em /auth/setup expõe uma base remota nova. A autenticação depende do armazenamento estar disponível.
- **Alta P0 • isolamento**. A trava do turno em server.js comparava caminhos literais apesar de o roteador aceitar variantes de caixa e barra. Faltava a restauração. Não apagar arquivos antigos nem sobrescrever uma fonte ativa. Testes precisam limpar todas as variáveis de conexão antes de carregar o app.
- **Alta P0 • consistência**. Dois navegadores podem confirmar dados diferentes em sequência. CAS em transaction.commit protege requisições simultâneas, não uma tela desatualizada. mix e draft verificam versão. A conferência e a publicação também precisam de revisão. Referência de compra com variação de caixa/espaço não deve duplicar saldo. Não alterar fórmulas nem reprocessar históricos sem validação.
- **Alta P1 • interpretação**. Provisório entra nos gráficos e desconhecido não equivale a zero. Um fechamento reaberto não está mais publicado. Consumo fora do mix, perdas, preparo, ajustes, unidades e diferenças de preço podem coexistir. Não chamar a diferença de furto ou lucro.
- **Média P1 • fluxo**. Em Financeiro são três salvamentos para três canais, mesmo nos dias zerados. O zero exige evidência. Preservar isso, eliminar a tentativa de gravação para descobrir diferença e evitar perder edições de outro formulário ao recarregar.
- **Alta P1 • escala**. Express e JS nativo com dependências diretas express, uuid e @upstash/redis. Toda requisição API carrega um documento, duplica em memória, escreve por comparação integral, guarda recibos e backups. calculate faz buscas repetidas sobre movimentos, caixa e liquidações por título. overview envia revisões completas. Crescimento de rede e memória antes de CPU. Medir tamanho, reduzir varreduras e paginar antes de escalar. A [documentação do Upstash](https://upstash.com/docs/redis/troubleshooting/max_request_size_exceeded) indica limite de 10 MB por comando nos planos citados. O comando envia estado antigo e novo mais codificação. Não usar esse limite como tamanho seguro do banco.
- **Média P2 • manutenção**. app.js reúne CRUD, modais, HTML e handlers inline. UI antiga e nova têm clientes HTTP diferentes. A chave de reenvio da operação sobrevive a falha de rede na aba, a do legado é nova por chamada. Operação sem chave ainda é aceita por compatibilidade. Não declarar entrega exatamente uma vez. Sem linter ou build no package.json. Não foi feito pentest, avaliação de contratos fiscais nem certificação de dependências.
- **P0 para a operação real**. Banco dedicado e cópia externa recuperável ainda exigem validação. Existem JSON antigos rastreados em data. Tratar como potencialmente privados até validar a procedência. Ignorar novos arquivos não apaga histórico. Nenhum dado real deve entrar em Git ou em uma prévia compartilhada.

## O que manter

O teste integrado calculou R$ 100 brutos, R$ 85 líquidos, R$ 12 de CMV incluindo R$ 2 de perda, R$ 30 variáveis, R$ 43 de margem e R$ 38 operacionais. Gaveta R$ 100, a receber R$ 30 e a pagar R$ 26. São dimensões distintas. Preservar centavos, versões, confirmação de zeros, separação entre simular e movimentar, estoque por transformação, recusas de saldo insuficiente, trava de edição posterior e alternativa em papel. Ver [pesquisa](16-BENCHMARK.md) e [decisões](17-PLANO-OPERACIONAL.md).
