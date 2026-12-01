# Integração do site com a Cursa-API

O site passou a usar a API hospedada no Azure como fonte de verdade. O `localStorage` guarda apenas o token e um cache da sessão, apagado no logout.

**Endereço da API:** definido em `utils.js` (`API_BASE_URL`). No GitHub Pages usa o Azure; em `localhost` usa `http://localhost:5035`.
Para testar o site local contra outra API: `localStorage.setItem("cursaaqui_api_base", "https://...")` (a API só libera as origens configuradas em CORS).

## Arquivos
| Arquivo | Papel |
| --- | --- |
| `api.js` | Cliente HTTP (JWT, timeout de 60 s, mensagens de erro), sessão, catálogo e carga dos dados do aluno/professor |
| `course-api.js` | Sala de aula: matrícula, progresso, prova, avaliação, chat |
| `aluno-api.js` | Painel do aluno: treino rápido, medalhas, certificado |
| `professor-api.js` | Painel do professor: atividades, correção, alunos |

## Rotas da API usadas
| Tela | Endpoints |
| --- | --- |
| Login/cadastro | `POST /api/auth/login`, `POST /api/auth/cadastro`, `GET /api/auth/me` |
| Catálogo | `GET /api/cursos`, `GET /api/cursos/{id}/avaliacoes/resumo`, `GET /api/cursos/{id}/materiais` |
| Sala de aula | `POST /api/cursos/{id}/iniciar`, `PUT /api/matriculas/{id}/progresso`, `GET /api/cursos/{id}/prova`, `POST /api/cursos/{id}/tentativas`, `GET /api/tentativas/{id}` |
| Avaliação do curso | `GET .../avaliacoes/minha`, `POST /api/cursos/{id}/avaliacoes` |
| Chat | `GET/POST /api/cursos/{id}/chat`, `GET /api/cursos/{id}/chat/alunos` |
| Certificado | `POST /api/matriculas/{id}/certificado` |
| Painel do aluno | `GET /api/alunos/me/{dashboard,matriculas,tentativas,certificados}`, `GET /api/treino`, `POST /api/treino/responder` |
| Painel do professor | `GET /api/tentativas`, `PUT /api/tentativas/{id}/correcao`, `GET /api/professores/me/{resumo,alunos}` |

## Mudanças de comportamento
- Removidos: contas e dados de demonstração gravados no navegador, botões de acesso rápido com senha, escolha de perfil no cadastro, troca de "persona" no painel do aluno e sequência de dias fictícia.
- O cadastro cria conta de **Aluno**. Professores são criados pela administração (sistema desktop).
- Administrador e Secretaria não entram no site (usam o desktop).
- O XP, o nível, a nota da prova e o gabarito são calculados pela API, não mais pelo navegador.
- Ao abrir uma sala de aula o aluno **não** é matriculado; a matrícula é criada ao estudar o material, enviar a prova ou escrever no chat.
- Token expirado (401): o site limpa a sessão, volta para `index.html?auth=expired` e abre o login.
