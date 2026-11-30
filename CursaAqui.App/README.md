# 🎓 Cursa Aqui - Aplicação Windows Forms (.NET C#)
### Sistema de Gestão Interna (Administrador & Secretaria)

Aplicação desktop desenvolvida em **C# .NET com Windows Forms**, projetada especificamente para atender aos atores internos da instituição de ensino **Cursa Aqui**, conforme a modelagem orientada a objetos e casos de uso do sistema.

---

## 🏛️ Modelagem e Orientação a Objetos

A arquitetura respeita estritamente o diagrama de classes e especialização:

```
                  ┌───────────────────────────────┐
                  │        UsuarioInterno         │  (Classe Abstrata)
                  │ ───────────────────────────── │
                  │ + Id: int                     │
                  │ + Nome: string                │
                  │ + Email: string               │
                  │ + Senha: string               │
                  │ + Cpf: string                 │
                  │ + Ativo: bool                 │
                  │ + TipoPerfil: PerfilUsuario   │
                  │ ───────────────────────────── │
                  │ + ObterDescricaoPerfil()      │
                  │ + PodeExecutar(funcionalidade)│
                  └──────────────┬────────────────┘
                                 │
                 ▲───────────────┴───────────────▲
                 │ (Generalização)               │ (Generalização)
  ┌──────────────┴───────────────┐ ┌─────────────┴───────────────┐
  │        Administrador         │ │          Secretaria         │
  │ ──────────────────────────── │ │ ─────────────────────────── │
  │ + NivelAutoridade: string    │ │ + SetorAtendimento: string  │
  │ + UltimoAcessoGerencial      │ │ + AtendimentosRealizadosHoje│
  │ ──────────────────────────── │ │ ─────────────────────────── │
  │ Governança, Configurações,   │ │ Operação diária, Alunos,    │
  │ Permissões e Relatórios      │ │ Matrículas e Atendimentos   │
  └──────────────────────────────┘ └─────────────────────────────┘
```

---

## 📋 Casos de Uso Implementados

### 👑 Perfil: Administrador
1. **Gerenciar Usuários Internos:**
   - Cadastro de novos administradores e operadores da secretaria.
   - Listagem com busca textual e filtros por perfil.
   - Ativação/Inativação de contas de acesso.
2. **Gerenciar Permissões:**
   - Matriz interativa de privilégios por funcionalidade.
   - Concessão e revogação dinâmica de acesso para cada perfil.
   - Aplicação em tempo de execução e persistência.
3. **Gerenciar Cursos:**
   - Cadastro, edição e consulta do catálogo acadêmico.
   - Configuração de código, título, carga horária, docente, vagas e status.
   - Ativação e inativação de cursos.
4. **Visualizar Relatórios (Gerenciais e Analíticos):**
   - Painel de indicadores com cards de métricas (total de alunos, cursos ativos, conclusões e taxa de sucesso).
   - Gráfico visual de distribuição de matrículas por curso renderizado via GDI+.
   - Tabela analítica com aproveitamento médio por curso.
   - Exportação do relatório gerencial analítico em formato `.txt`.
5. **Configurar Parâmetros do Sistema:**
   - Definição do período letivo vigente (ex: `2026.1`).
   - Média mínima de nota para aprovação (ex: `7.0`).
   - Carga horária máxima simultânea permitida por estudante.
   - Trava global para abertura ou fechamento de novas matrículas.
   - Dados de contato e endereço da instituição.

---

### 📝 Perfil: Secretaria
1. **Gerenciar Matrículas:**
   - Efetivação de novas matrículas vinculando aluno existente a curso ativo.
   - Validação automática de vagas e prevenção de matrícula duplicada no mesmo curso.
   - Alteração de situação acadêmica: **Ativa**, **Renovada**, **Trancada**, **Cancelada** ou **Concluída**.
   - Lançamento de notas e percentual de progresso.
2. **Consultar Cadastro:**
   - Busca instantânea de estudantes por Nome, CPF ou E-mail.
   - Visualização da ficha cadastral completa (dados pessoais, contato e endereço).
   - Histórico escolar do estudante com todos os cursos matriculados, notas e situações.
   - Emissão e exportação da Ficha Cadastral em `.txt`.
3. **Registrar Atendimentos:**
   - Geração automática de protocolo de atendimento (ex: `ATEND-2026-001`).
   - Registro de solicitações de **Alunos** ou **Visitantes**.
   - Acompanhamento de histórico e registro de providências tomadas.
   - Transição de status: **Aberto**, **Em Andamento**, **Concluído** ou **Cancelado**.
4. **Gerar Relatórios Administrativos:**
   - Emissão e visualização operacional formatada:
     - *1. Relação de Alunos Matriculados por Curso / Período.*
     - *2. Relatório de Atendimentos Realizados pela Secretaria.*
     - *3. Relação de Pendências Acadêmicas (notas baixas e matrículas trancadas).*
   - Exportação dos relatórios administrativos em arquivo de texto.

---

## 🔑 Credenciais Pré-cadastradas para Demonstração

Para facilitar a navegação e homologação, a tela de login inclui botões de **Acesso Rápido**.

> \* Os usuários são criados pela **API** (`Seed:Habilitado = true` e `Seed:SenhaPadrao` no `appsettings`). A senha da tabela só funciona se `Seed:SenhaPadrao` for `Trocar@123`; o Desktop exige que a API esteja em execução (`api.config.json`).


| Perfil | Nome | E-mail | Senha |
| :--- | :--- | :--- | :--- |
| **Administrador** | Carlos Eduardo Menezes | `admin@cursaaqui.com` | `Trocar@123` * |
| **Administrador** | Mariana Souza Ribeiro | `mariana.admin@cursaaqui.com` | `Trocar@123` * |
| **Secretaria** | Fernanda Lima Barbosa | `secretaria@cursaaqui.com` | `Trocar@123` * |
| **Secretaria** | Lucas Andrade Ferreira | `lucas.sec@cursaaqui.com` | `Trocar@123` * |

---

## 🚀 Como Executar

No terminal, a partir do diretório raiz ou da pasta `CursaAqui.App`:

```bash
cd "CursaAqui.App"
dotnet run
```

---

## 🔌 Integração com a CursaAqui-API

O desktop não guarda dados localmente: tudo é lido e gravado na API (Azure). O endereço fica em `api.config.json` (ou na variável de ambiente `CURSAAQUI_API_URL`).

| Tela | Endpoints usados |
| :--- | :--- |
| Login / sessão | `POST api/auth/login`, `GET api/auth/permissoes` |
| Usuários | `GET api/usuarios`, `POST api/usuarios`, `PATCH api/usuarios/{id}/ativo` |
| Permissões | `GET api/permissoes`, `PUT api/permissoes` |
| Cursos | `GET api/cursos`, `GET api/professores`, `POST/PUT api/cursos`, `PATCH api/cursos/{id}/ativo` |
| Matrículas | `GET api/alunos`, `GET api/matriculas`, `POST api/matriculas`, `PATCH api/matriculas/{id}/status`, `PATCH api/matriculas/{id}` |
| Atendimentos | `GET/POST api/atendimentos`, `PATCH api/atendimentos/{id}/status` |
| Parâmetros | `GET/PUT api/parametros` |

A API não possui `DELETE` para usuários, cursos, matrículas ou atendimentos; a "exclusão" no sistema é feita por **inativação/cancelamento**.
Teste de fumaça: `Testes/Testar-Integracao.ps1` (veja o cabeçalho do arquivo).
O login não vem mais preenchido: digite e-mail e senha de um usuário cadastrado na API.
