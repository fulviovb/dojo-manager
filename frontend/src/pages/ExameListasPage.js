import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Faixa, btnPrimario } from '../components/exame/ui';
import {
  moeda, formatData, filtrar, ordenar, FILTROS_VAZIOS, SITUACAO, INSCRICAO, textoCarencia, textoPedido, ativos, pendentes, saldoTotal, diasAtraso, consolidarFaixas, TAXA_CERTIFICADO, separarCertificado, REPASSE_ASSOCIACAO,
} from '../utils/gestaoExame';

const TITULOS = { completa: 'Lista de candidatos', chamada: 'Lista de chamada', pendencias: 'Pendências de pagamento', faixas: 'Pedido de faixas', financeiro: 'Relatório financeiro' };
const th = { padding: '6px 8px', textAlign: 'left', fontSize: 11, borderBottom: '2px solid #333' };
const td = { padding: '6px 8px', fontSize: 12, borderBottom: '1px solid #ddd' };

function Tabela({ colunas, linhas, rodape }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead><tr>{colunas.map((c) => <th key={c} style={th}>{c}</th>)}</tr></thead>
      <tbody>
        {linhas.map((l, i) => <tr key={i} style={{ breakInside: 'avoid' }}>{l.map((v, j) => <td key={j} style={td}>{v}</td>)}</tr>)}
        {rodape && <tr style={{ fontWeight: 700 }}>{rodape.map((v, j) => <td key={j} style={td}>{v}</td>)}</tr>}
      </tbody>
    </table>
  );
}

const somar = (l, fn) => l.reduce((s, x) => s + (fn(x) || 0), 0);

// Taxa do exame discriminada em certificado + exame, e faixas à parte.
function Financeiro({ candidatos }) {
  const l = ativos(candidatos).map((c) => ({ c, ...separarCertificado(c) }));
  const comCert = l.filter((x) => x.certificado.devido > 0);
  const isentos = l.filter((x) => x.c.financeiro.taxa.devido === 0);
  const desistentesPagaram = candidatos.filter((c) => c.status_inscricao === 'desistiu' && c.financeiro.taxa.pago + c.financeiro.faixa.pago > 0);
  const linhaResumo = (rotulo, qtd, prev, rec) => [rotulo, qtd, moeda(prev), moeda(rec), moeda(prev - rec)];
  const cert = [somar(l, (x) => x.certificado.devido), somar(l, (x) => x.certificado.pago)];
  const ex = [somar(l, (x) => x.exame.devido), somar(l, (x) => x.exame.pago)];
  const fx = [somar(l, (x) => x.c.financeiro.faixa.devido), somar(l, (x) => Math.min(x.c.financeiro.faixa.pago, x.c.financeiro.faixa.devido))];
  const pct = REPASSE_ASSOCIACAO.percentual / 100;
  const repasse = ex.map((v) => Math.round(v * pct * 100) / 100);
  const nFaixas = l.filter((x) => x.c.financeiro.faixa.devido > 0).length;
  const nome = (c) => c.aluno?.nome || c.externo?.nome || '—';
  return (
    <>
      <h3 style={{ fontSize: 14, margin: '16px 0 6px' }}>Resumo</h3>
      <Tabela colunas={['Item', 'Qtde', 'Previsto', 'Recebido', 'Pendente']} linhas={[
        linhaResumo(`Certificados (${moeda(TAXA_CERTIFICADO)} cada)`, comCert.length, ...cert),
        linhaResumo('Exame (taxa sem o certificado)', comCert.length, ...ex),
        linhaResumo(<span style={{ paddingLeft: 14 }}>↳ Taxa {REPASSE_ASSOCIACAO.nome} ({REPASSE_ASSOCIACAO.percentual}% do exame)</span>, '', ...repasse),
        linhaResumo(<span style={{ paddingLeft: 14 }}>↳ Exame líquido (após a taxa da associação)</span>, '', ex[0] - repasse[0], ex[1] - repasse[1]),
        linhaResumo('Subtotal — taxa do exame', comCert.length, cert[0] + ex[0], cert[1] + ex[1]),
        linhaResumo('Faixas', nFaixas, ...fx),
      ]} rodape={linhaResumo('Total geral', '', cert[0] + ex[0] + fx[0], cert[1] + ex[1] + fx[1])} />

      <h3 style={{ fontSize: 14, margin: '20px 0 6px' }}>Por candidato</h3>
      <Tabela colunas={['#', 'Aluno', 'Faixa pretendida', 'Certificado', 'Exame', 'Taxa total', 'Taxa paga', 'Faixa', 'Faixa paga', 'Situação']}
        linhas={l.map((x, i) => [i + 1, nome(x.c), <Faixa faixa={x.c.faixa_pretendida} />, moeda(x.certificado.devido), moeda(x.exame.devido),
          moeda(x.c.financeiro.taxa.devido), moeda(x.c.financeiro.taxa.pago), x.c.financeiro.faixa.devido ? moeda(x.c.financeiro.faixa.devido) : '—',
          x.c.financeiro.faixa.devido ? moeda(x.c.financeiro.faixa.pago) : '—', SITUACAO[x.c.financeiro.taxa.situacao].label])}
        rodape={['', 'Total', '', moeda(cert[0]), moeda(ex[0]), moeda(cert[0] + ex[0]), moeda(somar(l, (x) => x.c.financeiro.taxa.pago)), moeda(fx[0]), moeda(somar(l, (x) => x.c.financeiro.faixa.pago)), '']} />

      <div style={{ fontSize: 11, color: '#555', marginTop: 12, lineHeight: 1.6 }}>
        <div>• A taxa da {REPASSE_ASSOCIACAO.nome} é {REPASSE_ASSOCIACAO.percentual}% sobre a parte do exame (sem o certificado); já está dentro do valor do exame, não soma no total.</div>
        <div>• O certificado ({moeda(TAXA_CERTIFICADO)}) está incluído na taxa do exame; aqui aparece separado. Em pagamento parcial, o certificado é quitado primeiro.</div>
        {isentos.length > 0 && <div>• Isentos da taxa (sem certificado nesta conta): {isentos.map((x) => `${nome(x.c)}${x.c.motivo_desconto ? ` (${x.c.motivo_desconto})` : ''}`).join('; ')}.</div>}
        {desistentesPagaram.length > 0 && <div>• Desistentes com pagamento (fora do relatório; ver crédito a devolver): {desistentesPagaram.map(nome).join(', ')}.</div>}
      </div>
    </>
  );
}

function conteudo(tipo, d, filtros) {
  const { exame, candidatos, hoje } = d;
  if (tipo === 'financeiro') return <Financeiro candidatos={candidatos} />;
  if (tipo === 'chamada') {
    return <Tabela colunas={['#', 'Nome', 'Faixa atual', 'Faixa pretendida', 'Presença']} linhas={ativos(candidatos).map((c, i) => [i + 1, c.aluno.nome, <Faixa faixa={c.faixa_atual} />, <Faixa faixa={c.faixa_pretendida} />, c.presenca ? (c.presenca === 'presente' ? 'Presente' : 'Ausente') : '☐'])} />;
  }
  if (tipo === 'pendencias') {
    const l = pendentes(candidatos); const a = diasAtraso(exame, hoje);
    return <Tabela colunas={['Aluno', 'Responsável', 'Telefone', 'Devido', 'Pago', 'Saldo', 'Dias de atraso']}
      linhas={l.map((c) => [c.aluno.nome, c.responsavel, c.aluno.telefone || '—', moeda(c.financeiro.taxa.devido + c.financeiro.faixa.devido), moeda(c.financeiro.taxa.pago + c.financeiro.faixa.pago), moeda(saldoTotal(c)), a || '—'])}
      rodape={['Total', '', '', '', '', moeda(l.reduce((s, c) => s + saldoTotal(c), 0)), '']} />;
  }
  if (tipo === 'faixas') {
    const g = consolidarFaixas(candidatos);
    return <Tabela colunas={['Cor', 'Tamanho', 'Tipo', 'Quantidade', 'Total']} linhas={g.map((x) => [<Faixa faixa={x.faixa} />, x.tamanho, x.tipo || '—', x.quantidade, moeda(x.total)])}
      rodape={['Total', '', '', g.reduce((s, x) => s + x.quantidade, 0), moeda(g.reduce((s, x) => s + x.total, 0))]} />;
  }
  return <Tabela colunas={['#', 'Aluno', 'Turma', 'Atual → pretendida', 'Carência', 'Taxa', 'Pago', 'Situação', 'Faixa', 'Inscrição']}
    linhas={ordenar(filtrar(candidatos, filtros), filtros.ordem, filtros.desc).map((c, i) => [i + 1, c.aluno.nome, c.externo ? `Externo${c.externo.origem ? ` (${c.externo.origem})` : ''}` : c.turma?.nome || '—', <><Faixa faixa={c.faixa_atual} /> → <Faixa faixa={c.faixa_pretendida} /></>, textoCarencia(c.carencia), moeda(c.financeiro.taxa.devido), moeda(c.financeiro.taxa.pago), SITUACAO[c.financeiro.taxa.situacao].label, textoPedido(c), INSCRICAO[c.status_inscricao].label])} />;
}

// Impressões da Gestão do Exame (nova aba, sem sidebar — mesmo padrão de
// RelatorioPage). Filtros da lista completa vêm na querystring.
export default function ExameListasPage({ exameId, tipo }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    axios.get(`/exames/${exameId}/candidatos`).then((r) => setDados(r.data))
      .catch((ex) => setErro(ex.response?.data?.erro || 'Não foi possível carregar a lista.'));
  }, [exameId]);
  const filtros = { ...FILTROS_VAZIOS, ...Object.fromEntries(new URLSearchParams(window.location.search)) };
  const paisagem = tipo === 'completa' || tipo === 'pendencias' || tipo === 'financeiro';
  return (
    <div style={{ minHeight: '100vh', background: '#f5f5f5', padding: '24px 12px', fontFamily: 'sans-serif' }} className="fundo">
      <style>{`@page { size: A4 ${paisagem ? 'landscape' : 'portrait'}; margin: 12mm; } @media print { .acoes { display: none; } body, .fundo { background: #fff !important; padding: 0 !important; } .folha { border: none !important; padding: 0 !important; } * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }`}</style>
      {erro && <p style={{ color: '#c62828', textAlign: 'center' }}>{erro}</p>}
      {!erro && !dados && <p style={{ color: '#888', textAlign: 'center' }}>Carregando...</p>}
      {dados && TITULOS[tipo] && (
        <div style={{ maxWidth: paisagem ? 1080 : 760, margin: '0 auto' }}>
          <div className="acoes" style={{ marginBottom: 12 }}><button style={btnPrimario} onClick={() => window.print()}>🖨 Imprimir / Salvar PDF</button></div>
          <div className="folha" style={{ background: '#fff', border: '1px solid #ddd', padding: 24, overflowX: 'auto' }}>
            <h2 style={{ margin: 0 }}>{TITULOS[tipo]}</h2>
            <p style={{ fontSize: 13, color: '#555' }}>{dados.exame.nome} · {dados.exame.ArteMarcial?.nome} · {formatData(dados.exame.data)}{dados.exame.horario && ` às ${dados.exame.horario.slice(0, 5)}`}{dados.exame.local && ` · ${dados.exame.local}`}</p>
            {conteudo(tipo, dados, filtros)}
            {tipo === 'financeiro' && <p style={{ fontSize: 10, color: '#999', marginTop: 16 }}>Gerado em {formatData(dados.hoje)}.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
