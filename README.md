# StudioBurguer · gestão operacional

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
