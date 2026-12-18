# StudioBurguer · Plano de evolução operacional

O sistema já responde quanto custa produzir uma ficha e quanto dinheiro entrou ou saiu. A lacuna está em provar, para um turno, quanto foi vendido, quanto estoque foi consumido e quanto resultado ficou depois de custos e despesas. O fechamento proposto começa com uma linha manual para cada um dos três canais e a folha preenchida na praça. O operador detalha taxas, ajustes e meios de recebimento conforme o relatório disponível.

**Por que começar pelos dados.** A contagem atual abre com o saldo esperado e pode aceitar linhas sem observação física. Uma saída de cinco unidades sobre saldo de duas grava cinco de consumo. Na produção, o movimento de transformação pode entrar novamente como consumo quando o preparo é utilizado. O resumo financeiro chama saldo de caixa de lucro ou prejuízo. Uma falha do KV pode devolver sucesso ao cliente. Evidências, gravidade e ordem de correção estão em 01.

**O que preservar.** Conversões entre compra e uso, embalagem, ficha com fator de correção e bloqueio por falta de preço, rendimento de preparos, histórico de custo/movimento, estoque mínimo, lista de compras, backup e auditoria existentes. Manter Express e frontend atual como base para introduzir telas por tarefa.

**Uma noite de operação.** Na abertura, o fechador conta fundo e entrega uma folha por praça. Durante o serviço a cozinha anota exceções e lotes. Ao final conta os itens definidos, transcreve os valores da folha gerada e resolve as pendências. O fechador lança Anota Aí, iFood e Chef Mio em linhas manuais exclusivas, registra entregadores, compara dinheiro contado e previsto e publica uma revisão. O dono vê resultado gerencial, cobertura do CMV, recebíveis e divergências, com acesso à origem de cada número.

**Ordem e prontidão.** O protótipo em papel pode ser avaliado desde o início. A implementação começa com caracterização e gravação confiável, segue para estoque e turno, folha com transcrição manual, grade financeira, cálculo e fechamento. Fotografia, OCR e integrações ficam para uma etapa futura independente. A implementação local está autorizada. Entrada oficial em operação depende de ensaio de restauração, política financeira validada e um ciclo de inventário e repasse conciliado. A estimativa diária pode ser útil mesmo quando a contagem completa só ocorre semanalmente.

## Índice de trabalho

- [01 · Auditoria técnica e matriz de riscos](01-AUDITORIA-TECNICA.md)
- [02 · Auditoria operacional e pesquisa](02-AUDITORIA-OPERACIONAL.md)
- [03 · Arquitetura proposta](03-ARQUITETURA-PROPOSTA.md)
- [04 · Jornada de abertura a fechamento](04-FLUXOS-OPERACIONAIS.md)
- [05 · Papel, foto e revisão](05-SISTEMA-FISICO-DIGITAL.md)
- [06 · Regras e exemplos financeiros](06-REGRAS-DE-NEGOCIO.md)
- [07 · Modelo de dados](07-MODELAGEM-DE-DADOS.md)
- [08 · Telas e design system](08-UX-UI-DESIGN-SYSTEM.md)
- [09 · Tarefas, dependências e aceite](09-PLANO-DE-IMPLEMENTACAO.md)
- [10 · Testes e validação crítica](10-TESTES-E-VALIDACAO.md)
- [11 · Migração e retorno](11-MIGRACAO-E-ROLLBACK.md)
- [12 · Riscos e decisões da loja](12-RISCOS-E-PENDENCIAS.md)
- [13 · Guia para o agente implementador](13-GUIA-DO-AGENTE-IMPLEMENTADOR.md)
- [14 · Progresso e continuidade](14-PROGRESSO.md)
