# Equipe, diárias e custo para operar

## Uso pelos donos

Cadastrar funcionário ou motoboy não cria usuário, não pede senha e não concede acesso ao painel. O formulário antigo de login permanece recolhido em Acessos ao painel, como administração opcional. Os donos registram o trabalho e o pagamento de cada pessoa.

1. Cadastrar nome, função, tipo e valores padrão em Equipe. Funcionário usa diária. Motoboy pode combinar diária, valor por entrega, valor por km e mínimo garantido.
2. Abrir o turno em Hoje. Em Equipe ou Financeiro, selecionar quem trabalhou. Valores padrão são preenchidos. Informar entregas, quilômetros totais do turno, adicional e observação quando aplicáveis. Trocar de pessoa limpa os dados específicos do serviço anterior.
3. Conferir a prévia e registrar o trabalho. Cada pessoa pode ter um registro por turno. Não existe limite de três ou quatro motoboys. Pessoas cadastradas não são lançadas automaticamente.
4. Pagar prepara a obrigação certa no financeiro. Conferir conta e valor antes de registrar a baixa. Aceita pagamento parcial e recusa valor acima do saldo.
5. No fechamento, conferir funcionários, motoboys, custos individuais, total, pago e saldo. Marcar Equipe e diárias conferidas, inclusive quando ninguém do cadastro trabalhou. Salvar a conferência antes de publicar.

## Fórmulas

Funcionário recebe `diária + adicional` no turno. Motoboy recebe

`base = diária + entregas × tarifa_por_entrega + km_totais × tarifa_por_km`

`valor = max(base, mínimo_garantido) + adicional`

O mínimo complementa o subtotal. Não é outra diária somada ao custo. Essa fórmula combinada é uma decisão desta entrega e deve corresponder ao acordo efetivo de cada pessoa. Para diária simples, deixar as outras parcelas em zero. Para entrega ou km sem diária, deixar diária e mínimo em zero quando não se aplicarem.

Valores monetários são persistidos em centavos. Entregas são unidades inteiras. Quilometragem aceita três casas e é persistida também em milésimos de km. A parcela total dos km arredonda uma vez para centavos com aritmética inteira, elevando meio centavo. Não é cálculo de encargos ou folha trabalhista.

Uma diária de R$ 40, cinco entregas a R$ 2 e 10,5 km a R$ 1,50 geram R$ 65,75. Quatro entregas a R$ 3, mínimo de R$ 30 e adicional de R$ 5 geram R$ 35,00, com complemento de R$ 18,00.

## Reconhecimento e prevenção de duplicidade

- Funcionário gera despesa variável com `origem = equipe` e obrigação. Motoboy usa o serviço de entrega existente. Nenhum dos dois modifica CMV de ficha ou consome estoque.
- Custo pertence ao turno do serviço, mesmo sem pagamento. Pagar altera conta e dívida, sem nova despesa. Baixar no dia seguinte não cobra novamente aquele custo no resultado seguinte.
- Dinheiro de clientes em custódia com motoboy permanece separado da remuneração. Prestação de contas e retenção autorizada usam o fluxo financeiro existente.
- Diárias já integram os variáveis. Não repetir o mesmo fato em Despesas, folha física de despesa ou salários mensais rateados. O sistema não deduz, de um total mensal anterior, quais diárias ele contém. O gestor precisa conferir esse rateio.
- A diária padrão é por turno confirmado. Se a mesma pessoa tem diária positiva em outro turno da mesma data, aparece aviso para conferir o acordo e evitar repetição. Dois serviços legítimos não são bloqueados. A quantidade de motoboys é o número de registros do turno, sem escala automática.
- Serviço via cadastro e entregador manual são reconciliados pelo cadastro de entregador. Duplicar o mesmo entregador no turno é recusado. Folhas antigas conservam a fórmula anterior de diária, corridas e adicional. Registrar cada fato uma vez, pelo papel ou pelo cadastro do turno.

O demonstrativo de custo para operar usa

`CMV + variáveis + fixos apropriados + despesas operacionais + despesas financeiras/finais + tributos sobre venda`

Equipe, entregas e taxas já estão nos variáveis. Perdas medidas já integram o CMV. Compras e pagamentos não são somados novamente. Descontos e estornos reduzem receita. Com resultado final apurado, `bruto − descontos − estornos − custo_para_operar = resultado_final`.

Sem CMV ou fixos, o total fica pendente. Estimativas e outras pendências são identificadas. Resultados soma os turnos do período, incluindo mais de um na mesma data. Fechamentos anteriores ao indicador permanecem intactos e não recebem zero inventado.

## Dados, permissões e correções

`operacao.pessoas[]` contém ID, versão, nome, função, tipo, ativo, diária, tarifa por corrida, tarifa por km, garantia e vínculo opcional com entregador. Não contém credencial e é independente de `settings.usuarios`.

O serviço congela nome, função, versão e valores usados. Funcionário fica em `turno.despesas[]`, motoboy em `turno.entregas[]`. `pessoa_id` liga o cadastro. `resultado.teamRows` demonstra valor, pago e saldo na revisão. `staffCost`, `deliveryCost`, `teamCost` e `custo_funcionar` são derivados. Fechamento congela esses valores. Alterar o cadastro não reescreve serviços ou resultados anteriores. A posição histórica da dívida é preservada mesmo depois da baixa.

Somente gestor mantém pessoas. Gestor e fechador registram serviços e pagamentos conforme permissões financeiras anteriores. Cozinha não recebe pessoas, remuneração ou resultados pela API. Nenhum acesso é criado automaticamente.

Alterar cadastro exige versão atual. Serviço com versão anterior do combinado é recusado para reconferência. Valores diferentes do padrão exigem observação. Novas rotas usam a transação e idempotência existentes. Retificação guarda original na auditoria e bloqueia remoção de serviço com pagamento vinculado. Primeiro é necessário corrigir o movimento associado, com motivo.

Rotas adicionadas incluem `POST /api/operacao/pessoas`, `PUT /api/operacao/pessoas/:id` e `POST /api/operacao/turnos/:id/equipe`. Entregas manuais mantêm a rota anterior, com campos opcionais de km e garantia. Backups incluem e validam pessoas, valores e referências. Nenhuma migração ou importação de pessoas reais foi executada.

## Validação e continuidade

Em 21/12/2026, 35 testes Node aprovados. `test/equipe.test.js` verifica fórmula e mínimo, milésimos e centavos, valores inválidos, cadastro sem login, idempotência, três e quatro motoboys, tributos sem dupla contagem, pagamentos parciais e posteriores, histórico, versões, backup e isolamento da cozinha.

Os roteiros anteriores de navegador passaram, com 18 telas em duas larguras, 215 controles e 85 opções no percurso ampliado. O novo `scripts/browser-equipe.js` passou com cadastro pelos donos, senha recolhida, um funcionário e quatro motoboys, troca sem dados cruzados, pagamento parcial, fechamento, histórico e período. Larguras de 1440 e 390 px, sem erros de página ou overflow. Todos os ensaios usam bancos locais descartáveis, sem dados de teste na produção.

Arquivos principais incluem `public/js/remuneracao.js`, compartilhado com o servidor, `public/js/equipe.js`, `src/core/operacao.js`, `src/api/operacao.js`, `public/js/operacao.js` e a validação adicional de backup. Não há nova dependência de execução.

Para reverter, preservar o banco. Funcionários usam despesas variáveis compreendidas pela versão anterior, e motoboys conservam valor monetário consolidado. Reverter a interface não estorna pagamentos ou custos. Evitar editar os novos cadastros pela versão anterior. Revalidar fechamento após retorno. Nunca restaurar um banco antigo para desfazer apresentação.
