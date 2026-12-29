import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { SERVER_ORIGIN } from '../components/Avatar';
import { COR_NIVEL, formatMes, idadeEm } from '../components/EvolucaoInfantil';

// Relatório semestral para os pais (Evolução Infantil): uma página A4 por
// criança, para imprimir ou salvar em PDF. Tudo sai dos níveis das fichas
// Mensais do período — sem texto do professor.
const VERMELHO = '#d32f2f';
const exato = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' };
const dataBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

function descreverPeriodo(de, ate) {
  const [a1] = de.split('-');
  const [a2, m2, d2] = ate.split('-');
  if (a1 === a2 && de.endsWith('-01-01') && m2 === '06' && d2 === '30') return `1º semestre de ${a1}`;
  if (a1 === a2 && de.endsWith('-07-01') && m2 === '12' && d2 === '31') return `2º semestre de ${a1}`;
  return `${dataBR(de)} a ${dataBR(ate)}`;
}

// Linha do gráfico: as 4 colunas da escala, com o nível do início (círculo
// vazado) e o atual (cheio) ligados por uma barra.
function LinhaArea({ area, inicio, fim }) {
  const pos = (n) => `${(n - 1) * 33.333}%`;
  const cor = COR_NIVEL[fim].forte;
  const de = Math.min(inicio || fim, fim);
  const ate = Math.max(inicio || fim, fim);
  return (
    <tr>
      <td style={{ padding: '4px 8px 4px 0', fontSize: 12, whiteSpace: 'nowrap' }}>{area.l}</td>
      <td style={{ padding: '4px 10px', width: '58%' }}>
        <div style={{ position: 'relative', height: 16, margin: '0 8px' }}>
          <div style={{ position: 'absolute', top: 7, left: 0, right: 0, height: 2, background: '#eee' }} />
          {[1, 2, 3, 4].map((n) => <div key={n} style={{ position: 'absolute', top: 3, left: pos(n), width: 1, height: 10, background: '#ccc' }} />)}
          {inicio && inicio !== fim && (
            <div style={{ position: 'absolute', top: 5, left: pos(de), width: `${(ate - de) * 33.333}%`, height: 6, background: inicio < fim ? cor : '#bbb', opacity: 0.35, borderRadius: 3, ...exato }} />
          )}
          {inicio && inicio !== fim && (
            <div style={{ position: 'absolute', top: 1, left: pos(inicio), marginLeft: -7, width: 10, height: 10, borderRadius: '50%', border: `2px solid ${COR_NIVEL[inicio].forte}`, background: '#fff', ...exato }} />
          )}
          <div style={{ position: 'absolute', top: 0, left: pos(fim), marginLeft: -8, width: 16, height: 16, borderRadius: '50%', background: cor, ...exato }} />
        </div>
      </td>
      <td style={{ padding: '4px 0', fontSize: 11, color: cor, fontWeight: 700, whiteSpace: 'nowrap' }}>
        {inicio && fim > inicio ? '▲ ' : inicio && fim < inicio ? '▼ ' : ''}{NIVEL_TEXTO[fim]}
      </td>
    </tr>
  );
}
const NIVEL_TEXTO = { 1: 'Precisa de apoio', 2: 'Em desenvolvimento', 3: 'Realiza com segurança', 4: 'Demonstra com autonomia' };

function Quadro({ titulo, cor, fundo, itens, vazio }) {
  return (
    <div style={{ border: `1.5px solid ${cor}`, borderRadius: 8, overflow: 'hidden', breakInside: 'avoid' }}>
      <div style={{ background: fundo, padding: '5px 10px', fontWeight: 700, fontSize: 11, textTransform: 'uppercase', color: cor, ...exato }}>{titulo}</div>
      <div style={{ padding: '6px 10px', fontSize: 12, lineHeight: 1.6, minHeight: 40 }}>
        {itens.length ? itens.map((t) => <div key={t}>• {t}</div>) : <span style={{ color: '#999' }}>{vazio}</span>}
      </div>
    </div>
  );
}

function PaginaCrianca({ d, c }) {
  const areaPorChave = Object.fromEntries(d.areas.map((a) => [a.k, a]));
  const comNivel = d.areas.filter((a) => c.fim[a.k]);
  const nome = (k) => areaPorChave[k]?.l || k;
  const idade = idadeEm(c.data_nascimento, d.ate);
  return (
    <div className="rs-pagina" style={{ background: '#fff', width: '210mm', minHeight: '297mm', boxSizing: 'border-box', padding: '14mm 14mm 12mm', margin: '0 auto 20px', boxShadow: '0 1px 6px rgba(0,0,0,0.12)', fontFamily: 'Arial, sans-serif', color: '#222' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, borderBottom: `3px solid ${VERMELHO}`, paddingBottom: 10, marginBottom: 14, ...exato }}>
        {d.escola?.logo_url && <img src={`${SERVER_ORIGIN}${d.escola.logo_url}`} alt="" style={{ height: 56 }} />}
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 20, fontWeight: 700 }}>Relatório de Evolução</div>
          <div style={{ fontSize: 13, color: '#555' }}>{d.escola?.nome} · {descreverPeriodo(d.de, d.ate)}</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 10, fontSize: 12, marginBottom: 14 }}>
        <div><div style={{ color: '#888', fontSize: 10, textTransform: 'uppercase' }}>Criança</div><strong style={{ fontSize: 15 }}>{c.nome}</strong>{idade !== null ? <span style={{ color: '#555' }}> · {idade} {idade === 1 ? 'ano' : 'anos'}</span> : null}</div>
        <div><div style={{ color: '#888', fontSize: 10, textTransform: 'uppercase' }}>Turma</div>{d.turma.nome.split('\n')[0].replace(/^Turma de Aula:\s*/, '')}</div>
        <div><div style={{ color: '#888', fontSize: 10, textTransform: 'uppercase' }}>Presença</div>{c.presencas} de {d.aulas_no_periodo} aula{d.aulas_no_periodo !== 1 ? 's' : ''}</div>
      </div>

      {comNivel.length === 0 ? (
        <p style={{ color: '#888', fontSize: 13, padding: '30px 0', textAlign: 'center' }}>Ainda não há fichas de acompanhamento registradas para esta criança no período.</p>
      ) : (
        <>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>Como evoluiu no período</div>
          <div style={{ fontSize: 11, color: '#666', marginBottom: 6 }}>
            {c.meses.length > 1
              ? <>O círculo vazado mostra como estava em {formatMes(c.meses[0].mes)}; o cheio, como está em {formatMes(c.meses[c.meses.length - 1].mes)}.</>
              : <>Observação de {formatMes(c.meses[0].mes)}.</>}
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 6 }}>
            <thead>
              <tr>
                <th />
                <th style={{ padding: '0 10px' }}>
                  <div style={{ position: 'relative', height: 14, margin: '0 8px', fontSize: 9, color: '#888', fontWeight: 400 }}>
                    {d.niveis.map((n) => <span key={n.valor} style={{ position: 'absolute', left: `${(n.valor - 1) * 33.333}%`, transform: 'translateX(-50%)' }}>{n.sigla}</span>)}
                  </div>
                </th>
                <th />
              </tr>
            </thead>
            <tbody>
              {comNivel.map((a) => <LinhaArea key={a.k} area={a} inicio={c.inicio[a.k]} fim={c.fim[a.k]} />)}
            </tbody>
          </table>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: 14 }}>
            <Quadro titulo="Pontos fortes" cor="#2e7d32" fundo="#e6f4ea" itens={c.pontos_fortes.map(nome)} vazio="—" />
            <Quadro titulo="O que mais avançou" cor="#1565c0" fundo="#e3f0fc" itens={c.avancou.map(nome)} vazio={c.meses.length > 1 ? 'Manteve o mesmo nível' : 'Primeira observação do período'} />
            <Quadro titulo="Foco para o próximo período" cor="#b26a00" fundo="#fff4d6" itens={c.foco.map(nome)} vazio="Seguir consolidando o que já conquistou" />
          </div>
        </>
      )}

      <div style={{ marginTop: 18, padding: '8px 10px', background: '#fafafa', borderRadius: 6, fontSize: 10.5, color: '#555', lineHeight: 1.6, ...exato }}>
        <strong>Como ler:</strong> é uma observação pedagógica do desenvolvimento, não uma nota.{' '}
        {d.niveis.map((n) => <span key={n.valor} style={{ whiteSpace: 'nowrap', marginRight: 10 }}><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: '50%', background: COR_NIVEL[n.valor].forte, marginRight: 4, ...exato }} />{n.sigla} {n.rotulo}</span>)}
      </div>
    </div>
  );
}

export default function RelatorioSemestralPage({ turmaId }) {
  const [d, setD] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    axios.get(`/evolucao-infantil/turmas/${turmaId}/semestral`, { params: { de: q.get('de'), ate: q.get('ate'), alunos: q.get('alunos') || undefined } })
      .then((r) => { setD(r.data); document.title = `Relatório de Evolução — ${descreverPeriodo(r.data.de, r.data.ate)}`; })
      .catch((ex) => setErro(ex.response?.data?.erro || 'Não foi possível carregar o relatório.'));
  }, [turmaId]);

  if (erro) return <p style={{ color: '#c62828', padding: 40, fontFamily: 'sans-serif' }}>{erro}</p>;
  if (!d) return <p style={{ color: '#888', padding: 40, fontFamily: 'sans-serif' }}>Carregando...</p>;
  return (
    <div style={{ background: '#eee', minHeight: '100vh', padding: '20px 0' }}>
      <style>{`@page { size: A4; margin: 0; } @media print { body { background: #fff; } .rs-acoes { display: none; } .rs-pagina { box-shadow: none !important; margin: 0 !important; page-break-after: always; } .rs-pagina:last-child { page-break-after: auto; } }`}</style>
      <div className="rs-acoes" style={{ textAlign: 'center', marginBottom: 16, fontFamily: 'sans-serif' }}>
        <button onClick={() => window.print()} style={{ background: '#1e2a38', color: '#fff', border: 'none', padding: '9px 18px', borderRadius: 4, cursor: 'pointer', fontSize: 14 }}>🖨 Imprimir / Salvar PDF</button>
        <span style={{ marginLeft: 12, fontSize: 13, color: '#555' }}>{d.alunos.length} criança{d.alunos.length !== 1 ? 's' : ''} · uma página para cada</span>
      </div>
      {d.alunos.map((c) => <PaginaCrianca key={c.id} d={d} c={c} />)}
      {!d.alunos.length && <p style={{ textAlign: 'center', color: '#888', fontFamily: 'sans-serif' }}>Nenhuma criança no relatório.</p>}
    </div>
  );
}
