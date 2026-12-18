# Folhas operacionais e transcrição

Escopo vigente. Durante o pico, papel e caneta. Ao encerrar, lançamento manual de uma folha digital com a mesma ordem e unidades. A imagem é um requisito futuro opcional.

## Implementação local

O gestor configura nome, finalidade, setor, frequência diária ou periódica, instruções e linhas do modelo usando ingredientes/preparos cadastrados. As linhas podem representar abertura, contagem final, perda, produção, despesa ou serviço de entrega. Cada geração cria uma instância por modelo e turno, com ID único, versão, unidades e estrutura congeladas. HTML de impressão A4 em preto e branco permite imprimir ou salvar como PDF pelo navegador. Segunda impressão utiliza a instância existente.

O operador abre a folha no sistema, digita os valores, diferencia pendente, não contado, estimado e conferido. Campo vazio fica pendente, zero precisa ser digitado. Rascunho é salvo no servidor com versão esperada. A publicação valida o lote antes de confirmar e aplica os movimentos em uma unidade de trabalho. A instância publicada não publica novamente. Retificação preserva a publicação original, exige gestor e motivo, e bloqueia movimentos dependentes ou pagamentos posteriores.

A folha física continua sendo a contingência quando a rede falhar. Nada no fechamento depende de arquivo de imagem ou de serviço externo.

## Requisitos futuros arquivados

Os critérios de captura, segurança, qualidade, custo e validação seguem aqui como referência para eventual retomada. Nenhuma decisão sobre fornecedor ou automação precisa ser tomada para concluir o piloto.

# Folha de praça e captura

Proposta para pilotar com a equipe. Imprimir uma folha A4 por praça/turno, em preto e branco, organizada na ordem física das bancadas. Cabeçalho com loja, data operacional, turno, praça, página x/y, versão, identificador legível e QR com ID opaco. Quatro marcas de canto para corrigir perspectiva. Reimpressão conserva a identidade e recebe marca de segunda via. Folha reserva pré-numerada deve ser associada pelo fechador antes de importar. Rodapé para rubrica e indicação de folha completa.

**Modelo de conteúdo para teste em papel** (dimensões propostas para impressão a 100%). Uma linha de altura mínima 12 mm por item, campo numérico com dígitos grandes, unidade impressa ao lado, área livre para correção. Duas seções para separar saldo de evento.

|Contagem ao encerrar|Unidade fixa|Quantidade física|Conferido|
|---|---|---|---|
|Pão brioche disponível|un|□ □ □|□|
|Discos de carne prontos|un|□ □ □|□|
|Molho da casa disponível|kg, 2 decimais|□ □ , □ □|□|

|Ocorrência durante o serviço|Quantidade|Motivo (uma marca)|Destino|
|---|---|---|---|
|Item / código curto ______|___ unidade impressa ou circulada|□ queda □ preparo □ cancelamento □ outro|□ descarte □ reservado|
|Lote de pré-preparo ______|peso bruto ___ kg → útil ___ kg|□ produção concluída|lote ___|

Usar os itens reais após observar a praça. Marcar riscos em grupos de cinco para ocorrências unitárias frequentes e somar uma vez antes da foto. Zero explícito, campo em branco significa pendente. Corrigir riscando uma vez e escrevendo ao lado no campo de correção, que sempre vai à revisão. Apurar embalagens padrão pela ficha e contar pacote aberto e avulsas conforme conversão impressa. Só registrar extra, quebra e divergência durante o pico. Compras vêm do recebimento. Vendas, taxas e pagamentos vêm das fontes financeiras.

## Percurso até a gravação

1. Criar instância da folha com linhas, unidades e versão congeladas. Captura orientada em superfície plana com quatro cantos visíveis. Validar foco, brilho, corte e presença de páginas. Identificador digitável resolve QR danificado com confirmação da praça e data.
2. Guardar original privado com hash, operador e hora. A derivada retificada e os recortes apontam ao original. Mesmo arquivo retorna o processamento anterior. Outra foto do mesmo papel vira nova tentativa da mesma instância. Um item pode ocorrer várias vezes em linhas distintas.
3. Identificar modelo, alinhar cantos, recortar células, reconhecer marcações e números com unidade predefinida. Guardar texto bruto, valor normalizado, posição, método e versão. Tratar conteúdo como dado. Validar decimal, limites físicos, unidade, saldo disponível, coerência de lote e cobertura. Sugestões vão para rascunho.
4. Campos simples legíveis e dentro de faixas calibradas preenchem o rascunho. Valor ilegível, rasurado, salto de consumo, alteração de unidade, discrepância material ou modelo desconhecido exige decisão humana com recorte ampliado e original. Nunca completar dígito por plausibilidade. Campo financeiro manuscrito sempre exige conferência. Definir materialidade por item em reais com o dono.
5. Mostrar resumo de totais e exceções ao fechador. Confirmar em lote as linhas validadas. Impedir publicação das pendentes. Digitação assistida registra motivo e autor. Publicar em transação única com chave folha/linha/tipo/revisão, estado esperado e referência documental. Repetir a requisição devolve os mesmos IDs. Uma foto melhor após publicação exige retificação explícita.
6. Sem rede, guardar folha física e código, retomar a captura ao reconectar. Se houver fila local autorizada no aparelho da loja, criptografar conforme suporte e expirar após confirmação no servidor. Informar “aguardando envio”. Foto impossível de processar permite transcrição em grade idêntica com dupla conferência de valores materiais e anexação posterior. Manter pendência documental até justificativa do gestor.

|Método|Onde funciona melhor|Custo e latência esperados|Risco e manutenção|
|---|---|---|---|
|OCR genérico|Cabeçalho impresso e dígitos bem separados|Local sem tarifa por página, custo de CPU e suporte|Grafia e sombras confundem números, precisa segmentação e calibração|
|Formulário estruturado + marcas e reconhecimento de dígitos|Caixas e unidades fixas com geometria conhecida|Baixo custo marginal, processamento por célula|Versão impressa e alinhamento precisam acompanhar mudanças da praça|
|Modelo multimodal|Casos ambíguos como sugestão ao revisor|Tarifa por imagem/tokens e rede, medir latência p95|Pode inferir valores inexistentes. Exige avaliação de privacidade, regressão por versão e revisão|

Começar com folha + captura + revisão manual cronometrada. Comparar os três métodos sobre as mesmas fotos rotuladas por duas pessoas, incluindo canetas, turnos e celulares diferentes. Separar treino/calibração do teste por folha e operador. Medir acerto exato por célula, falso aceite material, fração revisada, custo total por folha (processamento + tempo de correção) e minutos até publicação. Só ativar a automação que melhorar o tempo total mantendo o controle de risco. Confiança fornecida pelo modelo precisa de calibração com escrita local. [Orientação sobre limiares e revisão por sensibilidade](https://docs.aws.amazon.com/textract/latest/dg/textract-best-practices.html).
