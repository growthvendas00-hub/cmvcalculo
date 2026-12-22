# StudioBurguer • guia da operação e do código

Versão de 21/12/2026. Sistema interno de uma loja. O turno organiza tudo o que acontece no expediente. Um pagamento comprova a saída de dinheiro, uma compra altera o estoque e uma venda informa receita. Não registrar o mesmo fato em dois lugares.

**Estado de liberação** • consulte [ensaios e limites](docs/evolution/18-VALIDACAO.md) antes de usar dados reais. O endereço hospedado só serve para operação depois de confirmar banco dedicado, primeiro gestor, restauração independente e piloto. Nunca compartilhar código de ativação ou senha de gestor com a equipe.

**Instalação atual** • banco dedicado gratuito e gestor inicial já estão ativos em [cmvcalculo.vercel.app](https://cmvcalculo.vercel.app/). O banco está vazio para o cadastro real da cozinha. Login e navegação foram conferidos após nova publicação. Veja [ativação e próximos passos](docs/evolution/19-ATIVACAO-DO-BANCO.md). Recuperação em cópia isolada e piloto da loja continuam pendentes.

## Primeira configuração

1. O responsável ativa o gestor em um dispositivo privado. Na hospedagem, precisa do código de ativação e de senha própria. Depois disso, o primeiro acesso fica bloqueado. Em **Equipe**, crie um usuário por pessoa. Saia sempre pelo botão Sair. Se o aparelho estiver desconectado, mantenha-o sob controle até confirmar a saída.
2. Em **Ingredientes**, escolha apenas o que realmente usa, cadastre preços e confira unidades. Peso usa g, líquido ml e contagem un. Uma caixa com 50 embalagens é um pacote de 50 un. Registre quantidade comprada e valor total, distinguindo cadastro de preço de entrada física.
3. Para molho da casa, cadastre o preparo, seus insumos e quanto rende. Em **Fichas técnicas**, cadastre cada produto vendido, porção, fator de correção e preço. Confirme. Sem custo ou preço válido, revise a ficha. Se a embalagem já for um ingrediente, deixe o adicional em zero.
4. Em **Estoque**, defina mínimos. Em **Folhas da cozinha**, crie modelos por setor na ordem da bancada. Separe modelos físicos dos que contêm despesa ou motoboy. Só use frequência diária para aquilo que deve ser cobrado no fechamento.
5. Em **Custos fixos**, cadastre a competência. Em **Financeiro**, com turno aberto, configure dias de apropriação para as próximas aberturas. Confira o valor do primeiro turno em Fechamento. O rateio diário usa o calendário indicado, dividindo a sobra de centavos entre os primeiros dias. Em dois turnos na mesma data, revise manualmente para não repetir o valor diário.

## As 18 telas

O CMV também apresenta um score de aderência à meta. A referência inicial é 30%, editável por produto na ficha. Verde indica dentro da meta, atenção vai até cinco pontos acima e alerta aparece depois disso. O cadastro, a calculadora, as fichas e o relatório por produto mostram esse indicador. Em Fichas técnicas, o filtro destaca os produtos que precisam de revisão. Leia [regras e limites do score](docs/evolution/20-SCORE-CMV-E-AJUDA.md). Um score alto não comprova lucro. As dicas com interrogação podem ser abertas com mouse, toque ou teclado, e fechadas com Escape.

Gestor vê tudo. Fechador usa as telas indicadas por F, inclusive lançamento e conferência. Cozinha usa as indicadas por C, sem publicação financeira ou acesso às folhas que incluem dinheiro. O menu lateral recolhe no celular. Atualizar lê novamente o servidor. Salve antes de sair da tela.

|Tela e acesso adicional|Como usar e efeito|
|---|---|
|Hoje • F/C|F abre um turno por vez, com data operacional, nome e fundo contado. Acompanhe as pendências. O gestor vê os passos de cadastro e a lacuna de reposição até o mínimo. O valor sugerido usa o preço de referência e arredonda pacotes para cima. Produzir ou receber abre o formulário. Vencimentos até hoje aparecem para quem opera o financeiro.|
|Folhas da cozinha • F/C|Gestor monta modelo de até 150 linhas, reordena e edita. Gere, imprima A4 ou PDF, transcreva, filtre pendentes, salve rascunho. F ou gestor publica. Gestor cancela rascunho ou retifica publicação com motivo se não houver dependência. F também pode gerar inventário e registrar ocorrências físicas.|
|Recebimentos • F|Selecione insumo, unidade, quantidade, fornecedor, documento e total. Confira prévia de preço por kg, L ou un. Se pago, informe conta. A prazo, vencimento opcional. A entrada atualiza custo, histórico, saldo e obrigação. No mesmo turno devolva com motivo e conta de reembolso se necessária. Cadastro rápido de novo item é do gestor.|
|Financeiro • F|Informe vendas manuais, entregadores, despesas, pagamentos, sangrias, suprimentos, transferências e repasses. Consulte a agenda e use Preparar pagamento para preencher obrigação e saldo. Confira origem e valor antes de gravar. Gestor cadastra canais, categorias, calendário e corrige registros elegíveis.|
|Fechamento • F|Confira dinheiro físico, divergências, estoque, entregadores, despesas, tributos e fixos. Salve a conferência e publique. Alteração posterior exige atualizar e conferir de novo. Só gestor publica provisório justificado.|
|Estoque|Veja saldo, valorização, mínimos, filtros e movimentos. Durante turno, use Contar abertura antes da primeira movimentação e Contagem final após a última. Entrada de preparo leva a produção. Baixa leva a perda, consumo ou ajuste. Fora do turno existem controles legados.|
|Ingredientes|Lista padrão ou manual, categoria, compra, edição, pacote, unidade de uso, conversão, preparo e histórico. Não excluir cadastro com saldo, vínculo ou histórico.|
|Fichas técnicas|Criar, editar, confirmar, devolver a rascunho e consultar CMV. Verifique rendimento real, quantidade líquida e fator de correção. Alterar custo muda a consulta atual.|
|Calculadora CMV|Escolha uma ficha ou simule livremente. Informe desconto, taxas, tributos e extras. Custo completo troca o fixo manual pelo total mensal dividido por volume. Importe um mês se desejar. A simulação não grava preço ou despesa.|
|Real × teórico|Digite uma quantidade inteira por ficha vendida, some os canais uma única vez e marque se completo. Salvar versiona preço, custo e porções. Não movimenta estoque. Investigar desvios por item mostra perdas, consumo interno, itens fora da ficha e diferença residual quando a cobertura estiver completa.|
|Resultados • F|Filtro por data, comparação com período anterior, receita, margem, custos, perdas, efeitos das taxas e detalhe de cada revisão. Gestor vê ranking de produtos pelo mix completo, trilha e reabertura elegível. Provisórios são sinalizados.|
|Equipe|Crie função e senha individual. Desativar bloqueia as próximas requisições desse usuário. Cadeado troca senha do gestor e invalida sessões anteriores.|
|Custos fixos|Aluguel, energia, gás, salários, água, internet, marketing, manutenção e outros, vendas totais ou por tipo. Alterar aqui não reabre os dias fechados.|
|Preços de compra|Compare compras por insumo e fornecedor. Verifique pacote e unidade antes de trocar de fornecedor.|
|Histórico de estoque|Saldo numa data, linha do tempo e comparação entre datas. Investigue origem dos movimentos.|
|CMV por produto|Consulte custos e margens de ficha atuais. O histórico realizado é o de Resultados.|
|Auditoria e backup|Diagnóstico de inconsistências, correções previstas, informações, exportar e restaurar. Correções de auditoria e restauração bloqueadas em turno aberto.|
|Caixa anterior|Histórico separado. Escrita bloqueada durante turno. Não repetir receitas ou despesas operacionais aqui.|

## Um expediente real

**Abertura.** Confirme data mesmo após a meia-noite. Publique a abertura física inclusive de saldos zero. Se houver mais de 150 itens gere nova folha para os restantes. Não duplique o mesmo item entre folha avulsa e modelo. Se cadastrar um novo insumo, faça a abertura dele antes do recebimento.

**Durante o serviço.** No papel, escreva o número na unidade impressa, zero para ausência conferida, branco para dúvida. Identifique motivo de perda e responsável. Registre produção por levas e rendimento total em unidade base. Mantenha o papel original. Transcrição é manual, sem OCR. Uma ocorrência avulsa não deve voltar na folha. O estado pendente impede publicar a folha. Não contado e estimado não movimentam o estoque e deixam ressalva. Rascunho digitado fica temporariamente na aba, por usuário, folha e versão. Só Salvar rascunho confirma no servidor. Se faltar rede continue no papel. Antes de repetir uma operação incerta, atualize e confira a lista e a referência.

**Caixa e canais.** Use os relatórios de Anota Aí, iFood e Chef Mio sem sobrepor pedidos. Cada canal é confirmado, pendente ou sem movimento com referência. Itens vendidos excluem cancelamentos prévios. Cobrado = itens + frete próprio − descontos da loja − estornos. A soma de dinheiro na loja, Pix, cartão, plataforma e dinheiro com entregador deve bater. Subsídio do canal já integra o meio correspondente. A prévia assume vazios como zero, a gravação exige confirmação. Taxa estimada fica pendente. Faturamento não é o depósito recebido.

**Entregadores.** Uma linha por pessoa e turno. Diária + corridas × valor por corrida + adicional é o custo. Custódia é dinheiro de clientes em trânsito. Use transferência para prestar contas ou pagamento vinculado para descontar valor devido. Confira saldo individual e total. Para repasse posterior use Recebíveis, escolha lote de origem, meio e valor creditado. Se o valor baixado for diferente, informe previsto e motivo. Registre taxa real com justificativa. O ajuste entra no período em que foi registrado.

**Encerramento.** Finalize as contagens depois das baixas. Conferir não equivale a publicar. Em caso de erro, corrija na origem, salve novamente e publique. Gestor pode reabrir o último turno com motivo se não houver fatos posteriores impeditivos. Durante a reabertura ele sai dos totais publicados. Ao republicar, a versão passada fica no detalhe. Nunca some saldos a receber e a pagar de vários fechamentos, pois se repetem enquanto abertos.

## Como conferir o resultado

- Ficha = soma de quantidade × fator × custo de referência + embalagem adicional. CMV percentual da ficha usa preço de venda. Margem bruta de ficha não desconta entregas nem fixos.
- Real = consumo valorizado dos itens com abertura, custo e contagem final válida. Inclui perdas uma vez. Compras e devoluções alteram o estoque e a obrigação. Produção transfere custo para o preparo. Se incompleto, sem estimativa o CMV total fica ausente. Com estimativa soma medido + registrado fora da cobertura + estimativa do restante.
- No comparativo, embalagem adicional da ficha fica separada. Saldo físico a explicar = medido − teórico − perda − consumo interno. O desvio em reais inclui variações de custo. Verifique porções, ajustes, preços e itens não mapeados.
- Receita líquida = cobrado − tributos sobre vendas. Contribuição = líquida − CMV − taxas − entregadores − demais variáveis. Operacional = contribuição − fixos apropriados − despesas operacionais. Final estimado = operacional − despesas financeiras/finais confirmadas. Fixo como obrigação não é segunda apropriação. Resultado gerencial não substitui contabilidade.
- Fluxo inclui entradas imediatas, dinheiro em trânsito, repasses, suprimentos e reembolsos, descontando pagamentos e retiradas. Transferência interna não muda o total. Gaveta esperada considera só a conta dinheiro e o fundo. Diferença = contado − esperado.
- Exemplo dos testes em reais. Venda 100, desconto 5, estorno 5 e tributo 5 dão 85 líquidos. CMV 12 incluindo perda 2 e variáveis 30 deixam margem 43. Fixos 5 deixam operacional 38. Não desconte compra, perda ou taxa novamente.

## Para manutenção

- Node/Express em src/server.js e vercel.json. Interface em public/index.html, css e js. app.js cuida dos módulos anteriores, operacao.js das telas por turno, studio.js de navegação e estoque, custos.js e completo.js da simulação, analise.js de projeções puras e conferencia.js dos alertas e ações. Sem necessidade de compilação.
- src/api/auth.js e src/core/auth.js controlam ativação, sessão e usuários. src/api/operacao.js encaminha comandos a src/core/operacao.js. routes.js atende cadastros, relatórios e backup. Consulte cmv, units, preparos, estoque, historico, auditoria, caixa e backup em src/core. WhatsApp suspenso. Sem integrações de venda ativas.
- settings guarda acesso. ingredientes inclui preparos, pacotes e histórico. fichas usam ingrediente_id. movimentos_estoque e contagens registram fatos físicos. operacao contém modelos, folhas, turnos, entregadores e audit. Uma folha copia o modelo e liga turno_id, linhas, versões e movimentos. Despesas e serviços criam obrigações, caixa referencia seus IDs. Liquidação referencia turno de origem, canal e meio. Fechamento congela resultado. Valores de turno em centavos, custo_base em reais por unidade base. Campos de vencimento são opcionais.
- transaction.js usa contexto por requisição, revisão, recibos de idempotência e escrita condicional. GET /api/operacao/ retorna a revisão exigida por PUT de conferência e POST de fechamento. 401 requer login, 403 indica falta de permissão, 409 pede atualizar e revisar, 503 indica armazenamento indisponível ou confirmação incerta.
- Localmente execute npm ci e npm start em pasta privada. Defina CMV_DATA_DIR vazio para ensaio do zero, sem variáveis Redis. O snapshot local é state.json. A Vercel de produção exige STUDIO_REDIS_URL e STUDIO_REDIS_TOKEN no servidor. Use apenas REST HTTPS de uma base exclusiva. Para o primeiro gestor, STUDIO_SETUP_CODE aleatório com pelo menos 24 caracteres. Remova o código após ativar e atualize a implantação. Nunca use segredos em arquivos versionados. Testes e prévias não podem usar o banco de produção.
- Exporte backup para local privado fora do provedor. A primeira escrita do dia tenta cópia diária. Exportação não inclui senhas nem recibos. Verifique a restauração em instância separada antes do uso real. Não importe arquivos não confiáveis. Rode npm test, npm run test:browser e node scripts/perfil-turnos.js. Leia [auditoria](docs/evolution/15-AUDITORIA-ATUAL.md), [fontes](docs/evolution/16-BENCHMARK.md), [plano](docs/evolution/17-PLANO-OPERACIONAL.md) e [validação](docs/evolution/18-VALIDACAO.md) antes de mudar regras.
