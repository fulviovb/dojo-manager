// Currículo inicial do módulo Pedagógico, transcrito dos PDFs do professor
// (controle-pedagogico/). É só a CARGA INICIAL (scripts/2026-12-pedagogico.js):
// depois disso a verdade é o banco, editável em Pedagógico → Técnicas e blocos.
//
// Karatê: cada PDF é o programa de um exame ("Branca → Cinza"), em 3 partes:
// KIHON (a lista longa de técnicas), KATA e KUMITE. `faixas` são
// as faixas de QUEM TREINA aquele programa — então o KIHON Faixa Branca é o
// programa Branca → Cinza. Grafias unificadas entre os PDFs: Keague→Keage,
// Kikomi→Kekomi, "Ushi Geri"→Ushiro Geri.

const ZK = 'Zen Kutso Dachi';
const KK = 'Ko Kutso Dachi → Zen Kutso Dachi';

const CAT = {
  base: 'Bases e Kamae',
  soco: 'Zuki e Uchi (ataques de mão)',
  defesa: 'Uke (defesas)',
  contra: 'Uke com contra-ataque',
  chute: 'Geri (chutes)',
  combo: 'Combinações de Geri',
  kata: 'Kata',
  kumite: 'Kumite',
};

const oi = ['soco', `Oi Zuki Chudan / Jodan - ${ZK}`];
const gyaku = ['soco', `Gyaku Zuki Chudan - ${ZK}`];
const nihon = ['soco', `Nihon Zuki - ${ZK}`];
const sanbon = ['soco', `Sanbon Zuki - ${ZK}`];
const kizamiGyaku = ['soco', `Kizami Zuki + Gyaku Zuki - ${ZK} (Suriashi)`];
const kizamiOi = ['soco', `Kizami Zuki + Oi Zuki - ${ZK} (Suriashi)`];
const gedan = ['defesa', `Gedan Barai - ${ZK}`];
const age = ['defesa', `Jodan Age Uke - ${ZK}`];
const uchi = ['defesa', `Chudan Uchi Uke - ${ZK}`];
const soto = ['defesa', `Chudan Soto Uke - ${ZK}`];
const gedanG = ['contra', `Gedan Barai c/ Gyaku Zuki - ${ZK}`];
const gedanUG = ['contra', `Gedan Barai + Uraken + Gyaku Zuki - ${ZK}`];
const ageG = ['contra', `Jodan Age Uke c/ Gyaku Zuki - ${ZK}`];
const uchiG = ['contra', `Chudan Uchi Uke c/ Gyaku Zuki - ${ZK}`];
const uchiKG = ['contra', `Chudan Uchi Uke + Kizami Zuki + Gyaku Zuki - ${ZK}`];
const sotoG = ['contra', `Chudan Soto Uke c/ Gyaku Zuki - ${ZK}`];
const sotoE = ['contra', `Chudan Soto Uke c/ Yoko Empi - ${ZK} e Kiba Dachi`];
const sotoEUG = ['contra', `Chudan Soto Uke + Yoko Empi + Uraken + Gyaku Zuki - ${ZK} e Kiba Dachi`];
const shutoN = ['contra', `Chudan Shuto Uke c/ Gyaku Nukite - ${KK}`];
const shutoKN = ['contra', `Chudan Shuto Uke + Kizami Geri + Gyaku Nukite - ${KK}`];
const maeKeage = ['chute', `Mae Geri Keage - ${ZK}`];
const mae = ['chute', `Mae Geri Keage / Kekomi - ${ZK}`];
const yoko = ['chute', 'Yoko Geri Keage / Kekomi - Kiba Dachi'];
const yokoZ = ['chute', `Yoko Geri Kekomi - ${ZK}`];
const mawashi = ['chute', `Mawashi Geri - ${ZK}`];
const ushiro = ['chute', `Ushiro Geri - ${ZK}`];

const PROGRAMAS_KARATE = [
  {
    faixas: ['Branca'], nome: 'Branca', programa: 'Branca → Cinza',
    kihon: [['soco', `Oi Zuki Chudan - ${ZK}`], gedan, age, uchi, maeKeage, ['base', 'Kamae - Kiba Dachi']],
    kata: 'Kihon Kata', kumite: 'Gohon Kumite (Chudan)',
  },
  {
    faixas: ['Branca/Cinza', 'Cinza'], nome: 'Cinza', programa: 'Branca/Cinza → Azul',
    kihon: [oi, gedan, age, uchi, soto, maeKeage, ['chute', 'Yoko Geri Keage - Kiba Dachi']],
    kata: 'Kihon Kata (com Uchi Uke)', kumite: 'Gohon Kumite (Jodan e Chudan)',
  },
  {
    faixas: ['Azul'], nome: 'Azul', programa: 'Azul → Amarela',
    kihon: [oi, gyaku, gedan, age, uchi, soto, ['defesa', 'Chudan Shuto Uke - Ko Kutso Dachi'], mae, yoko],
    kata: 'Heian Shodan', kumite: 'Sanbon Kumite (Jodan e Chudan)',
  },
  {
    faixas: ['Amarela'], nome: 'Amarela', programa: 'Amarela → Vermelha',
    kihon: [oi, gyaku, nihon, gedanG, ageG, uchiG, sotoG, shutoN, mae, yoko, yokoZ],
    kata: 'Heian Nidan', kumite: 'Kihon Ippon Kumite (Jodan e Chudan)',
  },
  {
    faixas: ['Vermelha'], nome: 'Vermelha', programa: 'Vermelha → Laranja',
    kihon: [oi, gyaku, nihon, sanbon, gedanG, ageG, uchiG, sotoG, sotoE, shutoN, shutoKN, mae, yoko, yokoZ],
    kata: 'Heian Sandan', kumite: 'Kihon Ippon Kumite (Jodan, Chudan, Mae Geri e Yoko Geri)',
  },
  {
    faixas: ['Laranja'], nome: 'Laranja', programa: 'Laranja → Verde',
    kihon: [oi, gyaku, nihon, sanbon, kizamiGyaku, gedanG, ageG, uchiG, sotoG, sotoE, uchiKG, shutoN, shutoKN,
      mae, yoko, yokoZ, mawashi],
    kata: 'Heian Yondan', kumite: 'Kihon Ippon Kumite (Jodan, Chudan, Mae Geri e Yoko Geri)',
  },
  {
    faixas: ['Verde'], nome: 'Verde', programa: 'Verde → Roxa',
    kihon: [oi, gyaku, nihon, sanbon, kizamiGyaku, kizamiOi, gedanG, gedanUG, ageG, uchiG, uchiKG, sotoG, sotoEUG,
      shutoN, shutoKN, mae, yoko, yokoZ, mawashi, ushiro],
    kata: 'Heian Godan', kumite: 'Kihon Ippon Kumite (Jodan, Chudan, Mae, Yoko, Mawashi e Ushiro Geri)',
  },
  {
    faixas: ['Roxa', 'Marrom', 'Marrom 2'], nome: 'Roxa e Marrom', programa: 'Roxa → Marrom 1, 2 e 3',
    kihon: [oi, gyaku, nihon, sanbon, kizamiGyaku, kizamiOi,
      ['soco', `Kizami Zuki + Sanbon Zuki - ${ZK} (Suriashi)`],
      ['soco', `Shuto Uchi - ${ZK}`],
      gedanG, gedanUG, ['contra', `Gedan Barai + Gyaku Zuki + Uraken - ${ZK}`],
      ageG, uchiG, uchiKG, sotoG, sotoEUG, shutoN, shutoKN,
      ['contra', `Chudan Shuto Uke + Gyaku Shuto Uchi - ${KK}`],
      mae, yoko, yokoZ, mawashi, ushiro,
      ['chute', `Ura Mawashi Geri - ${ZK}`],
      ['chute', `Nidan Geri - ${ZK}`],
      ['combo', `Rengeri: Mae Geri Chudan e Jodan - ${ZK}`],
      ['combo', `Kizami Geri + Mae Geri - ${ZK}`],
      ['combo', 'Sequência: Kizami + Mae + Yoko + Mawashi + Ushiro + Ura Mawashi Geri'],
      ['combo', `Rengeri: Mae Geri + Yoko Geri - ${ZK}`],
      ['combo', `Mae Geri + Yoko Geri (mesma perna) - ${ZK}`],
      ['combo', `Rengeri: Mae Geri + Mawashi Geri - ${ZK}`],
      ['combo', `Mae Geri + Mawashi Geri (mesma perna) - ${ZK}`],
      ['combo', `Rengeri: Mawashi Geri + Yoko Geri - ${ZK}`],
      ['combo', `Mawashi Geri + Yoko Geri (mesma perna) - ${ZK}`],
      ['combo', `Kizami Geri + Ushiro Geri - ${ZK}`],
      ['combo', `Mae Geri + Ushiro Geri - ${ZK}`],
      ['combo', `Mae Geri + Yoko Geri + Ushiro Geri (mesma perna) - ${ZK}`]],
    // O PDF traz Tekki Shodan para todo o programa; o professor definiu Bassai
    // Dai para os marrons (21/12/2026).
    katas: [['Tekki Shodan', ['Roxa']], ['Bassai Dai', ['Marrom', 'Marrom 2', 'Marrom 3']]], kumite: 'Kihon Ippon Kumite (Jodan, Chudan, Mae, Yoko, Mawashi e Ushiro Geri)',
  },
];

// Os 26 katas do Shotokan + Kitei (kata obrigatório do karatê tradicional).
// Os que não estão em nenhum PDF ficam na faixa Preta: sem faixa contariam
// como programa de TODAS, e virariam lacuna até de faixa branca.
const KATAS_SHOTOKAN = [
  'Heian Shodan', 'Heian Nidan', 'Heian Sandan', 'Heian Yondan', 'Heian Godan',
  'Tekki Shodan', 'Tekki Nidan', 'Tekki Sandan',
  'Bassai Dai', 'Bassai Sho', 'Kanku Dai', 'Kanku Sho', 'Empi', 'Jion', 'Jitte', "Ji'in", 'Hangetsu', 'Gankaku',
  'Chinte', 'Sochin', 'Nijushiho', 'Meikyo', 'Unsu', 'Wankan', 'Gojushiho Dai', 'Gojushiho Sho',
];
const KATAS = [...KATAS_SHOTOKAN, 'Kitei'];
const FAIXA_KATAS_SUPERIORES = 'Preta';
// Kumites pedidos pelo professor, fora dos PDFs: mesma regra de faixa dos katas.
const KUMITES_EXTRAS = ['Jyu Ippon Kumite', 'Shiai Kumite', 'Ko-go Kumite'];

// Jiu-Jitsu: currículo da equipe — 12 semanas, para todos os alunos
// independente de graduação (por isso sem faixa). "Quedas" e "Defesa
// pessoal" vêm do plano de aula (5 min antes da técnica da semana).
const TEMAS_JIU = [
  ['Guarda por cima', ['Passagens', 'Finalizações']],
  ['Guarda por baixo', ['Raspagens', 'Finalizações']],
  ['Meia-guarda por cima', ['Passagens', 'Finalizações']],
  ['Meia-guarda por baixo', ['Raspagens', 'Finalizações', 'Recomposição de guarda']],
  ['Controle lateral por cima', ['Controles', 'Finalizações', 'Montada']],
  ['Controle lateral por baixo', ['Recomposição', 'Fugas e inversões', 'Finalizações']],
  ['Montada por cima', ['Controle', 'Finalizações']],
  ['Montada por baixo', ['Fuga', 'Recomposição']],
  ['Back control por cima', ['Ida para as costas', 'Controles', 'Finalizações']],
  ['Back control por baixo', ['Fugas', 'Recomposição', 'Finalizações']],
  ['Leg lock', ['Pé', 'Joelho', 'Ankle lock', 'Calcanhar', 'Panturrilha']],
  ['Estratégias e revisão', ['Estratégias / Revisão', 'Treinos específicos', 'Sparring']],
];

// → { tecnicas: [{ nome, categoria, faixas: [nome], ordem }], blocos: [{ nome, descricao, faixa, itens: [nome], ordem }] }
function curriculoKarate() {
  const tecnicas = new Map();
  const add = (cat, nome, faixas) => {
    if (!tecnicas.has(nome)) tecnicas.set(nome, { nome, parte: { kata: 'KATA', kumite: 'KUMITE' }[cat] || 'KIHON', categoria: CAT[cat], faixas: [] });
    const t = tecnicas.get(nome);
    faixas.forEach((f) => { if (!t.faixas.includes(f)) t.faixas.push(f); });
  };
  const blocos = PROGRAMAS_KARATE.map((p, i) => {
    p.kihon.forEach(([cat, nome]) => add(cat, nome, p.faixas));
    (p.katas || [[p.kata, p.faixas]]).forEach(([nome, faixas]) => add('kata', nome, faixas));
    add('kumite', p.kumite, p.faixas);
    return { nome: `KIHON Faixa ${p.nome}`, descricao: `Programa ${p.programa}`, faixa: p.faixas[0], itens: p.kihon.map((k) => k[1]), ordem: i + 1 };
  });
  KATAS.filter((k) => !tecnicas.has(k)).forEach((k) => add('kata', k, [FAIXA_KATAS_SUPERIORES]));
  KUMITES_EXTRAS.forEach((k) => add('kumite', k, [FAIXA_KATAS_SUPERIORES]));
  return { tecnicas: [...tecnicas.values()].map((t, i) => ({ ...t, ordem: i + 1 })), blocos };
}

function curriculoJiu() {
  const tecnicas = [];
  const blocos = TEMAS_JIU.map(([tema, topicos], i) => {
    const itens = topicos.map((t) => (tema === 'Estratégias e revisão' ? t : `${tema}: ${t}`));
    itens.forEach((nome) => tecnicas.push({ nome, categoria: tema, faixas: [] }));
    return { nome: `Semana ${String(i + 1).padStart(2, '0')} - ${tema}`, descricao: 'Currículo de 12 semanas', faixa: null, itens, ordem: i + 1 };
  });
  ['Quedas', 'Defesa pessoal'].forEach((nome) => tecnicas.push({ nome, categoria: 'Quedas e defesa pessoal', faixas: [] }));
  return { tecnicas: tecnicas.map((t, i) => ({ ...t, ordem: i + 1 })), blocos };
}

module.exports = { curriculoKarate, curriculoJiu, KATAS, KUMITES_EXTRAS, FAIXA_KATAS_SUPERIORES };
