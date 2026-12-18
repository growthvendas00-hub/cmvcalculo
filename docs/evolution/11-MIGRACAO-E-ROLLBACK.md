# Transição e recuperação

Plano para execução posterior à aprovação. Identificar primeiro o sistema realmente usado, a revisão do código, as versões do esquema e o responsável por restauração.

1. Inventariar cadastros, unidades, saldos, valores a receber, fichas e fechamentos por loja. Antes de converter, exportar cópia consistente com esquema, arquivos de evidência e manifesto de contagens/checksums. Restaurar em ambiente isolado, confirmar acessos e cronometrar recuperação.
2. Construir mapeamento origem → destino, ID original, conversão e motivo de exceção. Preservar dias publicados e identificar dados sem lastro de custo ou quantidade. Nunca fabricar saldo inicial. Obter inventário de corte e fundo contado com assinatura.
3. Introduzir alterações aditivas testadas em cópia. Backfill por loja/período com checkpoint e chave única. Segunda execução deve produzir delta zero. Quarentenar linhas ambíguas e exibir impacto em dinheiro. Comparar contagens, somas por canal, estoque em unidade base e recebíveis em aberto.
4. Rodar cálculo paralelo somente em leitura. Durante piloto, cada evento tem um único escritor oficial. Comparar ao menos um ciclo de inventário e um de repasse, incluindo fim de semana. Diferenças identificadas exigem explicação nominal e aceite do gestor.
5. Registrar instante de corte e última chave processada. Bloquear escrita concorrente no legado para o mesmo perímetro. Habilitar primeiro uma praça/turno e guardar trilha do período pós-corte.
6. Reverter se houver duplicação, alteração histórica involuntária, acesso indevido ou divergência monetária inexplicada. Suspender novas publicações, preservar originais e fila, desativar função por configuração e exportar eventos posteriores ao corte. Reconciliar e reaplicar no escritor anterior com identificadores idempotentes antes de reabrir. Testar um fechamento e um recebimento com o gestor. Restaurar backup integral apenas em recuperação controlada com reaplicação verificada dos eventos legítimos subsequentes.

Aceite de migração: mapa completo ou exceções explícitas, soma por canal até o centavo, inventário com precisão da unidade, nenhuma duplicidade, arquivos privados acessíveis aos papéis corretos e ensaio de reversão reproduzível. Preservar versões anteriores em consulta e registrar executor, horários, manifestos e decisão em 14-PROGRESSO.

## Implementação e reversão local

Os testes nunca escrevem em data/ do projeto, pois CMV_DATA_DIR aponta para pasta temporária. O primeiro comando aceito no uso local cria state.json a partir dos arquivos legados existentes, mantendo esses arquivos como origem. A aplicação comunica erro se a leitura estiver corrompida. Se houver .writer.lock após desligamento inesperado, inspecionar PID/estado e confirmar que nenhum escritor está ativo antes de retirar o lock; a recuperação precisa preservar state.json e backups.

O backup exportado inclui checksums, vínculos e operações, sem settings. A restauração verifica a forma e referências, e grava cópia anterior antes de substituir. O recibo de comando anterior à restauração é invalidado. A UI registra o novo estado só após resposta do servidor. Para voltar ao legado, preservar e exportar o snapshot novo e reconciliar as movimentações posteriores ao corte com o formato anterior em cópia. Não executar esse procedimento em dados reais sem autorização e ensaio de restauração.
