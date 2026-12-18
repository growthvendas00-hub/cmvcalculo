'use strict';

// ═══════════════════════════════════════════════════════════════
// CONTROLE DE ESTOQUE
// ───────────────────────────────────────────────────────────────
// O estoque de cada ingrediente é guardado SEMPRE na unidade base
// (g / ml / un), igual ao custo. Assim "5 kg" viram 5000 g e o
// valor parado em estoque = quantidade_base × custo_base.
//
// Movimentos:
//   entrada → compra ou reposição (soma ao estoque)
//   saida   → perda, quebra, consumo (subtrai do estoque)
//   ajuste  → contagem de inventário (define o valor absoluto)
// ═══════════════════════════════════════════════════════════════

const storage = require('./storage');
const units = require('./units');
const { arredondar } = require('./cmv');
const { v4: uuidv4 } = require('uuid');

// Converte um custo por unidade base para a quantidade "amigável" (kg/L/un)
function exibFator(unidadeBase) {
  return units.UNIDADE_EXIBICAO[unidadeBase]?.fator || 1;
}

// Quantidade base atual do ingrediente (tolerante a campo ausente/legado)
function estoqueAtual(ing) {
  const v = Number(ing.estoque_atual);
  return Number.isFinite(v) ? v : 0;
}

function estoqueMinimo(ing) {
  const v = Number(ing.estoque_minimo);
  return Number.isFinite(v) ? v : 0;
}

// Situação do item para a lista de compras
function situacao(atual, minimo) {
  if (atual <= 0) return { classe: 'zerado', rotulo: 'Sem estoque' };
  if (minimo > 0 && atual <= minimo) return { classe: 'baixo', rotulo: 'Abaixo do mínimo' };
  return { classe: 'ok', rotulo: 'Em estoque' };
}

// Monta a visão de estoque de um ingrediente (quantidade, valor, situação)
function visaoIngrediente(ing) {
  const atual = estoqueAtual(ing);
  const minimo = estoqueMinimo(ing);
  const custo_base = Number(ing.custo_estoque_base ?? ing.custo_base) || 0;
  const val=valorEstoque(ing);
  const valor_estoque = val===null?0:val/100;
  const ex = units.exibicao(custo_base, ing.unidade_base); // unidade amigável p/ exibir
  const exFator = units.UNIDADE_EXIBICAO[ing.unidade_base]?.fator || 1;
  const s = situacao(atual, minimo);

  // Equivalente em embalagens (ex.: 2040 g / 340 = 6 latas)
  const conteudoEmb = units.conteudoBaseEmbalagem(ing.embalagem);
  const estoque_embalagem = conteudoEmb > 0 ? arredondar(atual / conteudoEmb, 2) : null;

  return {
    id: ing.id,
    nome: ing.nome,
    unidade_base: ing.unidade_base,
    unidade_exibicao: ex.unidade,
    fator_exibicao: exFator,                 // base × fator? não: base / fator p/ exibir
    custo_base,
    tem_preco: custo_base > 0,
    estoque_base: atual,
    minimo_base: minimo,
    // valores "amigáveis" para exibir (kg/L/un)
    estoque_exibicao: arredondar(atual / exFator, 3),
    minimo_exibicao: arredondar(minimo / exFator, 3),
    valor_estoque,
    situacao: s.classe,
    situacao_rotulo: s.rotulo,
    // embalagem (compra por pacote, uso por g/ml/un)
    embalagem: ing.embalagem || null,
    conteudo_embalagem_base: conteudoEmb || null,
    estoque_embalagem,
  };
}

// O saldo contábil é um inteiro de centavos. A distribuição proporcional
// usa milésimos da unidade base e devolve todo resíduo quando o saldo zera.
function valorEstoque(ing) {
  if(Number.isSafeInteger(ing.estoque_valor_centavos))return ing.estoque_valor_centavos;
  const qtd=estoqueAtual(ing);
  if(qtd===0)return 0;
  if(ing.estoque_valor_centavos===null)return null;
  const custo=Number(ing.custo_estoque_base??ing.custo_base);
  return custo>0&&Number.isSafeInteger(Math.round(qtd*custo*100))?Math.round(qtd*custo*100):null;
}
function proporcional(valor,parte,total) {
  const numerator=BigInt(valor)*BigInt(Math.round(parte*1000));
  const denominator=BigInt(Math.round(total*1000));
  return denominator>0n?Number((numerator+denominator/2n)/denominator):0;
}
// Aplica um movimento e retorna o ingrediente atualizado + registro salvo
function aplicarMovimento({ ingrediente_id, tipo, quantidade, unidade, motivo, natureza, lote_id, turno_id, folha_id, custo_base_evento, valor_evento_centavos, estoque_valor_destino_centavos }) {
  const ing = storage.buscarIngredientePorId(ingrediente_id);
  if (!ing) return { erro: 'Ingrediente não encontrado.' };

  const tiposValidos = ['entrada', 'saida', 'ajuste', 'contagem'];
  if (!tiposValidos.includes(tipo)) return { erro: 'Tipo de movimento inválido.' };

  const qtd = Number(quantidade);
  if (quantidade === '' || quantidade == null || !Number.isFinite(qtd) || !(qtd >= 0) || (!['ajuste','contagem'].includes(tipo) && qtd <= 0)) {
    return { erro: 'Informe uma quantidade válida.' };
  }

  // Converte a quantidade informada para a unidade base (aceita embalagem)
  const un = unidade || ing.unidade_base;
  const convertido = units.converterParaBase(qtd, un, ing.unidade_base, ing.embalagem);
  if (convertido === null) {
    return { erro: `Unidade incompatível: "${ing.nome}" é medido em ${ing.unidade_base}.` };
  }
  const qtdBase = arredondar(convertido, 3);

  const anterior = estoqueAtual(ing);
  if(anterior<0||!Number.isSafeInteger(Math.round(anterior*1000)))return {erro:'Saldo anterior inválido.'};
  let novo;
  if (tipo === 'entrada') novo = anterior + qtdBase;
  else if (tipo === 'saida') novo = anterior - qtdBase;
  else novo = qtdBase; // ajuste = valor absoluto contado

  if (novo < 0 || !Number.isFinite(novo)) return { erro: 'Saldo insuficiente ou quantidade inválida para ' + ing.nome + '.' };
  novo = arredondar(novo, 3);

  if(!Number.isSafeInteger(Math.round(novo*1000)))return {erro:'Quantidade excede o limite suportado.'};
  const antesValor=valorEstoque(ing),delta=arredondar(novo-anterior,3);
  const custoAntes=Number(ing.custo_estoque_base??ing.custo_base)||0;
  let afterValue=antesValor;
  if(estoque_valor_destino_centavos!==undefined)afterValue=estoque_valor_destino_centavos;
  else if(antesValor!==null){
    if(delta<0){
      const removed=valor_evento_centavos??proporcional(antesValor,-delta,anterior);
      if(!Number.isSafeInteger(removed)||removed<0||removed>antesValor)return {erro:'Valoração incompatível com o saldo.'};
      afterValue=antesValor-removed;
    }else if(delta>0){
      const cost=Number(custo_base_evento??custoAntes);
      const amount=valor_evento_centavos??(cost>0?Math.round(delta*cost*100):null);
      afterValue=amount===null?null:antesValor+amount;
    }
  }
  if(novo===0&&afterValue!==null&&afterValue!==0)return {erro:'A operação zeraria a quantidade com valor residual. Confira a devolução.'};
  if(afterValue!==null&&(!Number.isSafeInteger(afterValue)||afterValue<0))return {erro:'Valoração de estoque inválida.'};
  const deltaValor=antesValor===null||afterValue===null?null:afterValue-antesValor;
  ing.estoque_atual = novo;
  ing.estoque_valor_centavos=novo===0?0:afterValue;
  if(afterValue!==null&&novo>0)ing.custo_estoque_base=afterValue/100/novo;
  ing.ultima_atualizacao = new Date().toISOString();
  storage.salvarIngrediente(ing);

  const registro = {
    id: uuidv4(),
    ingrediente_id,
    ingrediente_nome: ing.nome,
    tipo,
    quantidade_base: ['ajuste','contagem'].includes(tipo) ? arredondar(novo - anterior, 3) : qtdBase,
    unidade_base: ing.unidade_base,
    estoque_antes: anterior,
    estoque_depois: novo,
    custo_base: deltaValor!==null&&delta!==0?Math.abs(deltaValor)/100/Math.abs(delta):(custo_base_evento??custoAntes),
    valor_movimento_centavos:deltaValor,estoque_valor_antes_centavos:antesValor,estoque_valor_depois_centavos:afterValue,
    natureza, lote_id, turno_id, folha_id,
    custo_estoque_antes:custoAntes,
    motivo: (motivo || '').trim() || null,
    data: new Date().toISOString(),
  };
  storage.salvarMovimento(registro);

  return { ingrediente: ing, movimento: registro };
}

// ───────────────────────────────────────────────────────────────
// CONTAGEM (inventário inicial + conferência de fechamento)
// ───────────────────────────────────────────────────────────────
// Fluxo de hamburgueria:
//   • 1º dia → INVENTÁRIO INICIAL: conta tudo e preenche a base.
//   • Todo fim de expediente → CONFERÊNCIA: conta o que sobrou.
//
// O consumo do período = (estoque do sistema antes da contagem) − (contado).
// Como as compras já entram no estoque na hora, esse número embute
// vendas + perdas/quebras. É o "saiu do estoque hoje".
// Se o contado for MAIOR que o sistema, registramos como sobra
// (provável entrada não lançada), sem virar consumo negativo.

function registrarContagem({ itens, tipo, observacao, turno_id, folha_id }) {
  if (!Array.isArray(itens) || itens.length === 0) {
    return { erro: 'Nenhum item informado para a contagem.' };
  }

  const vistos = new Set();
  for (const item of itens) {
    const ing = storage.buscarIngredientePorId(item.ingrediente_id);
    if (!ing || vistos.has(item.ingrediente_id)) return {erro:'Item ausente ou duplicado na contagem.'};
    vistos.add(item.ingrediente_id);
    if (item.contado === '' || item.contado == null || units.converterParaBase(item.contado,item.unidade||ing.unidade_base,ing.unidade_base,ing.embalagem) === null) return {erro:'Quantidade ou unidade inválida para '+ing.nome+'.'};
  }
  const houvePrimeira = !!storage.ultimaContagem();
  const tipoFinal = tipo || (houvePrimeira ? 'diaria' : 'inicial');
  const agora = new Date().toISOString();

  const detalhe = [];
  let valor_consumo = 0;     // R$ que saiu do estoque (consumo + perdas)
  let valor_contado = 0;     // R$ parado após a contagem
  let valor_sobra = 0;       // R$ de sobra (contado > sistema)

  for (const item of itens) {
    const ing = storage.buscarIngredientePorId(item.ingrediente_id);
    if (!ing) return {erro:"Ingrediente não encontrado."};

    const un = item.unidade || ing.unidade_base;
    const contadoNum = Number(item.contado);
    if (!(contadoNum >= 0)) {
      return { erro: `Quantidade inválida para "${ing.nome}".` };
    }
    const convertido = units.converterParaBase(contadoNum, un, ing.unidade_base, ing.embalagem);
    if (convertido === null) {
      return { erro: `Unidade incompatível com "${ing.nome}".` };
    }
    const contadoBase = arredondar(convertido, 3);
    const antes = estoqueAtual(ing);
    const diff = arredondar(antes - contadoBase, 3); // positivo = saiu
    const custo_base = Number(ing.custo_base) || 0;

    const result=aplicarMovimento({ingrediente_id:ing.id,tipo:'contagem',quantidade:contadoBase,unidade:ing.unidade_base,turno_id,folha_id,natureza:tipoFinal==='inicial'?'inventario_abertura':'contagem',motivo:tipoFinal==='inicial'?'Inventário inicial':'Conferência de fechamento'});
    if(result.erro)return result;
    const deltaValor=result.movimento.valor_movimento_centavos;
    const consumoValor=deltaValor===null?0:Math.max(0,-deltaValor)/100;
    const sobraValor=deltaValor===null?0:Math.max(0,deltaValor)/100;
    const fator=exibFator(ing.unidade_base);
    valor_consumo+=consumoValor;
    valor_sobra+=sobraValor;
    valor_contado+=(result.ingrediente.estoque_valor_centavos??0)/100;

    detalhe.push({
      ingrediente_id: ing.id,
      nome: ing.nome,
      unidade_base: ing.unidade_base,
      unidade_exibicao: units.exibicao(custo_base, ing.unidade_base).unidade,
      sistema_exibicao: arredondar(antes / fator, 3),
      contado_exibicao: arredondar(contadoBase / fator, 3),
      diferenca_exibicao: arredondar(diff / fator, 3),
      consumo_valor: consumoValor,
      sobra_valor: sobraValor,
    });
  }

  const contagem = {
    id: uuidv4(),
    tipo: tipoFinal,
    data: agora,
    observacao: (observacao || '').trim() || null,
    total_itens: detalhe.length,
    valor_consumo: arredondar(valor_consumo, 2),
    valor_sobra: arredondar(valor_sobra, 2),
    valor_contado: arredondar(valor_contado, 2),
    itens_com_consumo: detalhe.filter(d => d.consumo_valor > 0).length,
    detalhe,
  };
  storage.salvarContagem(contagem);
  return { contagem };
}

// Visão geral do estoque (lista + totais + lista de compras + status de contagem)
function panorama() {
  const itens = storage.listarIngredientes().map(visaoIngrediente);

  const valor_total = arredondar(itens.reduce((s, i) => s + i.valor_estoque, 0), 2);
  const lista_compras = itens
    .filter(i => i.situacao !== 'ok')
    .sort((a, b) => {
      const ordem = { zerado: 0, baixo: 1 };
      return (ordem[a.situacao] - ordem[b.situacao]) || a.nome.localeCompare(b.nome, 'pt-BR');
    });

  itens.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const ultima = storage.ultimaContagem();
  const semPreco = itens.filter(i => !i.tem_preco).map(i => i.nome);

  return {
    itens,
    valor_total_estoque: valor_total,
    total_itens: itens.length,
    itens_zerados: itens.filter(i => i.situacao === 'zerado').length,
    itens_abaixo_minimo: itens.filter(i => i.situacao === 'baixo').length,
    lista_compras,
    sem_preco: semPreco,
    ja_fez_contagem: !!ultima,
    ultima_contagem: ultima ? { data: ultima.data, tipo: ultima.tipo, valor_consumo: ultima.valor_consumo } : null,
  };
}

// ───────────────────────────────────────────────────────────────
// CONSUMO DO DIA — "quanto saiu (R$) do estoque hoje?"
// Soma as SAÍDAS do dia + o consumo apurado nas CONTAGENS do dia
// (quantidade_base negativa = sistema tinha mais do que o contado).
// Ajustes ficam de fora: são correção de inventário, não consumo.
// Valor usa o custo gravado no movimento (preço da época); movimentos
// antigos sem esse campo usam o custo atual do ingrediente.
// ───────────────────────────────────────────────────────────────
const OFFSET_SP = '-03:00';

function consumoDoDia(dataYMD) {
  const anulados = new Set((storage.lerOperacao().folhas||[]).flatMap(f=>
    (f.publicacoes||[]).filter(p=>p.retificacao).flatMap(p=>p.movimentos)));
  const inicio = new Date(`${dataYMD}T00:00:00.000${OFFSET_SP}`).getTime();
  const fim = inicio + 24 * 60 * 60 * 1000;

  const porIng = new Map(); // ingrediente_id → acumulado
  let valor_saidas = 0, valor_contagens = 0, total_movimentos = 0;

  for (const m of storage.listarMovimentos()) {
    const t = new Date(m.data).getTime();
    if (!(t >= inicio && t < fim)) continue;

    let qtdSaiu = 0; // na unidade base, positivo = saiu
    if (anulados.has(m.id)||['transformacao','inventario_abertura','devolucao','retificacao'].includes(m.natureza)) continue;
    if (m.tipo === 'saida') qtdSaiu = Number(m.quantidade_base) || 0;
    else if (m.tipo === 'contagem' && Number(m.quantidade_base) < 0) qtdSaiu = -Number(m.quantidade_base);
    else continue;
    if (!(qtdSaiu > 0)) continue;

    const ing = storage.buscarIngredientePorId(m.ingrediente_id);
    const custo = Number.isFinite(Number(m.custo_base)) && Number(m.custo_base) > 0
      ? Number(m.custo_base)
      : (Number(ing?.custo_base) || 0);
    const valor = Number.isSafeInteger(m.valor_movimento_centavos)?Math.abs(m.valor_movimento_centavos)/100:qtdSaiu*custo;

    total_movimentos++;
    if (m.tipo === 'saida') valor_saidas += valor; else valor_contagens += valor;

    const chave = m.ingrediente_id;
    const acc = porIng.get(chave) || {
      ingrediente_id: chave,
      nome: ing?.nome || m.ingrediente_nome || '(removido)',
      unidade_base: m.unidade_base || ing?.unidade_base || 'g',
      quantidade_base: 0,
      valor: 0,
    };
    acc.quantidade_base += qtdSaiu;
    acc.valor += valor;
    porIng.set(chave, acc);
  }

  const itens = [...porIng.values()]
    .map(i => {
      const fator = exibFator(i.unidade_base);
      return {
        ...i,
        quantidade_base: arredondar(i.quantidade_base, 3),
        quantidade_exibicao: arredondar(i.quantidade_base / fator, 3),
        unidade_exibicao: units.UNIDADE_EXIBICAO[i.unidade_base]?.unidade || i.unidade_base,
        valor: arredondar(i.valor, 2),
      };
    })
    .sort((a, b) => b.valor - a.valor);

  return {
    data: dataYMD,
    valor_total: arredondar(valor_saidas + valor_contagens, 2),
    valor_saidas: arredondar(valor_saidas, 2),
    valor_contagens: arredondar(valor_contagens, 2),
    total_movimentos,
    itens,
  };
}

module.exports = {
  estoqueAtual,
  valorEstoque,
  estoqueMinimo,
  visaoIngrediente,
  aplicarMovimento,
  registrarContagem,
  panorama,
  consumoDoDia,
};
