# StudioBurguer · gestão operacional

Comece pelo [mapa do sistema](MAPEAMENTO-SISTEMA.md) e veja a [validação da versão](docs/evolution/18-VALIDACAO.md). Na Vercel de produção são obrigatórios STUDIO_REDIS_URL e STUDIO_REDIS_TOKEN exclusivos do ambiente. Para ativar uma base nova, defina STUDIO_SETUP_CODE aleatório no servidor, com pelo menos 24 caracteres. Nunca publique valores dessas variáveis.

Aplicação Express e HTML/CSS/JS com módulos de ingredientes, fichas, preparos, custo por produto, estoque e gestão organizada por turno.

## Executar localmente

Node.js 18 ou superior. Na pasta do projeto:

```powershell
npm ci
npm start
```

Abra http://localhost:3001. No primeiro acesso defina a senha do gestor (mínimo oito caracteres). A seção Equipe permite criar acessos individuais de cozinha e fechamento. O gestor acessa Cadastros e gestão para os módulos administrativos. Use Gestor ou o nome cadastrado no login.

## Fluxo diário

1. Abra o turno com data operacional, responsável e fundo contado.
2. Configure modelos de folhas e gere as instâncias do turno. Imprima pelo navegador em A4 ou salve como PDF.
3. Transcreva as folhas em rascunhos e publique após conferência. Registre compras, recebimentos e ocorrências avulsas pelos módulos do turno.
4. Consolide Anota Aí, iFood e Chef Mio manualmente, registre entregadores, gastos e pagamentos, e concilie os repasses.
5. Confirme o caixa, custos e cobertura do CMV. Publique uma versão do fechamento. Consulte resultados e obrigações.

Fotografia, OCR e integrações automáticas de pedidos foram adiados. A escrita por WhatsApp está suspensa nesta versão enquanto não houver homologação do canal.

## Persistência e ensaios

Localmente, state.json é o snapshot transacional em data/. Os arquivos JSON legados são lidos como base inicial quando o snapshot não existe. O servidor usa revisão otimista, escrita atômica e idempotência. Defina CMV_DATA_DIR para testar com uma pasta separada. Em hospedagem com KV, o adaptador usa a chave cmv:db e compare-and-set atômico; configuração e teste em banco descartável são necessários antes de implantar. Hospedagem sem armazenamento durável não aceita operações.

```powershell
npm test
```

O teste usa pasta temporária, servidor efêmero e dados fictícios. Opcionalmente, com Playwright instalado/disponível, execute npm run test:browser. STUDIO_PLAYWRIGHT indica o caminho do módulo, STUDIO_CHROME o executável e STUDIO_SCREENSHOTS o destino das capturas.

A implantação em ambiente real, a recuperação do KV, a política financeira e o piloto de cozinha dependem de validação dos responsáveis. Consulte [progresso](docs/evolution/14-PROGRESSO.md) e [regras de negócio](docs/evolution/06-REGRAS-DE-NEGOCIO.md).
## StudioBurguer · Estoque e CMV

1. Em **Ingredientes**, cadastre preços e unidades. Para usar a lista padrão, marque apenas itens reais. Em **Estoque**, informe saldos e mínimos. A entrada inicial não representa pagamento.
2. Monte as **Fichas técnicas**. Informe quantidades em g, ml ou unidades. O fator de correção multiplica a quantidade líquida para obter a bruta. Use a opção de preparo para receitas com rendimento próprio. Se uma embalagem já está na lista de ingredientes, deixe seu custo adicional zerado.
3. Em **Calculadora CMV**, escolha uma ficha ou simule livremente. A base percentual é o preço menos desconto. A meta de contribuição considera taxas, tributos e extras. O rateio entra depois da contribuição. As metas iniciais são exemplos. A projeção não substitui a apuração financeira.
4. Abra o turno. Em **Estoque**, conte e publique a abertura antes de qualquer movimento, inclusive para itens zerados. A contagem inicial fora de turno não substitui a abertura do turno. Se já usa modelos de abertura e fechamento, evite duplicar as mesmas linhas. Gere outra folha para o próximo grupo se houver mais de 150 itens.
5. Em **Recebimentos**, registre a nota por item. Para um novo insumo, cadastre a categoria e a equivalência do pacote, por exemplo um fardo de 50 un. Conte a abertura antes do primeiro recebimento. Registre perdas em uma única origem. Produção transforma matéria-prima em preparo.
6. Lance totais dos canais manualmente no Financeiro. Em **Real × teórico**, registre unidades vendidas por produto para comparar o consumo. Salvar refaz a referência nas condições atuais das fichas e guarda a versão anterior. O mix não altera receita nem estoque. O teórico de insumos exclui o campo de embalagem adicional. O medido inclui itens efetivamente controlados no estoque. Registre embalagens sem estoque como despesa variável pelo uso, uma única vez.
7. Publique a contagem final depois das movimentações e confira o estoque em **Fechamento**. Investigue diferenças de consumo por preço, rendimento, perda ou composição do mix. O resultado sem cobertura completa é parcial. Use o botão Atualizar para ler lançamentos feitos em outro aparelho.

### Custo completo opcional

Na Calculadora CMV, ligue **Custo completo** para informar as despesas mensais e o volume de produtos vendidos pela loja inteira. Também é possível selecionar e importar um mês de **Custos fixos**. Os valores são copiados para a simulação e não são gravados de volta. Ao desligar, a calculadora recupera o campo manual de fixos por produto.

O custo completo soma CMV, comissão, impostos, extras e a parcela das despesas mensais por unidade. O preço sugerido cobre as metas de CMV, contribuição e margem após despesas, considerando o desconto informado. A projeção usa a parcela sem arredondamento intermediário. O rateio é uniforme por unidade, independentemente do tipo de produto. Para reutilizar os valores em outro acesso, cadastre o mês em **Custos fixos**.

### Verificação local

Use `npm test` e `npm run test:browser`. Os testes abrem bancos descartáveis. Para navegador, disponibilize Playwright no ambiente de testes (ou indique `STUDIO_PLAYWRIGHT`) e Chrome via `STUDIO_CHROME`. A suíte verifica o fluxo de fechamento, estoque e CMV, ações principais, presença dos manipuladores, opções dos seletores e obstrução dos botões. Não faz envios externos.
