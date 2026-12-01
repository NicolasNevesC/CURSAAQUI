// ============================================================
// api.js - Integração do site com a Cursa-API (Azure)
//
// Camada única de comunicação com a API. Responsável por:
//   • requisições HTTP (token JWT, timeout, mensagens de erro em PT-BR)
//   • sessão (login, cadastro, logout, expiração do token)
//   • carregar do banco os dados que as telas exibem (catálogo,
//     matrículas/progresso, tentativas/pareceres, certificados)
//
// As telas continuam lendo as mesmas estruturas de antes
// (user_courses_progress_<email>, teacher_activity_submissions),
// mas agora elas são sempre PREENCHIDAS A PARTIR DA API e servem
// apenas de cache da sessão. A fonte de verdade é o banco de dados.
// ============================================================

(function () {
  "use strict";

  const AUTH_KEY = "cursaaqui_auth";
  const REQUEST_TIMEOUT_MS = 60000; // o Azure pode levar um tempo para "acordar" na 1ª chamada
  const SLOW_NOTICE_MS = 6000;

  // ───────────────────────── erro padronizado ─────────────────────────
  class ApiError extends Error {
    constructor(message, status, data) {
      super(message);
      this.name = "ApiError";
      this.status = status || 0;
      this.data = data || null;
    }
  }

  function extractMessage(status, data) {
    if (data && typeof data === "object") {
      if (typeof data.erro === "string" && data.erro) return data.erro;
      if (data.errors && typeof data.errors === "object") {
        const first = Object.values(data.errors).flat()[0];
        if (first) return String(first);
      }
      if (typeof data.title === "string" && data.title) return data.title;
    }
    switch (status) {
      case 400: return "Dados inválidos. Confira as informações e tente novamente.";
      case 401: return "Sua sessão expirou. Entre novamente.";
      case 403: return "Você não tem permissão para esta ação.";
      case 404: return "Registro não encontrado.";
      case 409: return "Esta ação conflita com o estado atual dos dados.";
      case 429: return "Muitas tentativas seguidas. Aguarde um minuto e tente de novo.";
      default: return status >= 500
        ? "A API encontrou um problema. Tente novamente em instantes."
        : "Não foi possível concluir a operação.";
    }
  }

  // ───────────────────────── sessão (token) ─────────────────────────
  const Session = {
    getAuth() {
      try {
        const a = JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
        if (!a || !a.token) return null;
        if (a.expira && new Date(a.expira).getTime() <= Date.now()) {
          this.clear();
          return null;
        }
        return a;
      } catch (e) {
        return null;
      }
    },
    setAuth(token, expira) {
      localStorage.setItem(AUTH_KEY, JSON.stringify({ token, expira }));
    },
    token() {
      const a = this.getAuth();
      return a ? a.token : null;
    },
    // Remove token, usuário e TODOS os caches de dados da sessão
    // (evita que o próximo usuário do mesmo navegador veja dados do anterior).
    clear() {
      localStorage.removeItem(AUTH_KEY);
      const prefixes = [
        "user_courses_progress_", "chat_course_", "course_evaluation_",
        "course_reviews_summary_"
      ];
      const exact = ["users", "loggedUserEmail", "loggedUser", "selectedCourse",
        "teacher_activity_submissions", "teacher_summary", "teacher_students",
        "student_certificates", "chat_active_student", "custom_courses"];
      Object.keys(localStorage).forEach(k => {
        if (exact.includes(k) || prefixes.some(p => k.startsWith(p))) {
          localStorage.removeItem(k);
        }
      });
    }
  };

  let redirectingToLogin = false;
  function handleUnauthorized() {
    Session.clear();
    if (redirectingToLogin) return;
    const page = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    const isPublic = ["", "index.html", "cursos.html"].includes(page);
    if (isPublic) return; // páginas públicas continuam funcionando como visitante
    redirectingToLogin = true;
    window.location.replace("index.html?auth=expired");
  }

  // ───────────────────────── requisição HTTP ─────────────────────────
  async function request(method, path, opts) {
    opts = opts || {};
    const headers = { Accept: "application/json" };
    const token = opts.auth === false ? null : Session.token();
    if (token) headers["Authorization"] = "Bearer " + token;

    let body;
    if (opts.body !== undefined && opts.body !== null) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(opts.body);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), opts.timeout || REQUEST_TIMEOUT_MS);
    const slow = setTimeout(() => {
      if (typeof showToast === "function") {
        showToast("Conectando ao servidor… isso pode levar alguns segundos.");
      }
    }, SLOW_NOTICE_MS);

    let resp;
    try {
      resp = await fetch(API_BASE_URL + path, { method, headers, body, signal: controller.signal });
    } catch (err) {
      const msg = err && err.name === "AbortError"
        ? "O servidor demorou demais para responder. Tente novamente."
        : "Não foi possível conectar à API. Verifique sua internet e tente novamente.";
      throw new ApiError(msg, 0);
    } finally {
      clearTimeout(timeout);
      clearTimeout(slow);
    }

    let data = null;
    if (resp.status !== 204) {
      const text = await resp.text();
      if (text) {
        try { data = JSON.parse(text); } catch (e) { data = null; }
      }
    }

    if (!resp.ok) {
      if (resp.status === 401 && token && opts.auth !== false) handleUnauthorized();
      // A API retorna 403 quando ctx.Fail() é chamado no OnTokenValidated
      // (usuário inativo/inexistente), o que também indica sessão inválida.
      if (resp.status === 403 && token && opts.auth !== false) {
        const msg = data && typeof data.erro === "string" ? data.erro : "";
        const isSessionInvalid = !msg || msg.toLowerCase().includes("inativo") ||
          msg.toLowerCase().includes("inválido") || msg.toLowerCase().includes("invalido") ||
          msg.toLowerCase().includes("inexistente") || msg.toLowerCase().includes("sessão") ||
          msg.toLowerCase().includes("sessao");
        if (isSessionInvalid) handleUnauthorized();
      }
      throw new ApiError(extractMessage(resp.status, data), resp.status, data);
    }
    return data;
  }

  const Api = {
    ApiError,
    get: (p, o) => request("GET", p, o),
    post: (p, body, o) => request("POST", p, Object.assign({ body }, o)),
    put: (p, body, o) => request("PUT", p, Object.assign({ body }, o)),
    patch: (p, body, o) => request("PATCH", p, Object.assign({ body }, o)),
    del: (p, o) => request("DELETE", p, o)
  };

  // ───────────────────────── usuário do site ─────────────────────────
  // Converte o UsuarioDto da API para o formato usado pelas telas.
  function roleFromPerfil(perfil) {
    if (perfil === "Aluno") return "student";
    if (perfil === "Professor") return "teacher";
    return String(perfil || "").toLowerCase();
  }

  function toSiteUser(dto) {
    const auth = Session.getAuth();
    return {
      id: dto.id,
      name: dto.nome,
      email: dto.email,
      role: roleFromPerfil(dto.perfil),
      perfil: dto.perfil,
      xp: dto.xp != null ? dto.xp : 0,
      level: dto.nivel != null ? dto.nivel : 1,
      cpf: dto.cpf || "",
      phone: dto.telefone || "",
      avatarUrl: dto.avatarUrl || "",
      tokenExpiresAt: auth ? auth.expira : null
    };
  }

  async function login(email, senha) {
    const data = await Api.post("/api/auth/login", { email, senha }, { auth: false });
    return finishLogin(data);
  }

  async function register(payload) {
    const data = await Api.post("/api/auth/cadastro", payload, { auth: false });
    return finishLogin(data);
  }

  function finishLogin(data) {
    // O site só atende Aluno e Professor; Administrador/Secretaria usam o sistema desktop.
    if (data.usuario.perfil !== "Aluno" && data.usuario.perfil !== "Professor") {
      throw new ApiError(
        "Este acesso é do sistema administrativo (desktop). No site entram apenas alunos e professores.", 403);
    }
    Session.clear();
    Session.setAuth(data.token, data.expira);
    const user = toSiteUser(data.usuario);
    Storage.setLoggedUser(user);
    return user;
  }

  // Atualiza XP/nível/nome do usuário logado a partir da API.
  async function refreshUser() {
    if (!Session.token()) return null;
    const dto = await Api.get("/api/auth/me");
    const user = toSiteUser(dto);
    Storage.setLoggedUser(user);
    return user;
  }

  function logout() {
    Session.clear();
  }

  // ───────────────────────── catálogo de cursos ─────────────────────────
  function normTitle(str) {
    if (!str) return "";
    try {
      return String(str).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
        .replace(/[\s\-_–—]+/g, " ").trim();
    } catch (e) {
      return String(str).toLowerCase().trim();
    }
  }

  // Conteúdo "rico" local (aulas, quiz de reserva, PDF) indexado pelo título.
  let staticByTitle = null;
  function buildStaticIndex() {
    if (staticByTitle) return;
    staticByTitle = new Map();
    (window.courses || []).forEach(c => staticByTitle.set(normTitle(c.title), JSON.parse(JSON.stringify(c))));
  }

  let catalogFromApi = false;
  let catalogPromise = null;

  function mergeCourse(dto) {
    const base = staticByTitle.get(normTitle(dto.titulo)) || {};
    const level = dto.nivelMinimo || base.minLevel || 1;
    return Object.assign({}, base, {
      id: dto.id,
      apiId: dto.id,
      localId: base.id,
      title: dto.titulo,
      category: dto.categoria || base.category,
      area: dto.area || base.area,
      teacher: dto.professorNome || base.teacher || "Equipe CursaAqui",
      duration: (dto.cargaHoraria || parseInt(base.duration, 10) || 0) + "h",
      rating: dto.avaliacao != null ? Number(dto.avaliacao) : base.rating,
      reviewsCount: undefined, // preenchido por loadRatingSummaries()
      minLevel: level,
      image: dto.imagemUrl || base.image || "",
      description: dto.descricao || base.description || "",
      pdf: base.pdf || null,
      progress: dto.progressoAluno != null ? dto.progressoAluno : 0,
      lessons: base.lessons || [],
      ativo: dto.ativo !== false
    });
  }

  // Carrega o catálogo da API (público) e substitui o conteúdo de window.courses
  // NO MESMO ARRAY, para que todas as telas passem a enxergar os IDs reais do banco.
  // Se a API estiver fora do ar, mantém o catálogo local (modo leitura) e avisa.
  function loadCatalog(force) {
    if (catalogPromise && !force) return catalogPromise;
    buildStaticIndex();
    catalogPromise = (async () => {
      try {
        const list = await Api.get("/api/cursos");
        if (!Array.isArray(list) || list.length === 0) throw new ApiError("Catálogo vazio.", 200);
        const merged = list.filter(c => c.ativo !== false).map(mergeCourse);
        const target = window.courses;
        target.length = 0;
        merged.forEach(c => target.push(c));
        catalogFromApi = true;
      } catch (err) {
        catalogFromApi = false;
        console.warn("Catálogo da API indisponível, usando cópia local:", err.message);
        if (typeof showToast === "function" && !(err instanceof ApiError && err.status === 401)) {
          showToast("Sem conexão com o servidor. Exibindo o catálogo offline.");
        }
      }
      return window.courses;
    })();
    return catalogPromise;
  }

  // Busca média/quantidade reais de avaliações (em segundo plano) e atualiza os cards.
  async function loadRatingSummaries(onUpdate) {
    if (!catalogFromApi) return;
    const list = window.courses || [];
    await Promise.all(list.map(async c => {
      try {
        const r = await Api.get(`/api/cursos/${c.id}/avaliacoes/resumo`, { auth: false });
        if (r && r.quantidade > 0) {
          c.rating = Number(r.media);
          c.reviewsCount = r.quantidade;
        } else {
          c.reviewsCount = 0;
        }
      } catch (e) { /* mantém o valor do catálogo */ }
    }));
    if (typeof onUpdate === "function") onUpdate();
  }

  // ───────────────────────── área do aluno ─────────────────────────
  function fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return d.toLocaleDateString("pt-BR") + " " +
      d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }

  function courseById(id) {
    return (window.courses || []).find(c => c.id === id);
  }

  // Tentativa da API -> formato "submission" que as telas já sabem exibir.
  function attemptToSubmission(t, user) {
    return {
      id: t.id,
      userName: t.alunoNome || (user && user.name) || "",
      userEmail: t.alunoEmail || (user && user.email) || "",
      courseId: t.cursoId,
      courseTitle: t.cursoTitulo,
      score: t.acertos,
      totalQuestions: t.totalQuestoes,
      scorePercent: Math.round(Number(t.percentualAcerto)),
      quizPassed: !!t.aprovada,
      status: t.status === "Corrigida" ? "Corrigido" : "Pendente",
      feedback: t.feedback || "",
      submittedAt: fmtDate(t.dataRealizacao),
      correctedAt: t.dataCorrecao ? fmtDate(t.dataCorrecao) : null,
      _detailLoaded: false
    };
  }

  // Preenche, a partir do banco, as estruturas lidas pelas telas do aluno.
  let studentLoad = { at: 0, promise: null };
  function loadStudent(force) {
    // evita refazer as 3 consultas quando duas partes da mesma página pedem ao mesmo tempo
    if (!force && studentLoad.promise && Date.now() - studentLoad.at < 4000) return studentLoad.promise;
    studentLoad = { at: Date.now(), promise: fetchStudent() };
    return studentLoad.promise;
  }

  async function fetchStudent() {
    const user = Storage.getLoggedUser();
    if (!user) return null;
    const [mats, tents, certs] = await Promise.all([
      Api.get("/api/alunos/me/matriculas"),
      Api.get("/api/alunos/me/tentativas"),
      Api.get("/api/alunos/me/certificados")
    ]);

    // Última tentativa por curso (a API devolve da mais recente para a mais antiga)
    const lastByCourse = {};
    tents.forEach(t => { if (!lastByCourse[t.cursoId]) lastByCourse[t.cursoId] = t; });
    const certByCourse = {};
    certs.forEach(c => { certByCourse[c.cursoId] = c; });

    const records = {};
    mats.filter(m => m.status !== "Cancelada").forEach(m => {
      const c = courseById(m.cursoId) || {};
      const last = lastByCourse[m.cursoId];
      records[m.cursoId] = {
        id: m.cursoId,
        matriculaId: m.id,
        title: m.cursoTitulo,
        pdf: c.pdf || null,
        progress: m.progressoPercentual,
        status: m.status,
        materialAccessed: !!m.materialAcessado,
        studyCompleted: !!m.estudoConcluido,
        exercisesUnlocked: !!m.estudoConcluido,
        quizCompleted: !!last,
        quizPassed: last ? !!last.aprovada : false,
        quizScore: last ? last.acertos : 0,
        quizScorePercent: last ? Math.round(Number(last.percentualAcerto)) : 0,
        lastAttemptId: last ? last.id : null,
        certificateCode: certByCourse[m.cursoId] ? certByCourse[m.cursoId].codigoValidacao : null,
        certificateDate: certByCourse[m.cursoId] ? certByCourse[m.cursoId].dataEmissao : null,
        answers: {},
        openAnswer: ""
      };
    });
    localStorage.setItem(`user_courses_progress_${user.email}`, JSON.stringify(records));

    const subs = Object.values(lastByCourse).map(t => attemptToSubmission(t, user));
    localStorage.setItem("teacher_activity_submissions", JSON.stringify(subs));
    localStorage.setItem("student_certificates", JSON.stringify(certs));
    return { records, subs, certs, matriculas: mats };
  }

  // ───────────────────────── painel do professor ─────────────────────────
  // Detalhe de uma tentativa (respostas, gabarito, dissertativa) no formato das telas.
  async function loadAttemptDetail(id) {
    const det = await Api.get(`/api/tentativas/${id}`);
    const resp = (det.respostas || []).slice().sort((a, b) => a.ordem - b.ordem);
    const answers = {};
    const quiz = resp.map((r, i) => {
      if (r.alternativaEscolhida !== null && r.alternativaEscolhida !== undefined) answers[i] = r.alternativaEscolhida;
      return {
        question: r.enunciado,
        options: r.alternativas.slice().sort((a, b) => a.ordem - b.ordem).map(a => a.texto),
        correct: r.respostaCorreta
      };
    });
    const q = det.questaoDissertativa;
    return {
      quiz,
      answers,
      openAnswer: det.respostaDissertativa || "",
      openQuestion: q ? {
        title: "Estudo de Caso Prático e Síntese de Aprendizagem",
        prompt: q.enunciado,
        guidelines: q.orientacoes || ""
      } : null,
      tentativa: det.tentativa
    };
  }

  async function loadTeacher() {
    const [tents, resumo, alunos] = await Promise.all([
      Api.get("/api/tentativas"),
      Api.get("/api/professores/me/resumo"),
      Api.get("/api/professores/me/alunos")
    ]);
    const subs = tents.map(t => attemptToSubmission(t, null));
    localStorage.setItem("teacher_activity_submissions", JSON.stringify(subs));
    localStorage.setItem("teacher_summary", JSON.stringify(resumo));
    localStorage.setItem("teacher_students", JSON.stringify(alunos));
    return { subs, resumo, alunos };
  }

  // ───────────────────────── exposição global ─────────────────────────
  window.ApiError = ApiError;
  window.Api = Api;
  window.ApiSession = Session;
  window.CursaData = {
    login, register, logout, refreshUser, toSiteUser,
    loadCatalog, loadRatingSummaries, loadStudent, loadTeacher, loadAttemptDetail,
    attemptToSubmission, normTitle, fmtDate, courseById,
    isCatalogFromApi: () => catalogFromApi
  };
})();
