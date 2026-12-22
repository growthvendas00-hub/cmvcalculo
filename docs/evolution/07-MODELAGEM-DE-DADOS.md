# Modelo lógico alvo e invariantes

Nomes abaixo descrevem papéis no modelo. Reutilizar entidades existentes equivalentes após mapear chave, granularidade e histórico. Todas as relações atravessam somente registros da mesma loja. Chaves internas estáveis são independentes do nome exibido.

|Agregado / cardinalidade|Dados essenciais|Regra de integridade|
|---|---|---|
|Loja → N turnos → N revisões|fuso, corte, início/fim UTC, dia local, responsável, status, versão|Exclusão mútua por caixa na abertura. Um fechamento vigente por turno. Revisões anteriores consultáveis|
|Item → N conversões e N versões de ficha|unidade base, fator decimal positivo, validade, componentes, porção, rendimento, embalagem, adicional|Sem ciclos na composição ou vigências sobrepostas. Bloquear conversão entre massa e unidade sem fator específico|
|Recebimento → linhas → movimentos|fornecedor/documento/linha, bruto, desconto, quantidade aceita, lote, custo unitário|Documento idempotente. Devolução aponta ao recebimento. Separar título a pagar|
|Lote de produção → entradas e saídas|insumos consumidos, produto intermediário, quantidade útil, descarte explicado|Postar componentes e produto na mesma transação. Transferência conserva valor|
|Item/local → N movimentos e contagens|tipo, quantidade assinada, custo no evento, instante, origem, lote, evidência|Contagem é observação absoluta. Ajuste é apenas a diferença para o saldo no mesmo instante. Saldo deriva de movimentos publicados|
|Turno → N resumos manuais por canal|origem comercial exclusiva, período, bruto, cupom por financiador, cancelamento, meio, frete, taxas, líquido previsto, indicador zero/pendente, autor e referência do painel|Único por loja/turno/canal/revisão. Total consolidado Anota com iFood embutido exige desagregação conferida. Correção cria versão. Quantidades opcionais por produto para teórico|
|Evento econômico → N parcelas / liquidações|natureza, competência, centavos, conta, canal, entregador, vínculo a venda ou contrato|Liquidação parcial via alocação parcela × movimento bancário. Soma das alocações limitada por ambos os saldos|
|Diária/corrida → obrigação → pagamentos|prestador, acordo vigente, corridas, adicional, valor, saldo|Adiantamento baixa a obrigação. Retenção de taxa no repasse e despesa compartilham ID do evento|
|Modelo → folhas → linhas de rascunho → publicações|instância, versão congelada, ordem, unidade, situação, valor digitado, autor|Versões preservadas. Uma publicação válida por instância, retificação ligada à anterior. Foto e sugestão automática são extensões futuras.|
|Fechamento → itens de cálculo e fontes|política, versões de custo/ficha, cobertura, totais, estado de revisão, diferenças, comprovante|Transação valida pendências, bloqueia turno, confere versão e grava snapshot com IDs de todos os componentes|
|Membro/loja → papel → auditoria|ator autenticado, ação, objeto, antes/depois, motivo, instante do servidor|Cozinha registra sua praça, fechador publica turno, gestor reabre e aprova. Impedir alteração direta de registros publicados|

Indexar por loja + dia/estado, item/local + instante e ID externo. Paginar históricos. A consulta operacional carrega turno ativo e agregados, deixando histórico detalhado sob demanda. Exigir comparação de planos e tempos com uma amostra representativa antes de materializar novos saldos. A futura retenção de imagens será definida quando esse escopo for aprovado.

## Correspondência do JSON em uso

Extensão de 21/12/2026. `operacao.pessoas` guarda equipe operacional sem credenciais. Serviços referenciam pessoa e versão e conservam tarifas, quantidades e custo. A persistência reutiliza despesas e entregas do turno, com pagamentos vinculados aos seus IDs. [Contrato completo de equipe e diárias](21-EQUIPE-DIARIAS-E-ENTREGAS.md).

O snapshot transacional contém data operacional em operacao.turnos, modelos versionados em operacao.modelos, instâncias congeladas em operacao.folhas, cadastros recorrentes em operacao.canais, categorias, entregadores e fixos_mensais, e trilhas em operacao.audit e auditoria_comandos. Cada turno mantém vendas por canal, despesas/obrigações, entregadores, caixa, liquidações, ajustes de taxa, retificações e fechamentos versionados.

Cada folha conserva modelo e linhas, valores de rascunho por ID, estado, versão e publicacoes com valores, movimentos, autoria, instante e retificação. Movimento de estoque registra natureza, turno/folha, valor de estoque antes/depois e delta monetário em centavos. Ingrediente conserva custo de precificação legado e estoque_valor_centavos. A consulta gerencial usa snapshots publicados e a conciliação corrente separadamente.

A revisão global e os comprovantes idempotentes integram o mesmo snapshot. Senhas e tokens ficam em settings e não integram exportações operacionais. A restauração invalida comprovantes anteriores para exigir conferência em caso de replay.
