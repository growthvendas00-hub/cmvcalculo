# Contrato de testes e revisão crítica

Usar dados fictícios em ambiente isolado. Além dos totais, verificar saldos, quantidades de lançamentos, evidências, status e versão. Usar o cenário de [regras financeiras](06-REGRAS-DE-NEGOCIO.md) como teste de regressão determinístico.

|Teste|Situação simulada|Oráculo de aceite|
|---|---|---|
|V01|Venda iFood aparece no consolidado Anota e no extrato de repasse|Uma venda, uma taxa por evento, uma baixa. Sem ID inequívoco, conflito pendente|
|V02|Cupom de 12 em pedido de 100, 7 pagos pelo canal e 5 pela loja|Cliente paga 88, canal deve 7, receita antes dos tributos 95|
|V03|Compra a prazo no último minuto do turno, paga amanhã|Estoque e obrigação sobem hoje. Pagar amanhã reduz banco, efeito adicional zero no CMV|
|V04|Turno atravessa meia-noite. Pedido cancelado após preparo|Mesmo turno conforme corte. Receita zero, consumo explicado como perda. Cancelamento antes do preparo mantém consumo zero|
|V05|Turno da regra financeira, fundo 100, físico 158|Receita líquida 900, CMV ampliado 310, contribuição 440, operacional 340, caixa esperado 160 e diferença −2|
|V06|Contagem completa semanal, diária só de carne|CMV medido restrito ao perímetro contado. Divergência semanal permanece identificada no período|
|V07|A mesma folha é transcrita em duas abas e recebe dois pedidos de publicação|Uma publicação por instância e revisão. Rascunho desatualizado recebe conflito. Zero confirmado distinto de branco e não contado.|
|V08|Internet cai após servidor confirmar e antes de responder|Retry retorna comprovante original. A tela distingue envio pendente de gravação confirmada|
|V09|Receita de maionese produz 8 kg a custo 80, 2 kg ficam em estoque|20 no saldo final; consumir 6 kg transfere 60 ao consumo. Custo de insumos não é somado de novo|
|V10|Corrigir preço antigo após dois turnos fechados|Snapshots originais idênticos, prévia enumera dias afetados e só gestor publica nova revisão|
|V11|Pagamento misto de 80 (30 em espécie + 50 cartão); sangria de 20|Gaveta varia +10; cartão a receber +50 antes de taxa; receita 80 uma vez|
|V12|Resumo de canal parcial, total líquido sem composição, unidade desconhecida ou linha repetida|Prévia aponta linha e motivo. Nenhum lote parcial publicado por falha técnica|
|V13|Administrador de outra loja, cozinha e fechador tentam acessar foto ou reabrir período|Autorizações aplicadas na origem dos dados e nas rotas da operação. Toda reabertura legítima exige motivo|
|V14|Repasse em duas parcelas e tarifa tardia divergente da provisão|Saldo residual correto, provisão substituída uma vez e ajuste rastreável|
|V15|Dia sem venda com descarte e fixos|Resultado negativo, percentuais com denominador zero indisponíveis. Canal ausente nunca vira zero automático|

**Roteiro de homologação operacional.** Medir baseline em turnos reais com consentimento, incluindo deslocamento, contagem, exportação e correção. Proposta de meta inicial: fechar digitalmente em até cinco minutos após reunir insumos em pelo menos quatro de cinco turnos-piloto e diminuir tempo total ante turno equivalente. Registrar mediana, pior caso, fila de dúvidas e retorno dos operadores. Repetir com tablet em retrato/paisagem, celular básico, teclado, zoom, tela pequena, impressão sem cor e conexão intermitente. Publicação exige reconciliação ao centavo ou diferença nominal explicada. Cálculo deve reproduzir a mesma saída após mudança de preços e replay.

**Revisão adversarial do plano.** Contagens parciais impedem declarar CMV real integral; introduzida cobertura. Dois canais podem representar a mesma venda; introduzida identidade por origem. Reenvio da mesma folha preserva o identificador de instância. Controle de desperdício pode deduzir o mesmo insumo duas vezes; adotada decomposição do CMV ampliado. Transcrição pode reproduzir erro humano; previstas validações físicas e revisão. Metas de velocidade permanecem hipóteses até o piloto.

**Teste futuro T10:** duas fotos da mesma folha, rotação, brilho, rasura e identificação de imagem desconhecida; manter original privado e exigir revisão de valores materiais. Sem dependência na entrega manual.

## Execução local

npm test usa Node Test Runner e uma pasta de dados temporária com servidor em porta efêmera. Foram exercitados recebimentos, estoques insuficientes, contagem parcial inválida, produção, persistência concorrente, idempotência, permissões, retificação, compra a prazo, venda manual, retirada, prestação de contas por entregador, repasse posterior com taxa efetiva e divergência, falha de gravação, estado corrompido, restauração e conservação de centavos. Os resultados são registrados em 14.

npm run test:browser usa Playwright previamente disponível, com STUDIO_PLAYWRIGHT (caminho do módulo, opcional), STUDIO_CHROME (executável, opcional) e STUDIO_SCREENSHOTS (destino, opcional). A configuração cria dados fictícios e testa setup, abertura, criação de modelo, impressão A4, transcrição de zero, publicação e telas financeira/fechamento em 1440, 1024 e 390 px. O teste usa servidor isolado e não acessa a base real.

Permanecem necessários testes com KV real descartável, operação em papel de uma impressora da loja e piloto com usuários. A homologação precisa obter exemplos reais de relatórios dos canais e política de custos.
