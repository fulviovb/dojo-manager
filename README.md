# Escola de Artes Marciais — Sistema de Gestão

Sistema de gestão para escolas de artes marciais, substituindo o iDojo. A prioridade
do produto é a **chamada por QR Code**: o aluno faz auto check-in ao escanear o QR
Code fixado na sala, e o professor valida/fecha a chamada depois. O sistema é
multi-escola, com isolamento total de dados por `escola_id`.

Repositório: [github.com/fulviovb/dojo-manager](https://github.com/fulviovb/dojo-manager)
(branch padrão `master`).

## Stack

| Camada    | Tecnologia                                      |
|-----------|--------------------------------------------------|
| Backend   | Node.js + Express + Sequelize (ORM) + JWT        |
| Frontend  | React 18 (Create React App) + axios              |
| Banco     | MySQL 8                                          |
| Proxy     | Nginx (alias `/escola-am`, ver `nginx.conf`)      |
| Ambiente  | Docker Compose                                    |
| Geração de PDF (Incentivo ao Esporte) | `docxtemplater` + `pizzip` (preenche .docx) + LibreOffice headless (`soffice --convert-to pdf`, instalado no Dockerfile do backend) |

## Estrutura do repositório

```
escola-artes-marciais/
├── backend/                  # API REST (Node/Express/Sequelize)
│   ├── src/
│   │   ├── app.js            # montagem das rotas + middlewares globais
│   │   ├── server.js         # bootstrap (conexão DB + listen)
│   │   ├── config/           # configuração do Sequelize/DB
│   │   ├── models/           # entidades Sequelize + associações (models/index.js)
│   │   ├── controllers/      # regras de negócio por recurso
│   │   ├── routes/           # definição de rotas Express por recurso
│   │   ├── middleware/       # autenticação (JWT) e autorização (roles)
│   │   ├── services/         # lógica reaproveitada por vários controllers (ex: faturaService.js)
│   │   ├── scripts/          # migrações one-off (projeto não usa migration tool, ver nota abaixo)
│   │   └── utils/            # helpers puros (ex: data.js — datas em fuso local)
│   ├── uploads/fotos/         # fotos de aluno enviadas via upload (fora do versionamento)
│   └── Dockerfile
├── frontend/                  # SPA React (CRA)
│   └── src/
│       ├── App.js            # layout, sidebar, roteamento simples por estado
│       ├── pages/            # uma página por tela (Dashboard, Turmas, Chamadas...)
│       ├── components/       # componentes compartilhados entre páginas (Avatar, GraficoArea)
│       └── utils/            # helpers puros de UI (ex: faixaCores.js)
├── checkin-online/             # módulo satélite (deploy separado, sem banco — ver abaixo)
│   └── src/                   # Node/Express standalone, storage em arquivo
├── docker-compose.yml         # orquestra mysql + backend + frontend + nginx
├── nginx.conf                 # proxy reverso (alias /escola-am, /api, /ws)
├── CLAUDE.md                  # instruções e boundaries para agentes de IA
├── PRD.md                     # requisitos, user stories (US-01..US-06) e tarefas (T-01..T-15)
├── Progress.txt               # tracker de progresso das tarefas do PRD
└── prints/                    # referências visuais (ex: telas do iDojo legado)
```

## Como rodar

Pré-requisito: Docker + Docker Compose.

```bash
./start.sh                     # build + sobe tudo, espera o backend responder
./start.sh --logs              # idem, e acompanha os logs
```

Ou manualmente:

```bash
docker compose up              # sobe mysql + backend + frontend + nginx
docker compose up mysql        # só o banco
docker compose ps               # status dos serviços
docker compose logs -f backend  # logs do backend
docker compose exec backend sh  # shell no container do backend
```

Verificar se subiu corretamente:

```bash
curl http://localhost:5000/api/health
# {"status":"✅ Servidor rodando"}
```

Verificar se os models Sequelize carregam sem erro:

```bash
docker compose exec backend node -e "require('./src/models/index')"
```

Login de desenvolvimento (seed): `admin@escola.com` / `123456`.

Os quatro serviços têm `restart: unless-stopped`: voltam sozinhos quando o
computador reinicia (sem isso, o backup das 22h falha com o banco parado). O
backend também espera o banco: tenta conectar 30 vezes, de 3 em 3 segundos,
antes de desistir (`server.js`).

### Mapa de portas

| Serviço  | Porta local | Observação                              |
|----------|-------------|------------------------------------------|
| mysql    | 3307        | mapeada para não colidir com MySQL local |
| backend  | 5000        | API REST                                 |
| frontend | 3000        | dev server do CRA                        |
| nginx    | 8080        | proxy reverso, alias `/escola-am/`        |

### Variáveis de ambiente (backend/.env)

Ver `backend/.env.example`. Principais:

| Variável         | Descrição                                    |
|------------------|-----------------------------------------------|
| `PORT`           | porta do Express (padrão 5000)                |
| `DB_HOST/PORT/NAME/USER/PASSWORD` | conexão MySQL (dentro do compose, host é `mysql`) |
| `JWT_SECRET`     | chave de assinatura do token JWT              |
| `JWT_EXPIRES_IN` | validade do token (padrão `7d`)               |
| `CHECKIN_ONLINE_URL` | URL do módulo satélite `checkin-online/` (opcional — ver seção própria abaixo) |
| `CHECKIN_ONLINE_API_KEY` | segredo compartilhado com o `checkin-online/` (mesmo valor do `.env` de lá) |
| `FINANCAS_API_KEY` / `FINANCAS_ESCOLA_ID` | chave da integração com o Finanças Familiar e a escola a que ela dá acesso (sem as duas, a rota responde 503). A mesma chave vai em Escola → Configurar, no Finanças |
| `RECIBOS_ONLINE_URL/API_KEY/ESCOLA_ID` e `RECIBOS_NATARAJA_URL/API_KEY/ESCOLA_ID` | satélites `recibos-online/` da FTPK e da Nataraja (abas Recibos do Incentivo ao Esporte) |
| `CREDENCIAIS_KEY` | 64 hex (32 bytes) — cifra AES-256-GCM do login/senha do Sistema Incentivo online (`utils/cifra.js`). **Guardar cópia fora do servidor e nunca trocar**: sem ela as senhas salvas não abrem mais |

O frontend lê `REACT_APP_API_URL` se estiver definida; **de propósito não é
setada** no `docker-compose.yml` — o fallback (`App.js`, `AvaliadorExame.js`,
`components/Avatar.js`) monta a URL a partir de `window.location.hostname`
em tempo de execução (`http://${window.location.hostname}:5000/api`). Fixar
`http://localhost:5000/api` aqui quebra o acesso de qualquer dispositivo que
não seja a própria máquina (ex: celular do avaliador na rede local —
"localhost" ali aponta pro próprio celular, não pro servidor; sintoma:
página carrega mas toda chamada à API falha). Só defina essa variável se o
backend estiver atrás de um domínio público fixo.

## Autenticação e papéis (roles)

Login: `POST /api/auth/login` com `{ email, senha }` → retorna `{ token, usuario }`.
O JWT carrega `{ id, role, escola_id }` e deve ser enviado como
`Authorization: Bearer <token>` nas rotas autenticadas.

| Role        | Acesso                                                                 |
|-------------|--------------------------------------------------------------------------|
| `admin`     | acesso total dentro da própria escola (`escola_id`)                     |
| `professor` | lê/escreve apenas **turmas onde é `professor_id`** (e aulas/chamadas dessas turmas) |
| `aluno`     | nenhum login — usa apenas o endpoint público `/api/checkin/:qr_token`   |

A autorização por dono de turma é verificada com o helper `ehDonoDaTurma` em
`backend/src/middleware/autorizacao.js`, usado em `turmasController`,
`aulasController`, `chamadasController` e `matriculasController`: admin sempre
passa; professor só se `turma.professor_id === usuario.id`.

Todo dado é isolado por `escola_id` — nenhuma query deve vazar dados entre escolas
diferentes (ver boundaries em `CLAUDE.md`).

## Modelo de dados

Entidades principais (Sequelize, `backend/src/models/`) e como se relacionam:

```
Escola 1―* Usuario (role: admin | professor | aluno)
Escola 1―* ArteMarcial 1―* Faixa
Escola 1―* Sala
Escola 1―* PlanoMensalidade
Escola 1―* CriterioGraduacao (por ArteMarcial + Faixa)

Turma  *―1 Escola, *―1 ArteMarcial, *―1 Usuario (Professor)
Turma  1―* HorarioTurma (dia_semana, hora_inicio, hora_fim, Sala)
Turma  1―* MatriculaAluno *―1 Usuario (Aluno)
Turma  1―* Aula (gerada a partir do HorarioTurma do dia)
Turma.taxa_matricula (opcional) → gera Mensalidade avulsa (sem Plano) ao
                 criar uma MatriculaAluno nova nessa turma, ver abaixo

Aula   *―1 Turma, *―1 Sala
Aula   1―* Chamada *―1 Usuario (Aluno)

MatriculaAluno → graduacao_atual_faixa_id, aulas_desde_graduacao (contador p/ graduação)
GraduacaoAluno → histórico de faixas por aluno + arte marcial (+ exame_participante_id/
                 nota_exame opcionais, quando confirmada a partir de um Exame de Faixa)
Faixa.opcional → faixa que pode ser pulada no exame (Branca/Cinza, Cinza, Marrom 3 no Karatê;
                 a indicação oferece as opcionais em sequência + a 1ª não-opcional)
IndicacaoExame → aluno indicado ao próximo exame de faixa numa arte (indicado → aprovado;
                 aprovar gradua na faixa pretendida e guarda graduacao_id)
Ocorrencia     → anotações do professor sobre um aluno

Exame  *―1 ArteMarcial, 1―* FaseExame 1―* CriterioExame *―* Faixa (via CriterioExameFaixa)
            [roteiro editado direto no Exame enquanto em planejamento; ao criar
            um exame novo, copia o roteiro do exame mais recente da mesma arte
            marcial, se existir — só ponto de partida, não template compartilhado]
Exame  1―* ExameParticipante *―1 Usuario (Aluno)
Exame  1―* AvaliadorExame (login por PIN, sem Usuario/bcrypt)
Exame  1―* AvaliacaoAluno *―1 FaseExame, *―1 ExameParticipante, *―1 AvaliadorExame
AvaliacaoAluno 1―* RespostaCriterio *―1 CriterioExame  (conceito: + | +- | -)

PlanoMensalidade 1―* AssinaturaAluno *―1 Usuario (Aluno)   [vínculo recorrente: dia de
                 vencimento + status ativa/pausada/finalizada]
AssinaturaAluno  1―* Mensalidade  ("Fatura" na UI — geradas automaticamente, ver abaixo)
PlanoMensalidade 1―* Mensalidade  (plano_id é opcional: fatura avulsa — ex: taxa de
                 matrícula — usa `descricao` no lugar do nome do Plano, e pode
                 linkar em Turma via `turma_id`)
Mensalidade 1―* Pagamento

ParticipanteIncentivo *―1 Escola, *―1 Usuario (Aluno, nullable — null = atleta/
                 técnico avulso, dados pessoais próprios como em Conquista.nome_atleta)
ParticipanteIncentivo *―1 ParticipanteIncentivo (TecnicoResponsavel, auto-associação —
                 só atleta aponta pra um técnico)
ParticipanteIncentivo 1―* DocumentoIncentivo  (checklist + anexos gerados, origem
                 upload|gerado)
EsporteIncentivo 1―* ParticipanteIncentivo  (esporte/modalidade — cadastro próprio do
                 módulo; arte_marcial_id do participante é legado sem uso)
EntidadeFederativa 1―* ParticipanteIncentivo  (vínculo federativo — combo do cadastro;
                 vinculo_federativo_entidade/cidade viram espelho/legado)
ParticipanteIncentivo 1―1 CredencialIncentivo  (login/senha do Sistema Incentivo
                 online, senha cifrada — tabela própria pra nunca vazar nas
                 rotas de participante)
ParticipanteIncentivo 1―* ContrapartidaIncentivo
ParticipanteIncentivo 1―* DespesaIncentivo  (comprovante_url e reportado_prefeitura
                 são status independentes, não um ciclo de vida único)
BolsaIncentivo 1―* DespesaBolsaIncentivo  (bolsa JÁ RECEBIDA num ciclo — aba "Bolsas
                 recebidas"; separada de ParticipanteIncentivo, que é a inscrição
                 do ciclo seguinte. Aluno nullable. Gasto de 01/03 a 31/12 do ano
                 da bolsa; a verba é calculada (por data, enche a bolsa e depois a
                 suplementação) — `fonte` é legado ignorado. `revisar_cpf`: ligado
                 quando o CPF do bolsista não aparece no comprovante enviado
                 (services/cpfComprovante.js); desliga se um novo arquivo tiver o
                 CPF, ou à mão. FK RESTRICT: apagar bolsa exige remover os gastos antes)
```

`Usuario.email` **não é único** (ver "Unicidade de cadastro" abaixo); `Usuario.cpf`
é o identificador único de fato, quando preenchido. `Usuario.foto_url` guarda o
caminho relativo da foto enviada (`/uploads/fotos/<arquivo>`), servido estático a
partir de `backend/uploads/`.

## Regras de negócio críticas

### Engine de aulas (geração automática)

Não há cron: `gerarAulasPorData(data)` (`backend/src/controllers/aulasController.js`)
roda **sob demanda**, disparada:
- a cada `GET`/`POST` em `/api/checkin/:qr_token` (garante que a Aula do dia existe
  antes de buscar a aula ativa); ou
- manualmente via `POST /api/aulas/gerar-hoje` (admin, aceita `?data=YYYY-MM-DD`).

Ela busca todo `HorarioTurma` cujo `dia_semana` bate com a data pedida e faz
`Aula.findOrCreate` por `turma_id + sala_id + data`.

### Check-in por QR Code

- QR Code = `qr_token` da **Sala**. `GET/POST /api/checkin/:qr_token` são as únicas
  rotas públicas (sem JWT) do sistema.
- A aula é considerada "ativa" numa janela de **±20 minutos** ao redor de
  `hora_inicio`/`hora_fim`.
- Check-in duplicado é idempotente: `Chamada.findOrCreate({ aula_id, aluno_id })` —
  repetir o check-in não cria registro novo (resposta traz `novo: false`).
- Tocar o nome não registra na hora — mostra uma tela de confirmação ("Confirma o
  check-in de {nome}?") antes. Mesma UX nas duas telas de check-in (local e a do
  módulo satélite).
- Turma inativa não gera aula nova nem recebe check-in (mesmo que uma `Aula`
  antiga dela ainda exista no banco de quando estava ativa). Quando duas turmas
  consecutivas dividem a mesma sala (ex: 19h e 20h — janelas de ±20min se
  sobrepõem), o sistema prioriza a aula cujo horário "de verdade" contém o
  instante, não a primeira encontrada no banco.

### Semáforo de ausência

- 🟡 **Amarelo**: 3 aulas consecutivas sem presença
- 🟠 **Laranja**: 2 semanas corridas sem presença
- 🔴 **Vermelho**: `% faltas >= Escola.threshold_falta_vermelho` (padrão 40%)

Lista ordenada por `% de faltas` decrescente — como vermelho só ocorre acima do
threshold e laranja/amarelo só abaixo dele, os vermelhos ficam naturalmente no
topo, com ordenação real dentro de cada grupo.

### Graduação

Aluno é elegível quando `MatriculaAluno.aulas_desde_graduacao >=
CriterioGraduacao.min_aulas` para a combinação escola + arte marcial + faixa atual.
O contador é incrementado em `POST /api/chamadas/fechar/:aula_id` para cada aluno
presente. `GET /api/dashboard/graduacao` (aceita `?arte_marcial_id=` opcional) lista
os elegíveis, agrupando por (aluno, arte marcial) pra não contar dobrado quem está
matriculado em mais de uma turma da mesma arte.

**Faixas e critérios são editáveis em Configurações**: clicar numa faixa da
lista abre edição inline (nome, cor, ordem); `Faixa.cor_secundaria` (opcional)
permite marcar uma faixa com duas cores (ex: Cinza-Branca), mostradas como um
círculo dividido ao meio. Critérios de Graduação têm botão "Editar" por linha
pra atualizar o Min. aulas.

### Semáforo de Graduação

Complementar ao Semáforo de Ausência (lado a lado no Dashboard, grid de 2
colunas) — em vez de olhar só a frequência já realizada, faz uma prospecção:
quantas aulas de verdade ainda restam entre hoje e o próximo exame de faixa
(`ArteMarcial.data_proximo_exame`, editável em Configurações → Artes
Marciais) versus quantas presenças ainda faltam pro aluno fechar a carência
da faixa atual. O indicador é o **% dessas aulas restantes que ele precisa
comparecer daqui pra frente**.

`GET /api/dashboard/semaforo-graduacao` (aceita `?arte_marcial_id=` opcional)
cruza `HorarioTurma` das turmas **ativas** em que o aluno está matriculado com
o calendário até a data do exame, descontando feriados nacionais
(`backend/src/utils/feriados.js` — datas fixas + Sexta-feira Santa via
cálculo de Páscoa; não cobre feriados municipais nem pontos facultativos tipo
Carnaval/Corpus Christi). Cores: 🔴 impossível bater a tempo (ou não sobra
mais nenhuma aula antes do exame), 🟠 precisa de 80%+ das aulas restantes,
🟡 precisa de 50%+. Cada linha mostra a arte marcial (um aluno pode ter
alertas de mais de uma, com dias da semana e data de exame diferentes — daí
números de "aulas restantes" bem diferentes entre alunos mesmo se parecerem
estar "na mesma turma"); o card tem um filtro pra ver só uma arte específica.

### Gestão do Exame de Faixa

Camada entre a Indicação e a Graduação (`gestaoExameController.js`,
`components/exame/`). `Exame` é o evento e `ExameParticipante` o candidato,
sempre ligado a uma `IndicacaoExame`; uma indicação fica em no máximo um exame
aberto. Situação de pagamento é sempre calculada de `ExamePagamento`
(`utils/pagamentoExame.js`), nunca gravada; lançamento só sai por estorno.
`ExameParticipante.valor_taxa` nulo herda `Exame.taxas_por_faixa[faixa
pretendida]`; faixa sem valor = "Sem taxa" (avisado na tela), 0 = gratuito. `Exame.tipos_faixa` é a lista
livre de qualidades de faixa com preço. `aluno_id` nulo = candidato externo
(`externo_*`, só admin): use `participante.pessoa()` em vez de `.Aluno`; não
tem indicação e o resultado não gera graduação. O único caminho
pra graduar candidato é `POST /api/exames/:id/resultado`; `graduacao_aluno_id`
impede graduar duas vezes. Professor só alcança exames das artes em que tem
turma e candidatos das turmas dele; ações no evento inteiro exigem que todos
os candidatos sejam dele (`services/exameAcessoService.js`). Exame com
pagamento ou graduação não é excluído, só finalizado/cancelado.

Relatório financeiro (aba Financeiro → `/exame/:id/listas/financeiro`, A4
paisagem) trata só da taxa do exame, sem as faixas: divide a taxa em
certificado (`TAXA_CERTIFICADO` = R$ 15, igual para todos; no pagamento
parcial é quitado primeiro) e exame, e mostra o repasse de 10% da Associação
Nataraja (`REPASSE_ASSOCIACAO`, sobre o exame sem o certificado) e o exame
líquido. As constantes ficam em `utils/gestaoExame.js` (não há coluna no banco).

### Módulo de Exame de Faixa

Módulo **opcional** (especificação original em `modulo-exame-faixa.txt`) pra
apoiar a avaliação no dia do exame — quem não usar continua graduando aluno
do jeito manual de sempre.

**Roteiro (fases/provas + critérios de avaliação)** é montado direto na tela
do Exame (seção "Roteiro do Exame" em `ExameDetalhe.js`), editável só
enquanto `Exame.status === 'planejamento'` — trava ao clicar "Iniciar
exame". Ao criar um `Exame` (`POST /api/exames`), o sistema copia o roteiro
do exame mais recente da mesma arte marcial, se existir, como ponto de
partida (não é um template compartilhado — cada exame tem sua própria cópia
editável, sem afetar exames passados ou futuros). Cada critério tem duas
listas de faixas ("Avalia este critério" / "Não avalia") com clique único
pra mover uma faixa de uma lista pra outra — mesmo padrão visual de
Presentes/Ausentes da tela de Chamadas, sem checkbox e sempre editável (sem
modo "Editar" separado). Cada chip é colorido com a cor real da faixa
(`estiloChipFaixa()`, reaproveitado também nos botões de aluno do sorteio
de avaliadores) — faixa branca usa contorno/preenchimento cinza como
fallback, senão o botão fica invisível no fundo branco.

**Roteiro Padrão** (`Exame.tipo = 'roteiro_padrao'`): um exame pode ser
marcado como o roteiro padrão da sua arte marcial (botão em
`ExameDetalhe.js`, só um por arte — marcar um novo rebaixa o anterior pra
`'normal'` automaticamente) para servir de fonte fixa e nunca precisa
"rodar" de verdade (fica parado em planejamento). O botão "🌟 Começar com
base em roteiro padrão" em `Exames.js` cria um exame novo copiando
especificamente dele (`POST /api/exames/comecar-com-roteiro-padrao`, 404 se
a arte ainda não tiver um definido) — diferente do "+ Novo Exame" comum,
que copia do exame mais recente por data. Roteiro Padrão é protegido contra
exclusão (`DELETE /api/exames/:id` rejeita com 400; precisa desmarcar
primeiro).

**Nota**: cada fase converge pra 100, dividido igualmente entre seus
critérios; um critério sem a faixa pretendida do aluno marcada como
aplicável recebe nota cheia automática (não faz sentido cobrar, por
exemplo, um conceito avançado de quem presta exame pra faixa branca).
Nota final do aluno = média simples entre as fases finalizadas (lógica em
`backend/src/utils/notaExame.js`).

**Sorteio de avaliadores** (`POST /api/exames/:id/sorteio`): o professor
seleciona a fase em andamento e os alunos sendo avaliados naquele momento;
o sistema sorteia um avaliador por aluno, excluindo quem já avaliou aquele
aluno em **qualquer** fase do exame, e **distribuindo a carga igualmente**
— cada aluno vai pro avaliador elegível com menos avaliações no exame até
agora (empate quebrado por sorteio), então com N alunos e N avaliadores
disponíveis cada um fecha com exatamente 1. Avaliadores são login descartável por
**PIN numérico** (`AvaliadorExame`, sem `Usuario`/bcrypt) — acessam
`/exame-avaliador/:codigo` (página pública, `Exame.codigo` — código curto
de 6 caracteres gerado na criação do exame, não o UUID) com um JWT de
escopo restrito (`middleware/autenticacaoAvaliador.js`, `tipo: 'avaliador'`, não aceito nas
rotas de staff). Cada critério é avaliado como `+` (apresenta o conceito),
`+-` (parcial) ou `-` (não apresenta); finalizar uma avaliação exige
resposta em todo critério aplicável. Avaliação finalizada só pode ser
corrigida via reabertura pelo staff (`PATCH
/api/exames/:id/avaliacoes/:avid/reabrir`).

A aba **Resultado** (Gestão do Exame) tem **"Confirmar graduação"** por
aluno, que grava em `GraduacaoAluno` (com `nota_exame` preenchida) — sem isso, o exame não altera a graduação
de ninguém automaticamente.

### Histórico de frequência (presenças **e** ausências)

`GET /api/usuarios/:id/perfil` monta o campo `frequencia`: para cada turma em que o
aluno tem matrícula ativa, cruza todas as `Aula`s **fechadas** dessa turma com as
`Chamada`s do aluno — o que não tem chamada correspondente vira "ausente". Presenças
reais aparecem sempre, mesmo anteriores à `data_matricula` atual (uma matrícula pode
ser recriada depois de uma pausa sem apagar o histórico); só a marcação de *ausência*
respeita esse corte, pra não inventar falta antes do aluno estar matriculado.

### Geração de faturas (sem cron)

Mesmo espírito do motor de aulas: `faturaService.gerarFaturasPendentes(escola_id)`
roda **sob demanda** (disparada pelos endpoints financeiros e pelo perfil do aluno),
gerando toda `Mensalidade` ("Fatura") de ciclos que já entraram na janela de
**5 dias de antecedência do vencimento** (`ANTECEDENCIA_GERACAO_DIAS`) de cada
`AssinaturaAluno` ativa, com clamp de fim de mês (dia de vencimento 31 num
fevereiro cai no dia 28/29) — a `data_vencimento` continua sendo a real, só a
geração antecipa, dando tempo do aluno pagar antes da data. Pausar uma assinatura
não gera cobrança retroativa do período pausado. Existe também geração antecipada
manual (`POST /api/assinaturas/:id/gerar-fatura`, idempotente) pra quem quer pagar
ainda mais cedo, fora da janela automática.

A 1ª fatura de uma assinatura nova (`calcularPrimeiroVencimento`) sempre cobre o
mês de `data_inicio`, mesmo que o dia de vencimento configurado já tenha passado
nesse mês — ela nasce vencida, mas cobra o mês em que o aluno está entrando, em
vez de pular pro mês seguinte. Os ciclos seguintes (`proximoCiclo`) seguem o
`dia_vencimento` normalmente a partir daí.

### Unicidade de cadastro: CPF, não e-mail

`Usuario.email` não é único no banco — alunos menores costumam usar o e-mail dos
pais, e é comum dois irmãos (dois alunos) compartilharem o mesmo endereço. Só
precisa ser único quem realmente faz login (`admin`/`professor`); isso é validado na
aplicação (`usuariosController.js`), não no schema. O identificador único de fato do
aluno é o `cpf` (índice único no banco, `NULL` quando ainda não cadastrado — nunca
`''`, pra não colidir entre alunos sem CPF preenchido).

### Datas e fuso horário

**Nunca use `Date.prototype.toISOString()` para calcular "hoje"** — ela converte
para UTC, e no horário de Brasília (UTC-3) qualquer momento entre 21h e 23h59
já é o dia seguinte em UTC. Isso já causou um bug real: o check-in parava de
achar a aula ativa das turmas noturnas nesse intervalo, porque o motor de
geração de aulas comparava o `dia_semana` de amanhã contra o horário de hoje.

Use sempre `dataLocalISO()` (`backend/src/utils/data.js`), que monta o
`YYYY-MM-DD` a partir de `getFullYear/getMonth/getDate` (fuso local do
processo). Já aplicado em `checkinController`, `aulasController`
(`gerarAulasPorData`), `dashboardController` (período de 30 dias e mês
atual) e `graduacoesController` (fechamento de graduação anterior).

## Módulo satélite: check-in online (`checkin-online/`)

O sistema principal roda só localmente (`docker compose`), então alunos não
conseguem escanear o QR Code de fora da rede local. Em vez de colocar a
stack inteira (MySQL + disco de fotos) numa hospedagem paga, existe um
módulo **satélite**, mínimo e com deploy separado, em `checkin-online/`:
Node/Express puro (sem Sequelize/MySQL), armazenamento em arquivo — sem
banco de dados. Ele só faz duas coisas: mostra a lista de alunos da sala
pro aluno escanear o QR Code, e grava os check-ins num arquivo de texto
(`data/checkins-AAAA-MM-DD.txt`, JSON-lines). Por escrever em disco local,
só funciona num host com processo único e disco persistente (ex.: Oracle
Cloud Always Free) — não em serverless/edge onde o disco é efêmero.

Sincronização é manual, sob demanda: o botão **"Sincronizar Check-in
Online"** na tela Chamadas (`frontend/src/pages/Chamadas.js`) chama
`POST /api/checkin-online/sincronizar` (admin), que:

1. Empurra a lista de hoje (salas, turmas do dia, alunos matriculados) pro
   `checkin-online/` (`checkinOnlineService.sincronizarRoster`).
2. Busca os check-ins pendentes de lá e reconcilia cada um como `Chamada`
   real (`checkinOnlineService.buscarEReconciliarCheckins`), criando
   automaticamente a `Aula` do dia se ainda não existir (mesma geração
   preguiçosa do motor de aulas — **não é preciso abrir a turma
   manualmente antes de sincronizar**).

Autenticação entre os dois sistemas é um segredo simples compartilhado
(`Authorization: Bearer <CHECKIN_ONLINE_API_KEY>`), não JWT — nível de
exposição baixo, o módulo só guarda nomes e horários de check-in, nenhum
dado financeiro ou cadastral completo. Detalhes de rotas e formato de
arquivo em `checkin-online/` (README próprio, se existir) ou no plano
salvo em `/home/fulviovb/.claude/plans/zesty-splashing-babbage.md`.

`GET /checkin/:qr_token` faz negociação de conteúdo: um navegador (o
celular do aluno, escaneando o QR) recebe uma página HTML autocontida
(`checkin-online/src/paginaCheckin.js`, sem build step — mesmo espírito
minimalista do módulo) que busca os dados via fetch e deixa o aluno tocar
o nome; uma chamada explícita com `Accept: application/json` continua
recebendo só os dados (usado nos testes e por integrações). A lista só
mostra quem **ainda não** fez check-in — quem já confirmou some da tela
(mesmo filtro aplicado na versão local, `CheckinPublico.js`).

**Em produção**: VM `e2-micro` (Always Free) no Google Cloud, atrás de um
domínio grátis DuckDNS com HTTPS automático via Caddy (Let's Encrypt) — ver
`checkin-online/deploy/` (compose próprio da VM) e detalhes em
`Progress.txt`, FASE 7. Importante: a VM roda em UTC por padrão — o
serviço `checkin-online` do compose de deploy define `TZ=America/Sao_Paulo`
explicitamente, senão a janela de ±20min do check-in fica 3h fora do
horário real (mesma classe de bug do fuso descrita acima). A tela
**Configurações → Salas e QR Codes** mostra a URL pública de produção
(`REACT_APP_CHECKIN_ONLINE_PUBLIC_URL`) com QR Code gerado no navegador
(`qrcode`, client-side) pronto pra abrir em tamanho grande e imprimir —
só lista sala com pelo menos uma turma ativa. Testado com alunos reais em
04/08/2026 (turma de Jiu Jitsu KM3, COPEL) — funcionando ponta a ponta.

## Referência da API

Prefixo base: `/api`. Todas as rotas exigem `Authorization: Bearer <token>` exceto
`/auth/login` e `/checkin/*` (públicas).

| Recurso              | Rotas (método + path)                                                                 | Roles                  |
|-----------------------|---------------------------------------------------------------------------------------|-------------------------|
| Auth                  | `POST /auth/login`, `GET /auth/me`                                                    | público / autenticado   |
| Escolas               | `GET,POST /escolas`, `GET,PUT /escolas/:id`, `POST /escolas/:id/assinatura` (multipart, campo `assinatura`, PNG) | autenticado / admin |
| Usuários              | `GET /usuarios` (`?role=`, `?ativo=false\|todos` — padrão só ativos), `GET /usuarios/:id`, `GET /usuarios/:id/perfil` (inclui `frequencia`, `assinaturas`), `POST,PUT,DELETE /usuarios/:id` (`DELETE` = desativar; reativar é `PUT {ativo:true}`), `POST /usuarios/:id/foto` (multipart, campo `foto`) | autenticado / admin |
| Artes marciais        | `GET /artes-marciais`, `GET/:id`, `POST,PUT,DELETE`                                   | autenticado / admin     |
| Faixas                | `GET /faixas`, `POST,PUT,DELETE`                                                       | autenticado / admin     |
| Critérios de graduação| `GET /criterios-graduacao`, `POST,PUT,DELETE`                                         | autenticado / admin     |
| Turmas                | `GET /turmas` (`?ativa=false\|todas`), `GET /turmas/:id`, `POST /turmas` (admin), `PUT /turmas/:id` (admin ou professor dono) | ver `ehDonoDaTurma` |
| Salas                 | `GET /salas`, `GET/:id`, `POST,PUT,DELETE`                                            | autenticado / admin     |
| Horários (HorarioTurma)| `GET /horarios`, `POST,PUT,DELETE`                                                    | autenticado / admin     |
| Aulas                 | `GET /aulas` (`?turma_id=` traz `presentes`/`ausentes` por aula), `GET/:id`, `POST /aulas/gerar-hoje` (admin), `POST,PUT` (admin/professor dono), `DELETE` (admin) | ver `ehDonoDaTurma` |
| Check-in              | `GET,POST /checkin/:qr_token`                                                          | público (sem JWT)       |
| Chamadas              | `GET,POST /chamadas`, `PUT /chamadas/:id/validar`, `POST /chamadas/fechar/:aula_id`, `DELETE /chamadas/:id` (admin) | admin/professor dono |
| Matrículas            | `GET /matriculas`, `POST,PUT` (admin/professor), `DELETE` (admin)                     | autenticado             |
| Planos                | `GET /planos` (`?todos=true` inclui inativos), `POST,PUT,DELETE`, `POST /:id/aplicar-em-aberto` | autenticado / admin     |
| Lotes de recebimento  | `GET /lotes-recebimento/em-aberto` (`?instituicao_id=&mes=AAAA-MM`), `POST /ler-demonstrativo` (multipart `instituicao_id`, `mes`, `anexos[]`), `POST /simular`, `POST /` (JSON ou multipart `dados` + `anexos[]`), `GET /`, `GET /:id`, `GET /:id/anexo/:indice`, `POST /:id/desfazer` (`motivo`) | admin |
| Repasses              | `GET /repasses/pendentes` (`?ate=&instituicao_id=`), `POST /` (JSON ou multipart `dados` + `comprovante`; `pagamento_ids`, `ate`, `data_repasse`, `forma_pagamento`), `GET /` (`?instituicao_id=`), `GET /:id`, `GET /:id/comprovante`, `POST /:id/desfazer` (`motivo`) | admin |
| Integração Finanças   | `GET /integracoes/financas/recebimentos?desde=AAAA-MM-DD` — recebimentos (lote = um recebimento), repasses pagos e previstos (90 dias); aluno só como iniciais | chave `FINANCAS_API_KEY` (sem JWT) |
| Recibos FTPK/Nataraja | `GET /recibos-online` (`?emissor=ftpk\|nataraja`), `POST /sincronizar`, `GET /impressao`, `GET /novo` (próximo nº e modelos), `POST /emitir` (`aluno_id`, `valor`, `prefixo`, `texto`, `data_emissao`, `cidade`; `simular` = prévia), `DELETE /?numero=` (só pendente) | admin |
| Instituições          | `GET,POST /instituicoes`, `GET,PUT,DELETE /:id` (DELETE desativa), `POST /:id/aplicar-em-aberto` (`simular`), `GET,PUT /:id/valores-alunos` (`?mes=AAAA-MM` / `{ mes_inicio, itens }`) | admin |
| Assinaturas           | `GET /assinaturas` (`?status=`, `?aluno_id=`), `POST`, `PUT /:id`, `PUT /:id/pausar\|reativar\|finalizar`, `POST /:id/gerar-fatura`, `POST /:id/aplicar-em-aberto` | autenticado / admin |
| Mensalidades ("Faturas")| `GET /mensalidades` (`?aluno_id=`, `?status=`, `?ano=`, `?vencida=`, `?instituicao_id=`), `POST,PUT`, `PUT /:id/cancelar`, `GET /:id/recibo` | admin (recibo: autenticado) |
| Pagamentos            | `GET /pagamentos` (`?mensalidade_id=`, `?aluno_id=`), `POST` (409 se a fatura não está pendente), `DELETE /:id` (desfazer; 409 se for de lote ou já repassado)| admin     |
| Financeiro            | `GET /financeiro/painel` (`?ano=` — indicadores + série mensal ganhos vs a receber; `aguardando_instituicao`)   | admin              |
| Relatórios            | `GET /relatorios/alunos-por-graduacao`, `/alunos-por-turma`, `/ficha-cadastral`, `/frequencia-turma`, `/frequencia-aluno`, `/aniversariantes`, `/frequencia-percentual`, `/exame-faixa`, `/financeiro` | autenticado |
| Graduações            | `GET,POST,DELETE /graduacoes` (`POST` aceita `exame_participante_id`/`nota_exame` opcionais) | autenticado |
| Indicação ao exame    | `POST /indicacoes-exame` (`aluno_id`, `arte_marcial_id`, `faixa_pretendida_id` — obrigatório só se a próxima faixa for `opcional`; sem ele devolve 409 com as `opcoes`), `POST /indicacoes-exame/:id/aprovar` (`data`, `observacao`), `DELETE /indicacoes-exame/:id` | admin+professor (professor: só alunos das turmas dele) |
| Exame de Faixa — exames | `GET,POST /exames`, `POST /exames/comecar-com-roteiro-padrao`, `GET,DELETE /exames/:id`, `PATCH /exames/:id/status`, `PATCH /exames/:id/tipo`, `POST,PUT,DELETE /exames/:id/fases(/:id)`, `POST,PUT,DELETE .../criterios(/:id)`, `PUT .../criterios/:id/faixas` (roteiro, só com exame em planejamento), `GET /exames/:id/participantes/:id/ficha`, `POST,DELETE /exames/:id/avaliadores(/:id)`, `POST /exames/:id/sorteio`, `PATCH /exames/:id/avaliacoes/:id/reabrir`, `GET /exames/:id/relatorio` | autenticado / admin+professor |
| Exame de Faixa — gestão | `PUT /exames/:id/gestao`, `GET /exames/:id/elegiveis`, `GET,POST,PATCH /exames/:id/candidatos`, `PATCH,DELETE .../candidatos/:pid`, `POST,PUT /exames/:id/externos(/:pid)` (admin), `POST /exames/:id/pagamentos(/lote)`, `GET .../pagamentos/:id/recibo` (só taxa), `DELETE .../pagamentos/:id` (estorno, exige `motivo`), `PUT /exames/:id/pedidos-faixa/:pid`, `POST /exames/:id/resultado`, `GET /exames/:id/historico` | admin+professor (professor: só alunos dele) |
| Exame de Faixa — avaliador | `POST /avaliacao-publica/exames/:codigo/login` (PIN, `:codigo` = `Exame.codigo`), `GET /avaliacao-publica/minhas-avaliacoes`, `GET /avaliacao-publica/avaliacoes/:id`, `PUT .../criterios/:id`, `POST .../finalizar` | público (login) / JWT de avaliador |
| Ocorrências           | `GET,POST,DELETE /ocorrencias`                                                         | autenticado             |
| Incentivo ao Esporte  | `GET /incentivo-esporte/catalogos`, `GET,POST,PUT,DELETE /incentivo-esporte/participantes(/:id)`, `GET,POST,PUT,DELETE /incentivo-esporte/documentos(/:id)`, `PUT /documentos/:id/arquivo`, `GET /incentivo-esporte/anexos`, `POST /incentivo-esporte/documentos/gerar`, `GET,POST,PUT,DELETE /incentivo-esporte/contrapartidas(/:id)`, `GET,POST,PUT,DELETE /incentivo-esporte/despesas(/:id)`, `GET,POST,PUT,DELETE /incentivo-esporte/entidades(/:id)`, `GET,PUT,DELETE /incentivo-esporte/participantes/:id/credencial`, `POST .../credencial/revelar` | admin |
| Dashboard             | `GET /dashboard`, `GET /dashboard/semaforo`, `GET /dashboard/graduacao` (`?arte_marcial_id=`), `GET /dashboard/semaforo-graduacao` (`?arte_marcial_id=`) | autenticado |
| Check-in online       | `POST /checkin-online/sincronizar` (sincroniza roster + reconcilia check-ins do módulo satélite, ver seção própria acima) | admin |
| Health check          | `GET /health`                                                                          | público                 |
| Uploads (estático)    | `GET /uploads/fotos/:arquivo`                                                          | público (sem JWT)       |

## Frontend

SPA de página única (`frontend/src/App.js`) sem router: a navegação principal troca
componentes por estado local (sidebar). Três rotas são detectadas por
`window.location.pathname` e renderizadas **fora** do app autenticado (sem sidebar):

| Path                | Página              | Uso |
|---------------------|----------------------|-----|
| `/checkin/:qr_token`| `CheckinPublico`     | pública, sem JWT — auto check-in do aluno |
| `/recibo/:id`       | `ReciboPage`         | aberta em nova aba a partir de Financeiro → Faturas; imprimível |
| `/relatorio/:tipo`  | `RelatorioPage`      | aberta em nova aba a partir de Relatórios; imprimível |
| `/exame-avaliador/:codigo` | `AvaliadorExame` | pública de verdade — `:codigo` é `Exame.codigo` (6 caracteres, não o UUID); login por PIN, JWT próprio (ver Exame de Faixa) |
| `/exame/:exame_id/ficha/:participante_id` | `ExameFichaPage` | aberta em nova aba a partir de Exames; imprimível |
| `/exame/:exame_id/recibo/:pagamento_id` | `ReciboExamePage` | recibo de pagamento da taxa; nova aba, imprimível |
| `/exame/:exame_id/listas/:tipo` | `ExameListasPage` | `completa`, `chamada`, `pendencias`, `faixas`; nova aba, imprimível |
| `/exame/:exame_id/relatorio-impressao` | `ExameRelatorioPage` | aberta em nova aba a partir de Exames; imprimível |

`ReciboPage`/`RelatorioPage`/`ExameFichaPage`/`ExameRelatorioPage` reaproveitam o
token já salvo no `localStorage` (mesma origem/aba do navegador) — não são páginas
públicas de verdade, só não têm sidebar. `AvaliadorExame` é a exceção: usa uma
instância própria do axios com o token do avaliador guardado numa chave separada
do localStorage, pra não ser sobrescrito pelo interceptor global do `token` de
staff se os dois convivessem no mesmo navegador.

Páginas (`frontend/src/pages/`): `Login`, `Dashboard`, `Alunos` / `AlunoDetalhe`,
`Turmas` / `TurmaDetalhe`, `Chamadas`, `Financeiro`, `Exames` / `ExameDetalhe`,
`Relatorios` / `RelatorioPage`, `Configuracoes`, `CheckinPublico`, `ReciboPage`,
`AvaliadorExame`, `ExameFichaPage`, `ExameRelatorioPage`.

Componentes compartilhados (`frontend/src/components/`): `Avatar` (foto do aluno com
fallback de iniciais), `GraficoArea` (gráfico de área em SVG puro, sem dependência
externa, usado no painel financeiro) e `AssinaturaPad` (assinatura desenhada à mão
em `<canvas>`, salva por escola — ver "Financeiro" abaixo).

O token JWT é guardado em `localStorage` e injetado em toda requisição via
interceptor do axios (`App.js`).

### Alunos

- Lista alterna entre **Ativos / Inativos / Todos** (botão de filtro); por padrão
  mostra só ativos, inclusive no dashboard (contagens e relatórios já filtram
  `ativo: true`).
- Desativar/ativar um aluno é uma ação imediata, sem diálogo de confirmação —
  reativar é trivial pela aba "Inativos", então não há necessidade de fricção.
- Cabeçalhos da tabela (Nome, Apelido, Matrícula, Artes Marciais) são clicáveis
  para ordenar. A coluna **Artes Marciais** concatena os nomes distintos das
  artes em que o aluno tem algum registro em `GraduacaoAluno`.
- Avatar (foto ou iniciais) do lado esquerdo de cada linha; upload de foto direto
  no formulário de edição (`Escolher arquivo` → sobe na hora, sem precisar salvar
  o resto do formulário).
- Histórico de frequência no perfil (`AlunoDetalhe`) mostra presenças **e**
  ausências, não só presenças.

### Turmas

Clicar no nome de uma turma abre `TurmaDetalhe`, com:
- **Alunos matriculados**: avatar, nome + badge da graduação atual (`FaixaAtual`),
  botão "Desmatricular" e um modal "+ Novo" para matricular um aluno ativo
  ainda não matriculado (com seleção opcional da faixa atual, filtrada por
  `arte_marcial_id` da turma).
- **Informações gerais**: dias/horário, professor, sala, arte marcial e
  **taxa de matrícula** (opcional, editável inline como o campo Professor —
  em branco = turma não cobra taxa).
- **Aulas**: histórico com presentes/ausentes por aula (via `GET /aulas?turma_id=`).

Matricular um aluno numa turma é o que habilita a chamada/check-in daquela
turma a contar presença para ele. Dá pra matricular por dois caminhos: pelo
modal "+ Novo" na própria `TurmaDetalhe`, ou pelo botão "+ Matricular" na
caixa "Turmas Matriculadas" do perfil do aluno (`AlunoDetalhe`) — mesmo
endpoint (`POST /matriculas`) nos dois casos. Se a turma tem `taxa_matricula`
configurada, matricular gera automaticamente uma fatura avulsa dessa taxa —
só na primeira vez (não recobra ao reativar uma matrícula existente).

### Chamadas

Detalhe de uma aula mostra presentes, ausentes e check-ins por QR Code ainda
não validados, cada um com avatar (foto ou iniciais, mesmo componente
`Avatar`) ao lado do nome — inclusive na busca de "aluno de outra turma".
Botão "Sincronizar Check-in Online" puxa os check-ins do módulo satélite
(ver seção própria acima). Botão "Validar Todos" no card de pendentes QR
valida todos de uma vez (mesmo padrão do "Marcar todos presentes" dos
ausentes) sem remover a validação individual por aluno.

### Financeiro

Abas **Painel** (indicadores + gráfico de ganhos vs a receber) / **Planos** /
**Assinaturas** / **Faturas**. Uma Assinatura vincula aluno + plano + dia de
vencimento; faturas são geradas automaticamente (ver "Geração de faturas" acima).
Pagamento aceita juros/desconto com total recalculado ao vivo; recibo abre em
nova aba, imprimível. A assinatura que aparece no recibo é **por escola**
(`Escola.assinatura_url`), desenhada em Configurações → "Assinatura para
Recibos" (`AssinaturaPad`, canvas) e salva no servidor — sem isso, o recibo
simplesmente não mostra assinatura (sem quebrar o resto). Cabeçalho da tabela
de Faturas é clicável e ordenável (mesmo padrão de `Alunos.js`), com avatar
do aluno na coluna Nome. Ordenação padrão é por **Status** — Vencida primeiro,
depois Pendente (em aberto), por último Paga —, com nome do aluno como
critério de desempate dentro do mesmo status. Fatura avulsa (ex: taxa de
matrícula) não tem Plano vinculado — a coluna "Plano" cai pra `descricao`
nesses casos. Além da busca por aluno e do filtro de status, há uma combo
**Plano** que lista os planos presentes nas faturas (inclusive desativados)
e a opção "Avulsa (sem plano)"; filtro feito no frontend por `plano_id`.

**Instituições parceiras** (aba Instituições; requisitos em
`gestao-financeira/escola-lote-e-repasse.md`). Cada instituição tem forma de
recebimento — A (`repasse`: o professor recebe tudo e repassa) ou B
(`liquido`: a instituição cobra e deposita já descontado no mês seguinte) —,
regra de divisão (percentual ou valor fixo por mês, sempre a **parte da
instituição**) e dia previsto. A instituição vem da assinatura, senão do
plano; a regra, da assinatura, senão do plano, senão da instituição; o valor
da mensalidade, da assinatura (por mês, via "Valores por aluno"), senão do
plano. Tudo isso é **gravado na mensalidade quando ela nasce**
(`services/mensalidadeService.camposFinanceiros`, cálculo em centavos em
`utils/divisaoFinanceira.js`): mudar o cadastro não altera faturas
existentes, a não ser que o usuário aceite "aplicar às N em aberto" (pagas
nunca mudam). `data_prevista_recebimento` define a fatura vencida; na forma
B ela aparece como "Aguardando instituição" até o depósito previsto. Cada
pagamento grava `valor_pago` (bruto, o do recibo) = `valor_instituicao` +
`valor_liquido`. Histórico anterior a 29/12/2026 fica sem divisão
(líquido = bruto). Testes: `docker compose exec backend npm test`.

**Receber em lote** (Faturas → "Receber em lote", só instituições da forma
B): escolhe instituição e mês, informa data, forma e valor depositado; as
mensalidades em aberto do mês vêm marcadas (atrasadas de meses anteriores
podem ser incluídas). Para depósito adiantado (a instituição paga em
dezembro as mensalidades de janeiro), o mês pode ser o seguinte ao atual: as
mensalidades dele são geradas na hora, só dessa instituição
(`gerarFaturasPendentes(escola_id, { ate, instituicao_id })`). O servidor recalcula esperado e diferença; com
diferença, só confirma com motivo, e a diferença é distribuída na proporção
do bruto. Tudo ou nada, em transação com lock. Pagamento de lote só sai
desfazendo o lote inteiro (o lote fica no histórico como desfeito). O
demonstrativo anexado fica em `backend/arquivos-privados/` (fora de
`/uploads`, que é público, e fora do Git) e é baixado só pela rota
autenticada.

**Leitura do demonstrativo**: na mesma tela, anexe o Excel ou cole os
prints (Ctrl+V) e clique em "Ler demonstrativo". A leitura é local (Excel
pelos valores das células; imagem e PDF por OCR célula a célula, com
tesseract). O sistema relaciona cada linha a um aluno em aberto da
instituição — e memoriza a relação para os meses seguintes —, aponta
divergências (repasse fora da regra, valor cheio diferente do cadastro,
data fora do mês, leitura incerta) e confere linhas = documento = baixas =
depósito. Em Instituições → editar, "Leitura do demonstrativo" fixa
colunas e o uso das cores (verde pago, vermelho não pagou).

"Aplicar às N em aberto" não é um botão: é a pergunta que aparece ao salvar
uma instituição, um plano ou uma assinatura quando há faturas pendentes
afetadas. Sem pendentes, não aparece; as próximas faturas já nascem com a
instituição e a divisão.

**Repasse** (Instituições → "Repasses"; coluna "A repassar" na lista): o a
repassar é a parte da instituição dos pagamentos sem repasse e que não
vieram de lote (forma A, e na forma B só a baixa marcada "recebido direto do
responsável", obrigatória ali). Escolhe a data limite, registra data, forma
e comprovante (pasta privada); o repasse desfeito fica no histórico e os
pagamentos voltam ao a repassar. Pagamento já repassado não se desfaz.
Demonstrativo imprimível em `/repasse/:id/demonstrativo`. O **Painel** mostra
o ganho líquido (`valor_liquido`), o bruto, a parte das instituições e o a
repassar; o relatório Financeiro usa a divisão gravada e filtra por
instituição.

**Integração com o Finanças Familiar** (`~/financas-familiar`, que busca os
dados): `GET /api/integracoes/financas/recebimentos?desde=AAAA-MM-DD`, só
leitura, com a chave `FINANCAS_API_KEY` (nunca o JWT). Pagamento individual
sai com bruto, próprio e terceiros; lote sai como um único recebimento (o
depósito); entram também os repasses pagos e as mensalidades previstas para
90 dias. Desfeitos somem da resposta; aluno só como iniciais.

### Exames

Lista de exames (`Exames.js`) com status (Planejamento / Em andamento /
Finalizado). Dois jeitos de criar: "+ Novo Exame" copia o roteiro do exame
mais recente da arte marcial, se existir; "🌟 Começar com base em roteiro
padrão" copia especificamente do exame marcado como **Roteiro Padrão**
daquela arte (`Exame.tipo = 'roteiro_padrao'`, só um por arte marcial —
marcar um novo rebaixa o anterior automaticamente). `ExameDetalhe.js` reúne
o "Roteiro do Exame" (fases/critérios, editável só em planejamento),
participantes, avaliadores (com PIN visível pra repassar), sorteio por
fase, uma grade de progresso (status/nota por aluno × fase, com botão
"reabrir" nas finalizadas), o relatório final com "Confirmar graduação"
por aluno, e botões pra marcar/desmarcar o exame como Roteiro Padrão e
excluí-lo — **Roteiro Padrão nunca pode ser excluído** direto, precisa ser
desmarcado primeiro. Ver "Módulo de Exame de Faixa" acima pras regras
completas.

### Pedagógico (conteúdo técnico das aulas)

- **Na chamada** (e em Treinos Extras): card "Técnicas da aula". Lista primeiro
  as técnicas do nível da turma (faixas dos matriculados + presentes na data),
  depois revisão e avançadas — nada é bloqueado. Cor = quantas vezes foi dada
  (nesta turma ou em todas). Bloco inclui tudo de uma vez; remove-se item a item.
- **Menu Pedagógico**: uma aba por modalidade, com dashboard (filtros período,
  turma, aluno, faixa, categoria, técnica) e cadastro de técnicas e blocos.
- **Karatê em três partes** (`tecnicas.parte`): KIHON, KATA e KUMITE; a categoria
  detalha o KIHON (Zuki, Uke, Geri...). Equilíbrio entre partes é medido em % de
  aulas; categorias só são comparadas dentro da mesma parte. Jiu-Jitsu: nulo.
- Katas: os 26 do Shotokan + Kitei; os que não estão nos programas ficam na
  faixa Preta (sem faixa contariam como programa de todas).
- **Conteúdo por graduação** (`aulas.conteudo_por_faixa`, checkbox na aula): cada
  presente só leva, das técnicas registradas, as do programa da faixa que tinha
  no dia. Técnica de faixa sem ninguém presente não conta como dada. Botões
  "+ KIHON/KATA/KUMITE de cada faixa" incluem o programa das faixas presentes.
  Regra única em `tecnicasValidas` (dashboard e mapa de calor).
- Tabelas: `tecnicas`, `tecnicas_faixas` (faixa de QUEM TREINA; sem faixa =
  todas), `blocos_tecnicas` + `_itens` (só atalho; a aula guarda técnicas),
  `aulas_tecnicas`, `ciclos_pedagogicos` (zeragem manual).
- Contagem: ano corrente, ou desde a última zeragem no ano. Zerar não apaga nada.
- Técnica já dada em aula nunca é apagada, só desativada.
- Cálculos em `utils/analisePedagogica.js` (puro, sem banco); rotas em
  `/api/pedagogico`. Carga inicial: `src/scripts/2026-12-pedagogico.js`
  (currículo em `constants/curriculoTecnico.js`; pula modalidade já carregada).

### Evolução Infantil

Acompanhamento pedagógico das turmas de educação infantil com as 19
"Fichas de Evolução do Aluno — Karatê Infantil"
(`modulo-karate-infantil/*.pdf`). Só entram turmas marcadas com
"Turma de educação infantil" na tela da turma (`turmas.educacao_infantil`).

- **Catálogo** em `backend/src/constants/evolucaoInfantil.js` (fonte única,
  servido em `GET /api/evolucao-infantil/modelos`): Observação Inicial, 13
  fichas temáticas (Atenção e Escuta … Autonomia), Mensal, Trimestral,
  Metas, Registro Livre e Resumo. Escala igual em todas: PA / ED / RS / DA
  (observação pedagógica, não é nota). As fichas salvas guardam só chaves —
  **não renomeie chaves do catálogo**, só rótulos.
- **Uma tabela**: `fichas_evolucao_infantil` (`niveis`, `textos`, `blocos`
  em JSON; FKs com RESTRICT). Uma Mensal por aluno/turma/mês (409 se repetir).
- **Trimestral não tem níveis próprios**: a grade mostra os níveis das 3
  Mensais do período; o professor escreve só as observações.
- **Sugestão**: na Mensal e no Resumo, "✨ Sugerir pelas fichas temáticas"
  preenche as áreas vazias com a média arredondada dos itens das temáticas
  do período (`GET /api/evolucao-infantil/sugestao`).
- Telas: menu **Evolução Infantil** (turma → mês → quem tem Observação
  Inicial/Mensal, atalhos "+ registrar"), card no perfil do aluno com linha
  do tempo mensal, e impressão no layout do PDF em
  `/evolucao-infantil/ficha/:id`.
- **Mapa da turma** (aba no menu): Mensal do mês em grade aluno × área,
  setas de mudança vs. mês anterior, presenças no mês e média da turma por
  área (`GET /api/evolucao-infantil/turmas/:turma_id/mapa`).
- **⚡ Preencher Mensal**: tela rápida (pensada pro celular) só com os
  níveis, aluno por aluno, com o nível do mês anterior tracejado e opção de
  copiá-lo nos vazios. Salva em lote
  (`POST /api/evolucao-infantil/turmas/:turma_id/mensal-lote`) sem apagar
  os textos de uma Mensal já escrita.
- **📄 Relatório semestral** para os pais: período (1º/2º semestre ou datas
  livres) e crianças escolhidas; uma página A4 por criança com presença,
  gráfico por área (nível do início → atual), pontos fortes, o que mais
  avançou e foco. Sai só dos níveis das Mensais (sem texto do professor) e
  inclui quem tem ficha no período mesmo sem matrícula ativa
  (`GET /api/evolucao-infantil/turmas/:turma_id/semestral`, página
  `/evolucao-infantil/semestral/:turma_id`).
- Acesso: admin e professor da turma (`ehDonoDaTurma`).

### Incentivo ao Esporte

Gestão do Programa Municipal de Incentivo ao Esporte de Curitiba (Resolução
CIE 004/2026) — módulo isolado do resto do sistema (rotas só admin, como
Financeiro). `IncentivoEsporte.js` tem 3 abas: **Participantes** (Atletas —
aluno matriculado ou avulso — e Técnicos; avulso nunca aparece na lista de
Alunos, mesmo padrão de `Conquista.nome_atleta` pra atleta sem cadastro
ativo), **Contrapartidas** e **Despesas** (visão geral cruzando todos os
participantes). Clicar num participante abre `ParticipanteIncentivoDetalhe.js`
com:

- **Pessoa Jurídica** (entidade/CNPJ) é o 3º tipo de participante
  (`tipo_pessoa: 'pessoa_juridica'`): razão social em `nome`, `cnpj`
  validado, sede no endereço, presidente em `responsavel_legal_*`,
  `responsavel_financeiro_*`, `projeto_nome`, `local_execucao`, modalidade
  (`arte_marcial_id`). Tela própria (`CamposPJ` / `SecaoDadosPJ`), com
  opção de pré-preencher a partir de uma entidade da aba Entidades.
  Checklist `CHECKLIST_PESSOA_JURIDICA` (19 itens — Decreto 1985/2025 Art.
  23 §3º + Quadro de Normas da Resolução); sem comprovação de residência.
  Anexos gerados só pra PJ: X (lista nominal — usuário escolhe os alunos),
  XV/XVI (termo de fomento FMEL), XX (não-enquadramento antecedentes) e
  XXI (responsável técnico, dados do RT digitados). `gerar_para` é lista
  de tipos e é validado no backend. Trocar "atende menores" (PJ ou
  técnico) troca sozinho no checklist certidões de antecedentes ↔ Anexo
  XX/XIX (`sincronizarChecklistMenores`, só remove item vazio).
- **Documentos**: checklist auto-semeado ao criar o participante (varia por
  tipo Atleta/Técnico/Pessoa Jurídica e por condição — menor de 18, atua com menores —, ver
  `constants/incentivoEsporte.js`), cada item com upload de arquivo e status
  (pendente/recebido/aprovado/rejeitado). `DocumentoIncentivo.ordem` guarda a
  posição no array canônico do checklist — sem isso a exibição ficaria na
  ordem arbitrária de `created_at` (todo item semeado junto tem o mesmo
  timestamp). A lista de Participantes mostra uma barra de progresso
  (documentos com status ≠ pendente ÷ total do checklist), calculada em
  `GET /incentivo-esporte/participantes` (campo `documentos_progresso`).
  Item marcado `multiplo: true` no catálogo (`comprovantes_resultado` do
  atleta, `max: 3` — a prefeitura exige anexos separados, não um PDF só; e
  `vinculo_atleta_tecnico` do técnico, Anexo XII, uma declaração por atleta,
  sem `max` = sem limite) aceita várias linhas de `DocumentoIncentivo` com o mesmo
  `tipo_documento`; a UI agrupa as instâncias sob um cabeçalho único
  ("Comprovante 1", "Comprovante 2"...), cada uma com seu próprio "Enviar
  arquivo" — o botão "+ Adicionar mais um comprovante" só aparece quando
  todo slot existente já tem arquivo (senão ficava ambíguo com o "Enviar
  arquivo" do slot ainda vazio) e some ao atingir o limite.
  Item com `dados_resultado` (comprovantes de resultado) pede, em cada
  arquivo, evento (`RESULTADO_EVENTOS`: estadual / nacional / internacional
  / convocação seleção / ranking nacional / ranking internacional / outros),
  colocação, ano (só ano atual e anterior — validade de 2 anos), título da
  competição e entidade promotora (colunas `resultado_*` em
  DocumentoIncentivo; "Preencher com uma conquista do histórico" copia de
  Conquistas). Saem no LEIA-ME por arquivo; faltando = pendência.
  **Leitura automática local** (`services/leituraComprovante.js`, sem IA,
  nada sai do servidor): `pdftotext` (OCR com `tesseract -l por` pra foto
  ou PDF escaneado — ambos instalados no Dockerfile do backend) + regras
  pra achar competição, entidade (cabeçalho ou sigla — tabela `SIGLAS`),
  ano, colocações e tipo de evento (pelo nome da competição primeiro: logo
  com "World ... Federation" enganava o OCR). `POST
  /documentos/:id/ler-resultado` só sugere; a tela lê sozinha quando o
  comprovante tem arquivo e dados vazios, preenche sem salvar, deixa
  escolher entre várias colocações e alerta ano fora da validade.
  Comprovação de residência (Art. 17 da Resolução) tem 3 caminhos, não é um
  item genérico: proprietário do imóvel → só a própria conta; menor nascido
  a partir de 2009 que mora com o responsável (§4) → só a conta no nome
  dele; todo o resto → conta em nome de terceiro + Declaração de Residência
  assinada por ele (Anexo IX) + comprovação de vínculo com Curitiba.
  Campos `ParticipanteIncentivo.proprietario_imovel`/`mora_com_responsavel`
  decidem o caminho (`resolverCaminhoResidencia`); os itens
  `declaracao_residencia_anexo_ix`/`vinculo_curitiba` só entram no
  checklist no terceiro caminho (`condicao: 'requer_declaracao_residencia'`
  no catálogo), e o `comprovante_residencia` ganha um `nome_exibicao`
  dinâmico deixando claro em nome de quem a conta precisa estar. Editar
  esses 2 campos depois de criado o participante roda
  `sincronizarChecklistResidencia`: adiciona os itens que passaram a ser
  exigidos (idempotente, nunca duplica) e remove os que deixaram de ser —
  mas só se ainda estiverem vazios (`pendente` e sem arquivo); um item já
  preenchido nunca é apagado sozinho, só pelo botão "remover" manual.
  Primeiro item do checklist (atleta e técnico): **Login e senha do Sistema
  Incentivo online (e-Cidadão)** (`tipo: 'credencial'` no catálogo) — não é
  upload; a UI mostra login, senha mascarada e botões Mostrar/Copiar/Editar.
  A senha fica em `CredencialIncentivo.senha_cifrada` (AES-256-GCM, chave
  `CREDENCIAIS_KEY`, id do participante como AAD — não é bcrypt porque
  precisa ser lida de volta). `GET .../participantes/:id/credencial` devolve
  só o login; texto claro só via `POST .../credencial/revelar` (loga quem
  revelou, `Cache-Control: no-store`). Salvar marca o item como `recebido`,
  apagar volta pra `pendente`; remover o item do checklist apaga a
  credencial junto.
  Vínculo federativo (possui/não possui + entidade) usa o cadastro da aba
  **Entidades** (`EntidadeFederativa`: nome, CNPJ validado e formatado,
  cidade sede, soft delete) — combo no cadastro e no "✎ Editar" do
  participante. Ao salvar, `vinculo_federativo_entidade/cidade` viram
  espelho da entidade ("NOME - CNPJ ..."); o Anexo XVII lê a entidade na
  hora da geração (`fonte: 'entidade.nome_cnpj'` / `'entidade.cidade'`),
  com fallback pro texto legado. É editável no "✎ Editar" do participante; ao trocar, a tela avisa pra remover o anexo
  antigo (XVII↔XVIII) e gerar o novo.
- **Esportes** (aba própria): o esporte/modalidade do participante vem do
  cadastro `EsporteIncentivo` do módulo — não das artes marciais da escola,
  pra consultoria atender qualquer esporte (natação etc.) sem poluir
  turmas/graduação. Flag `olimpico` (programa de LA 2028 → Anexo I x II),
  só informativa. O combo de esporte tem "+ Novo esporte..." pra cadastrar
  na hora. Alimenta a modalidade dos Anexos X e XI.
- **Projeto (formulário da prefeitura)** (seção no participante): os 5
  campos da tela "Projeto" do Sistema Incentivo online — modalidade (do
  esporte), currículo (`curriculo_esportivo`; "Gerar a partir do
  histórico" monta texto com faixa, tempo de escola e principais pódios
  das Conquistas), objetivos (`ObjetivoIncentivo`: competição do
  calendário + prova + categoria + meta campeão/pódio/top 5/participar,
  ou texto livre), competições previstas (`CompeticaoPrevistaIncentivo` +
  as citadas nos objetivos) e locais de treino (`LocalTreinoIncentivo` =
  local do cadastro `LocalTreino` da aba **Locais** + dia + horário — o
  participante só escolhe o local; "Importar das turmas do aluno" copia os
  horários das turmas ativas da arte do esporte, achando o local pela sala
  ou criando-o a partir do nome "Nome\nEndereço" da sala). Faixa, conquistas
  e turmas filtradas pela arte marcial de mesmo nome do esporte.
  Textos em `utils/textoProjeto.js`; saem no topo do LEIA-ME do "Baixar
  projeto", campo a campo, e faltas viram pendências. Aba **Calendário**:
  competições futuras (mesma tabela `competicoes` das Conquistas, com
  `data_inicio`/`data_fim`/`periodo_texto`); FKs de objetivos/previstas
  pra competição são RESTRICT e a remoção é bloqueada se estiver em uso.
- **Baixar projeto** (botão no topo do participante): .zip com todos os
  arquivos do checklist numerados na ordem do checklist (itens múltiplos
  dividem o número com (1), (2)...) + `00 - LEIA-ME.txt` listando
  incluídos, pendentes (sem arquivo) e atenção (gerado sem assinatura,
  rejeitado, vencido, arquivo sumido do disco). Login/senha da prefeitura
  nunca entram. `GET /incentivo-esporte/participantes/:id/pacote-projeto`
  (pizzip, sem dependência nova).
- **Contrato de consultoria** (botão no topo do participante): formulário
  com os dados do consultor, do contratante (vindos do cadastro, editáveis
  sem alterar o cadastro; PF, PF menor com responsável legal, ou PJ com
  representante) e as condições (percentual, forma/prazo de pagamento,
  prazos, pesos das etapas) → PDF pra download (`POST
  /incentivo-esporte/participantes/:id/contrato-consultoria`). Não entra no
  checklist. Dados do consultor e condições ficam no localStorage do
  navegador. Texto do modelo em
  `templates/incentivo-esporte/contrato-consultoria.py` (gera o .docx —
  rodar de novo após mudar o texto).
- **Gerar anexo padrão**: preenche automaticamente um dos Anexos oficiais da
  prefeitura (IX, XI, XII, XVII, XVIII, XIX, XXI — os 4 exclusivos de Pessoa
  Jurídica não são suportados) e devolve um PDF pronto pra imprimir/assinar
  — **direto como download, sem entrar no checklist como entregue** (sem
  assinatura o documento não vale). O usuário assina e envia pelo item
  correspondente (`item_checklist` em `ANEXOS`, ex: XVII/XVIII →
  `vinculo_federativo`). Só se esse item não existir mais no checklist
  (usuário removeu, ou anexo sem item — XII de atleta, XXI) ele é criado
  como **pendente**; a tela mostra um aviso dizendo em qual item enviar o
  arquivo assinado.
  Campos que já existem no cadastro do participante (e do técnico
  vinculado, quando aplicável) vêm preenchidos sozinhos; só pede o resto.
  Anexo IX (Declaração de Residência) sai com o endereço completo em 2
  linhas — "Rua, nº - Bairro" / "CEP 00000-000 - Cidade/UF" (`fonte:
  'endereco_completo'`) — e só é gerado se o participante tiver endereço,
  bairro, CEP, cidade e UF preenchidos (senão 400 com o que falta).
  Anexo XI (relação de atletas do técnico): o modal de geração lista os
  atletas ativos do módulo com checkbox e o usuário escolhe quem entra
  (pré-marca os que têm `tecnico_responsavel_id` apontando pro técnico);
  o backend recebe `atletas_ids` e ignora ids de outra escola, inativos ou
  que não sejam atleta.
- **Contrapartida Social**: campanha de doação, divulgação em rede social ou
  exposição de bandeira/banner — cada uma com status pendente/cumprida e
  comprovante opcional.
- **Despesas da Verba**: lançamento por rubrica do edital (categoria +
  valor + data), com **dois status independentes** — `comprovante_url`
  (tem o comprovante anexado?) e `reportado_prefeitura` (já foi lançado no
  sistema da prefeitura?) — não é um único ciclo de vida, os dois evoluem
  em paralelo pro mesmo lançamento.
- **Taxa de gestão**: flag simples (paga/pendente) — acordo privado entre
  quem gerencia o projeto e o participante, sem relação com o edital.

**Preenchimento de anexos, por baixo dos panos**: os `.docx` originais da
prefeitura foram editados uma vez (lacunas viraram tags `{campo}` do
`docxtemplater`; o Anexo XI usa um loop de tabela `{#linhas}...{/linhas}`
pra listar os atletas) e salvos em `backend/src/templates/incentivo-esporte/`.
Em runtime, `anexoService.js` usa `docxtemplater`+`pizzip` pra preencher o
`.docx` e `soffice --headless --convert-to pdf` (LibreOffice, instalado no
`Dockerfile` do backend) pra converter o resultado em PDF — isola o `HOME`
do processo a cada chamada pra evitar trava de perfil quando duas gerações
rodam ao mesmo tempo.

**Recibos FTPK e Nataraja** (abas do Incentivo ao Esporte): recibos que o
tesoureiro valida e assina no satélite `recibos-online/` de cada entidade.
"+ Novo recibo" emite pela tela: aluno numa caixa de seleção, texto de um
recibo anterior como modelo, valor (reais inteiros), data e cidade; o
sistema numera (FTPK `0.00XX`, Nataraja `N/AAAA`), pega nome e CPF do
cadastro, mostra a prévia e envia como pendente, com a mensagem pronta para
avisar o tesoureiro. "Retirar" tira um pendente enviado por engano; depois
da validação, "Sincronizar" traz o recibo assinado para imprimir.

### Relatórios

Grid de cards com filtro próprio por relatório (campo de busca no topo pra achar
um específico). "Gerar Relatório" abre o resultado em nova aba, página imprimível
— mesmo padrão do recibo. 9 relatórios: Alunos por Graduação, Alunos por
Turma-Horário, Ficha Cadastral Resumida, Aulas & Frequências (Turma, com modos
Relação/Quantitativo), Aulas & Frequências (Aluno), Aniversariantes por Mês,
Frequência: Presença Mínima, **Exame de Faixa** (lista só os alunos indicados ao próximo exame na tela do aluno, com checkbox → nome, idade, graduação atual e pretendida, aulas na faixa atual), **Frequência: % de Presença** (todo aluno ativo
e o % de carência cumprida em relação à faixa atual — aulas presentes desde o
início da graduação atual ÷ `CriterioGraduacao.min_aulas` da faixa; filtro por
Programa Marcial e por Turma; ordena por Nome, Graduação ou Percentual) e
**Financeiro: Pagamentos** (filtro por Turma e/ou Plano de Pagamento e por
período; lista os pagamentos do recorte e traz no cabeçalho um briefing de
indicadores — recebido no período, ticket médio, alunos pagantes, situação
atual de inadimplência do mesmo recorte (em aberto, vencidas, valor a
receber), e "% do Contratante": campo numérico preenchido por quem gera o
relatório — não é um dado cadastrado, varia por acordo — usado só pra
calcular o indicador "Contratante" (recebido no período × percentual), o
repasse de quem cede o espaço das aulas; único relatório com botão
"Exportar XLS" — gerado no navegador via `exceljs`, 2 abas (Resumo +
Pagamentos), sem endpoint novo no backend). Ambos os relatórios de carência
contam presença em qualquer turma da
mesma arte marcial desde o início da graduação — não só nas turmas
matriculadas hoje, pra não subcontar quem trocou de turma/horário no meio do
caminho.

## Documentos do projeto

- [`PRD.md`](./PRD.md) — requisitos completos, user stories (US-01 a US-06) e
  detalhamento das tarefas T-01 a T-15
- [`Progress.txt`](./Progress.txt) — tracker de progresso das tarefas
- [`CLAUDE.md`](./CLAUDE.md) — instruções, boundaries e fluxo de trabalho para
  agentes de IA que colaboram neste repositório

## Status

Todas as 15 tarefas do MVP (T-01 a T-15) descritas no PRD estão concluídas.
Trabalho atual é refinamento pós-MVP — ver `Progress.txt` (FASE 2 a FASE 10):
reescrita da tela de Chamadas, módulo de Gestão Financeira completo (planos,
assinaturas recorrentes, faturas com geração automática, recibo imprimível),
módulo de Relatórios (8 relatórios básicos inspirados no iDojo), foto do aluno,
histórico de frequência com ausências, correções de cadastro (CPF como
identificador único do aluno, e-mail deixou de ser único pra permitir irmãos
compartilhando o e-mail dos pais), módulo satélite de check-in online
(`checkin-online/`, ver seção própria acima) — já em produção no Google
Cloud, faltando só a reimpressão física dos QR Codes das salas — e
assinatura do recibo passando a ser desenhada e salva por escola (sem mais
depender de um arquivo local no repositório), essencial pra outras escolas
usarem o sistema, ajustes pós-lançamento (fatura gerada com 5 dias de
antecedência do vencimento, tabela de Faturas ordenável por status,
avatar do aluno em Chamadas e Faturas, cabeçalho ordenável em Critérios
de Graduação, botão "Validar Todos" nos check-ins QR pendentes, relatório
novo "Frequência: % de Presença", faixas com edição e duas cores,
critérios de graduação editáveis, confirmação antes do check-in, correção
de turma inativa aparecendo em aula), e o novo **Semáforo de Graduação**
(ver seção própria acima) — indicador de risco pra bater a carência da
faixa a tempo do próximo exame, com data de exame configurável por arte
marcial e cálculo de feriados nacionais, e o novo **Módulo de Exame de
Faixa** (ver seção própria acima) — ferramenta opcional pra apoiar a
avaliação no dia do exame, com roteiro customizável de fases/critérios por
arte marcial, sorteio de avaliadores (login descartável por PIN), cálculo
automático de nota, ficha e relatório imprimíveis, e confirmação de
graduação integrada ao histórico do aluno.

Dezembro de 2026: instituições parceiras, recebimento em lote com leitura do
demonstrativo (Excel/OCR local), repasse, painel pelo ganho líquido e
integração com o Finanças Familiar (`gestao-financeira/escola-lote-e-repasse.md`,
etapas 1 a 4); emissão de recibos FTPK/Nataraja pela tela; relatório
semestral da Evolução Infantil.

Fora de escopo do MVP: gateway de pagamento, app mobile nativo, portal do aluno
com login, comunicação automática (WhatsApp/e-mail) e gestão de campeonatos.
