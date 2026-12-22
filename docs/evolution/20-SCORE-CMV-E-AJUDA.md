# Score de CMV e dicas de ajuda

## Finalidade

Comparar o CMV de cada produto com uma meta explícita durante o cadastro, na simulação e na revisão do cardápio. O indicador é gerencial. Não substitui o cálculo de contribuição, resultado operacional ou fechamento.

## Regras

- Campo opcional de dados `ficha.meta_cmv`, em percentual, maior que zero e menor que 100. Cadastros anteriores usam 30 até receberem uma meta própria. Alterações passam pelo fluxo existente de rascunho e confirmação. Atualização feita por cliente antigo preserva a meta já salva.
- Até a meta, estado Dentro da meta. Acima da meta e até cinco pontos percentuais adicionais, Atenção à meta. Acima disso, Acima da faixa. Exemplo inicial, até 30%, acima de 30% até 35%, acima de 35%.
- Score de 0 a 100 calculado por `min(100, floor(meta / percentual_CMV × 100))`. O percentual é apresentado e classificado com duas casas. CMV a partir de 100% tem score zero e aviso de que o custo consome toda a venda.
- Dados incompletos, CMV zero ou negativo, valores não finitos e metas inválidas deixam o score pendente. A prévia não aprova uma receita que ainda tenha uma linha sem ingrediente, quantidade, fator ou preço válidos.
- CMV abaixo de 15% acrescenta um aviso para conferir custos e porções. Esse limiar é uma escolha de produto para revisão, sem classificação de fraude ou prova de erro.
- Preço para atingir a meta é `custo_direto / (meta / 100)`, arredondado para cima em centavos. A calculadora acrescenta novamente o desconto informado ao preço sugerido, preservando sua fórmula existente. O preço de referência por CMV pode ser insuficiente para pagar taxas e despesas.
- No cadastro, o custo direto continua sendo ingredientes corrigidos por rendimento e embalagem adicional. Fixos permanecem separados. O score não modifica preço, custo, estoque, caixa ou revisões de fechamento.
- A calculadora usa a venda após desconto como base, mostra contribuição real e destaca contribuição abaixo da meta, zerada ou negativa, mesmo com score favorável. A simulação não salva alterações na ficha.

## Onde aparece

1. Criação e edição da ficha, com meta editável e prévia imediata.
2. Lista de fichas, com score, percentual, meta, contadores e filtro para atenção/alerta, dentro da meta ou dados a revisar. Rascunhos não recebem score confirmado.
3. Detalhamento de CMV, com preço de referência e explicação da fórmula.
4. Calculadora simples e completa. Ao selecionar produto, a meta vem da ficha. No modo completo, campos preservados da simulação continuam preservados ao trocar produto.
5. Relatório CMV por produto, com score no cabeçalho e detalhe expandido. A média aritmética foi rotulada como média das fichas sem ponderar vendas, para evitar confusão com o CMV realizado.

Não foi aplicado um score genérico a fechamentos antigos. A receita líquida, a cobertura física e a estratégia do mix exigem interpretação própria. Seus valores históricos permanecem intactos.

## Fundamentação e limitações

Consulta em 21/12/2026 ao [artigo colaborativo da Comunidade Sebrae PR](https://www.sebraepr.com.br/comunidade/artigo/entendendo-o-cmv-de-restaurante-como-fazer-o-calculo-e-sua-importancia), de 02/10/2024, apresenta 25–35% como referência e exemplifica precificação com meta de 30%. A página identifica autoria de colaborador e informa que o conteúdo é de terceiros. Não foi tratada como norma técnica ou comprovação de lucro.

A meta inicial de 30%, a tolerância de cinco pontos, o score e o aviso abaixo de 15% são decisões explícitas de produto. Não são um índice certificado do setor. Cada dono deve ajustar a meta por categoria e produto, conferindo comissão, impostos, entrega, volume e estrutura de despesas. Não há base para prometer uma margem líquida saudável apenas pelo CMV.

## Dicas de ajuda

A dica herdava texto escuro do tema novo e conservava fundo escuro do tema antigo. O componente agora define fundo branco, texto escuro e borda própria, sem depender dessa combinação. Usa a altura real do conteúdo e o tamanho da janela para se posicionar.

Interações disponíveis por mouse, foco, Enter, Espaço e toque. Escape fecha. A dica permanece visível ao mover o mouse para o texto. Ícones estáticos e adicionados dinamicamente recebem foco e nome acessível. O texto é associado por `aria-describedby`. Scroll e redimensionamento encerram a dica para evitar conteúdo flutuando em posição errada.

## Validação desta entrega

Em 21/12/2026, 33 testes Node aprovados. Incluem limites exatos das faixas, meta diferente de 30%, dados ausentes, percentual não finito, arredondamento do preço para cima, persistência da meta, atualização por cliente anterior e contribuição negativa mesmo com CMV favorável.

Os dois roteiros de navegador concluíram em banco local descartável. O percurso ampliado cobriu 18 telas em duas larguras, 202 controles visíveis e 83 opções. Meta de 25% salva e recuperada na ficha e na calculadora, filtro sem resultados e filtro com alerta, edição ao vivo e simulação com contribuição negativa foram exercitados. A dica do mês foi verificada com mouse, foco, Escape e clique em 390 px. Contraste calculado acima de 4,5 para 1. Capturas desktop e móvel inspecionadas. Não houve erro de página ou overflow nos percursos testados.

Nenhum dado de teste foi enviado ao Redis de produção. Sem nova dependência de execução ou alteração no arquivo de lock. Playwright foi instalado localmente sem gravação no manifesto para executar a verificação.

## Arquivos e reversão

Regras únicas em `public/js/cmv-score.js`, reutilizadas por `src/core/cmv.js`. Persistência em `src/api/routes.js`. Apresentação em `public/js/app.js`, `public/js/studio.js`, `public/index.html` e `public/css/studio.css`. Testes de domínio e API em `test/cmv-score.test.js`, e cenários visuais em `scripts/browser-studio.js`.

Não exige migração. Para reversão, republicar a versão anterior. O campo adicional pode continuar salvo sem afetar o leitor anterior. Não apagar fichas ou restaurar um banco para reverter apresentação.
