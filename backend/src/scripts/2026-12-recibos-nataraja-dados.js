// Gera o dados.json dos recibos da Associação Nataraja (taxa do exame de
// faixa, alunos de faixa colorida — "para preta" fica de fora, é recibo da
// FTPK) para o cliente recibos-online/cliente/recibos.py. Só atletas COM
// BOLSA do Incentivo no ano do exame (o recibo é para a prestação de contas).
// Numeração N/ANO em ordem alfabética dos bolsistas confirmados com taxa paga;
// quem está sem CPF/cidade guarda o número e fica fora do arquivo até completar.
// Uso: docker compose exec -T backend node src/scripts/2026-12-recibos-nataraja-dados.js <exame_id> > recibos-online/cliente/dados-nataraja-2026.json
const m = require('../models');
m.Exame.sequelize.options.logging = false;

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const emissao = (iso) => { const [a, mm, d] = iso.split('-'); return `Curitiba, ${d} de ${MESES[Number(mm) - 1]} de ${a[0]}.${a.slice(1)}.`; };
const dataBR = (iso) => iso.split('-').reverse().join('/');
const semAcento = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');
const cpfFmt = (c) => { const d = String(c || '').replace(/\D/g, ''); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : null; };

(async () => {
  const exameId = process.argv[2];
  const exame = await m.Exame.findByPk(exameId, { raw: true });
  if (!exame) throw new Error('Exame não encontrado');
  const ano = exame.data.slice(0, 4);
  const faixas = new Map((await m.Faixa.findAll({ where: { arte_marcial_id: exame.arte_marcial_id }, raw: true })).map((f) => [f.id, f]));
  const bolsistas = new Set((await m.BolsaIncentivo.findAll({ where: { escola_id: exame.escola_id, ano: Number(ano) }, attributes: ['aluno_id'], raw: true })).map((b) => b.aluno_id).filter(Boolean));
  const ps = await m.ExameParticipante.findAll({ where: { exame_id: exameId, status_inscricao: 'confirmado' }, raw: true });
  const linhas = [];
  for (const p of ps) {
    const faixa = faixas.get(p.faixa_pretendida_id);
    if (!faixa || /preta/i.test(faixa.nome) || !bolsistas.has(p.aluno_id)) continue;
    const pagos = await m.ExamePagamento.findAll({ where: { exame_participante_id: p.id, escola_id: exame.escola_id, referente: 'taxa', estornado_em: null }, raw: true });
    const valor = pagos.reduce((s, x) => s + Number(x.valor), 0);
    if (!valor) continue;
    const u = p.aluno_id ? await m.Usuario.findOne({ where: { id: p.aluno_id, escola_id: exame.escola_id }, raw: true }) : null;
    const nome = u ? u.nome : p.externo_nome;
    // Como nos recibos da FTPK: "Morador(a) na cidade de Curitiba" para todos (pedido da escola, 10/12/2026).
    const cidade = 'Curitiba';
    const ultimo = pagos.map((x) => x.data).sort().pop();
    linhas.push({ nome, cpf: cpfFmt(u && u.cpf), cidade, valor, faixa: faixa.nome, data: ultimo, aluno_id: p.aluno_id });
  }
  linhas.sort((a, b) => semAcento(a.nome).toLowerCase().localeCompare(semAcento(b.nome).toLowerCase()));
  const recibos = []; const faltando = [];
  linhas.forEach((l, i) => {
    const n = i + 1;
    const falta = [!l.cpf && 'CPF', !l.cidade && 'cidade', !Number.isInteger(l.valor) && 'valor com centavos'].filter(Boolean);
    if (falta.length) { faltando.push(`${n}/${ano} ${l.nome}: falta ${falta.join(', ')}`); return; }
    const partes = semAcento(l.nome).split(/\s+/);
    recibos.push({
      numero: `${n}/${ano}`, nome: l.nome, cpf: l.cpf, cidade: l.cidade, valor: l.valor,
      prefixo: 'Taxa do(a) aluno(a)',
      texto: ` no Exame de Graduação para a Faixa ${l.faixa} da Associação Nataraja de Karatê Shotokan, em Curitiba-PR, no dia ${dataBR(exame.data)}.`,
      emissao: emissao(l.data),
      arquivo: `${String(n).padStart(3, '0')}_Recibo_Nataraja_ExameFaixa_${partes[0]}_${partes[partes.length - 1]}.pdf`,
      aluno_id: l.aluno_id,
    });
  });
  process.stdout.write(JSON.stringify({
    emitente: {
      cabecalho: ['Associação Nataraja de Karatê Shotokan', 'Rua Prefeito Ambrósio Bini, 57 – Capão Raso – Curitiba / PR.', 'CEP 81020-660', 'CNPJ: 82.379.876/0001-55'],
      logo: 'logo-nataraja.png', logo_grande: true, mandato: '', sigla: 'Nataraja',
    },
    exame_id: exameId,
    rodape: ['Juliano de Campos.', 'Tesoureiro da Associação Nataraja de Karatê Shotokan.', 'CNPJ 82.379.876/0001-55.'],
    recibos,
  }, null, 2) + '\n');
  if (faltando.length) process.stderr.write(`Fora do arquivo até completar o cadastro:\n  ${faltando.join('\n  ')}\n`);
  process.exit();
})().catch((e) => { console.error(e.message); process.exit(1); });
