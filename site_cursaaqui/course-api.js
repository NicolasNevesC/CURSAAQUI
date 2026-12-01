// ============================================================
// course-api.js - Sala de aula (course.html) integrada à Cursa-API
//
// Carregado DEPOIS do script inline de course.html. Redefine as funções
// que antes gravavam no localStorage para que passem a usar a API:
//   matrícula/progresso, envio da prova, parecer do professor,
//   avaliação do curso, chat e emissão de certificado.
// ============================================================

(function () {
  "use strict";

  const isStudent = () => !!(user && user.role === "student");
  const isTeacher = () => !!(user && user.role === "teacher");

  function online() {
    if (!CursaData.isCatalogFromApi()) {
      showToast("Sem conexão com o servidor. Tente novamente em instantes.");
      return false;
    }
    return true;
  }

  function freshUser() {
    user = Storage.getLoggedUser();
    return user;
  }

  // ───────────────────────── inicialização ─────────────────────────
  // Catálogo + usuário + progresso do aluno (antes de montar a tela)
  window.CursaCourse = {
    async boot() {
      await CursaData.loadCatalog();
      if (Storage.getLoggedUser() && ApiSession.token()) {
        try {
          await CursaData.refreshUser();
          if (Storage.getLoggedUser().role === "student") await CursaData.loadStudent();
        } catch (err) {
          if (!(err instanceof ApiError) || err.status !== 401) showToast(err.message);
        }
      }
      freshUser();
    },

    // Prepara o curso aberto: prova da API, última tentativa, minha avaliação
    async prepare(c) {
      if (!CursaData.isCatalogFromApi()) return;

      // Material: PDF do site ou o 1º material cadastrado na API
      try {
        if (user) {
          const materiais = await Api.get(`/api/cursos/${c.id}/materiais`);
          const pdf = materiais.find(m => m.tipo === "Pdf") || materiais[0];
          if (pdf && !c.pdf) {
            c.pdf = /^\//.test(pdf.urlConteudo) ? API_BASE_URL + pdf.urlConteudo : pdf.urlConteudo;
          }
        }
      } catch (e) { /* material é opcional */ }

      if (isStudent()) {
        await loadExam(c);
        await loadLastAttempt(c);
        try {
          c._myReview = await Api.get(`/api/cursos/${c.id}/avaliacoes/minha`);
        } catch (e) { c._myReview = null; }
      }
    }
  };

  // Prova oficial do curso (sem gabarito) -> mesmo formato que renderQuiz() já usa
  async function loadExam(c) {
    try {
      const prova = await Api.get(`/api/cursos/${c.id}/prova`);
      const objetivas = prova.questoes.filter(q => q.tipo === "Objetiva").sort((a, b) => a.ordem - b.ordem);
      c.quiz = objetivas.map(q => ({
        question: q.enunciado,
        options: q.alternativas.slice().sort((a, b) => a.ordem - b.ordem).map(a => a.texto),
        correct: undefined, // o gabarito só é revelado pela API depois do envio
        _qid: q.id
      }));
      const diss = prova.questoes.find(q => q.tipo === "Dissertativa");
      const prev = c.openQuestion || {};
      c.openQuestion = diss ? {
        title: prev.title || "Estudo de Caso Prático e Síntese de Aprendizagem",
        prompt: diss.enunciado,
        guidelines: diss.orientacoes || prev.guidelines || "Desenvolva sua resposta fundamentando termos técnicos e conceitos estudados.",
        minWords: diss.minPalavras || prev.minWords || 20,
        keywords: prev.keywords || []
      } : null;
      c._noExam = false;
      c._provaId = prova.provaId;
    } catch (err) {
      c._noExam = true;
      c.quiz = [];
      if (err.status && err.status !== 404) showToast(err.message);
    }
  }

  // Última tentativa: restaura respostas/gabarito para a tela de resultado
  async function loadLastAttempt(c) {
    const rec = (JSON.parse(localStorage.getItem(`user_courses_progress_${user.email}`)) || {})[c.id];
    if (!rec) return;
    c.matriculaId = rec.matriculaId;
    c._apiProgress = rec.progress;
    c.progress = rec.progress;
    c.certificateCode = rec.certificateCode || null;
    if (!rec.lastAttemptId) return;
    try {
      const det = await Api.get(`/api/tentativas/${rec.lastAttemptId}`);
      applyAttemptDetail(c, det);
    } catch (e) { /* mantém o resumo vindo do cache */ }
  }

  function applyAttemptDetail(c, det) {
    c.answers = {};
    (det.respostas || []).forEach(r => {
      const idx = (c.quiz || []).findIndex(q => q._qid === r.questaoId);
      if (idx >= 0) {
        if (r.alternativaEscolhida !== null && r.alternativaEscolhida !== undefined) c.answers[idx] = r.alternativaEscolhida;
        c.quiz[idx].correct = r.respostaCorreta;
      }
    });
    c.openAnswer = det.respostaDissertativa || "";
    const t = det.tentativa;
    c.quizCompleted = true;
    c.quizScore = t.acertos;
    c.quizScorePercent = Math.round(Number(t.percentualAcerto));
    c.quizPassed = !!t.aprovada;
    c.lastAttemptId = t.id;
  }

  // ───────────────────────── matrícula e progresso ─────────────────────────
  async function ensureMatricula() {
    if (course.matriculaId) return course.matriculaId;
    const m = await Api.post(`/api/cursos/${course.id}/iniciar`);
    course.matriculaId = m.id;
    course._apiProgress = m.progressoPercentual;
    return m.id;
  }

  function writeLocalRecord() {
    if (!user || !course) return;
    const key = `user_courses_progress_${user.email}`;
    const records = JSON.parse(localStorage.getItem(key)) || {};
    records[course.id] = Object.assign(records[course.id] || {}, {
      id: course.id,
      matriculaId: course.matriculaId,
      title: course.title,
      progress: course.progress || 0,
      studyCompleted: !!course.studyCompleted,
      exercisesUnlocked: !!course.exercisesUnlocked,
      materialAccessed: !!course.materialAccessed,
      quizCompleted: !!course.quizCompleted,
      quizPassed: !!course.quizPassed,
      quizScore: course.quizScore || 0,
      quizScorePercent: course.quizScorePercent || 0
    });
    localStorage.setItem(key, JSON.stringify(records));
  }

  let syncTimer = null;
  let lastSynced = null;

  async function pushProgress() {
    if (!isStudent() || !course || !CursaData.isCatalogFromApi()) return;
    const flags = {
      materialAcessado: !!course.materialAccessed,
      estudoConcluido: !!course.studyCompleted,
      exerciciosLiberados: !!course.exercisesUnlocked
    };
    const sig = JSON.stringify(flags);
    if (sig === lastSynced) return;
    if (!flags.materialAcessado && !flags.estudoConcluido && !flags.exerciciosLiberados) return;
    try {
      await ensureMatricula();
      const m = await Api.put(`/api/matriculas/${course.matriculaId}/progresso`, flags);
      lastSynced = sig;
      course._apiProgress = m.progressoPercentual;
      course.progress = m.progressoPercentual;
      writeLocalRecord();
      updateProgressUI();
    } catch (err) {
      showToast(err.message);
    }
  }

  // Substitui o salvamento em localStorage: cache local + envio à API (com debounce)
  window.saveProgressToGlobal = function () {
    if (!user || !course) return;
    writeLocalRecord();
    clearTimeout(syncTimer);
    syncTimer = setTimeout(pushProgress, 500);
  };

  // Progresso mostrado na tela: a API é a fonte; localmente só estimamos enquanto
  // o aluno ainda não enviou a prova (30% material). Refazer a prova não derruba o progresso salvo.
  window.calculateProgress = function () {
    const weightMaterial = (course.materialAccessed || course.studyCompleted) ? 30 : 0;
    if (course.quizCompleted) {
      const weightQuiz = course.quizPassed ? 70 : Math.round(((course.quizScorePercent || 0) / 100) * 35);
      course.progress = course.quizPassed ? Math.min(weightMaterial + weightQuiz, 100)
        : Math.min(weightMaterial + weightQuiz, 65);
    } else {
      course.progress = Math.max(course._apiProgress || 0, weightMaterial);
    }
    Storage.setSelectedCourse(course);
    window.saveProgressToGlobal();
    updateProgressUI();
  };

  // ───────────────────────── envio da prova ─────────────────────────
  let submitting = false;

  window.submitQuiz = async function () {
    if (!user) { showToast("Faça login para enviar a avaliação."); return; }
    if (!isStudent()) { showToast("O envio de atividades é exclusivo de alunos."); return; }
    if (course._noExam) { showToast("Este curso ainda não tem avaliação cadastrada."); return; }
    if (!online() || submitting) return;

    const totalQuestions = course.quiz ? course.quiz.length : 0;
    const totalAnswers = Object.keys(course.answers || {}).length;
    if (totalAnswers < totalQuestions) {
      showToast(`Por favor, responda todas as ${totalQuestions} questões objetivas antes de enviar!`);
      return;
    }
    const minWords = (course.openQuestion && course.openQuestion.minWords) || 5;
    if (course.openQuestion && countWords(course.openAnswer || "") < Math.min(minWords, 5)) {
      showToast("Por favor, preencha sua resposta na Questão Dissertativa antes de finalizar!");
      const txtArea = document.getElementById("openAnswerInput");
      if (txtArea) txtArea.focus();
      return;
    }

    submitting = true;
    try {
      await ensureMatricula();
      const payload = {
        respostas: course.quiz.map((q, idx) => ({ questaoId: q._qid, alternativaEscolhida: course.answers[idx] })),
        respostaDissertativa: course.openAnswer || null
      };
      const res = await Api.post(`/api/cursos/${course.id}/tentativas`, payload);

      // Resultado oficial calculado pela API
      course.quizCompleted = true;
      course.quizScore = res.acertos;
      course.quizScorePercent = Math.round(Number(res.percentualAcerto));
      course.quizPassed = !!res.aprovada;
      course.lastAttemptId = res.id;
      course._apiProgress = res.progressoPercentual;
      course.progress = res.progressoPercentual;

      // Gabarito (só liberado pela API após o envio)
      try { applyAttemptDetail(course, await Api.get(`/api/tentativas/${res.id}`)); } catch (e) { /* segue sem gabarito */ }

      // XP/nível passam a vir do banco
      const u = freshUser();
      if (u) { u.xp = res.xpTotal; u.level = res.nivel; Storage.setLoggedUser(u); user = u; }
      try { await CursaData.loadStudent(true); } catch (e) { /* cache será refeito no próximo carregamento */ }
      writeLocalRecord();

      Storage.setSelectedCourse(course);
      renderQuiz();
      renderStep3();
      updateStepperUI();
      updateProgressUI();
      jumpToStep(3);

      if (res.aprovada) {
        showToast(`🎉 Parabéns! Você atingiu ${course.quizScorePercent}% de aproveitamento e foi Aprovado!`);
      } else {
        showToast(`⚠️ Nota ${course.quizScorePercent}%. Mínimo exigido: 60%. Revise o material e refaça a prova!`);
      }
      if (res.xpGanho > 0) {
        setTimeout(() => showToast(`🎉 Você ganhou +${res.xpGanho} XP por concluir o curso!`), 900);
      }
      if (res.subiuNivel) {
        setTimeout(() => {
          showToast(`✨ SUBIU DE NÍVEL! Você agora está no Nível ${res.nivel}!`);
          if (typeof showLevelUpCelebration === "function") showLevelUpCelebration(res.nivel);
        }, 1800);
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      submitting = false;
    }
  };

  // ───────────────────────── avaliação do curso ─────────────────────────
  window.initCourseEvaluationUI = function () {
    if (!user || !course) return;
    const saved = course._myReview;
    if (saved) {
      selectEvaluationStar(saved.nota || 5);
      const commentEl = document.getElementById("courseRatingComment");
      if (commentEl && saved.comentario) commentEl.value = saved.comentario;
      const btn = document.getElementById("btnSaveCourseRating");
      if (btn) btn.textContent = "⭐ Atualizar Minha Avaliação";
      const msg = document.getElementById("evalFeedbackMsg");
      if (msg) msg.textContent = "Sua avaliação anterior está salva.";
    } else {
      selectEvaluationStar(5);
    }
  };

  window.submitCourseRating = async function () {
    if (!course || course.progress < 100 || !course.quizPassed) {
      showToast("Você precisa concluir 100% do curso antes de avaliar.");
      return;
    }
    if (!isStudent()) { showToast("Faça login como aluno para registrar sua avaliação."); return; }
    if (!online()) return;

    const ratingVal = parseInt(document.getElementById("courseRatingValue").value || "5", 10);
    const commentVal = document.getElementById("courseRatingComment").value.trim();
    if (ratingVal < 1 || ratingVal > 5) { showToast("A nota deve ser entre 1 e 5 estrelas."); return; }

    const wasUpdate = !!course._myReview;
    try {
      course._myReview = await Api.post(`/api/cursos/${course.id}/avaliacoes`,
        { nota: ratingVal, comentario: commentVal || null });
      const msg = document.getElementById("evalFeedbackMsg");
      if (msg) msg.textContent = "✅ Avaliação salva com sucesso!";
      const btn = document.getElementById("btnSaveCourseRating");
      if (btn) btn.textContent = "⭐ Atualizar Minha Avaliação";
      showToast(wasUpdate ? "Avaliação atualizada com sucesso!" : "Avaliação registrada com sucesso!");
    } catch (err) {
      showToast(err.message);
    }
  };

  // ───────────────────────── chat com o professor ─────────────────────────
  let chatStudentId = null; // professor: aluno selecionado
  let chatTimer = null;
  let chatLast = "";

  function chatQuery() {
    return isTeacher() && chatStudentId ? `?alunoId=${chatStudentId}` : "";
  }

  window.getChatStorageKey = () => "chat_course_" + (course ? course.id : "global");

  window.buildStudentSelector = async function () {
    const containerSelector = document.getElementById("teacherStudentSelectorContainer");
    const selector = document.getElementById("chatStudentSelector");
    if (!containerSelector || !selector) return;
    containerSelector.style.display = "block";
    try {
      const alunos = await Api.get(`/api/cursos/${course.id}/chat/alunos`);
      if (alunos.length === 0) {
        selector.innerHTML = '<option value="">Nenhum aluno enviou mensagens neste curso</option>';
        chatStudentId = null;
      } else {
        selector.innerHTML = alunos.map(a =>
          `<option value="${esc(a.alunoId)}">${esc(a.nome)} (${esc(a.email)})</option>`).join("");
        chatStudentId = chatStudentId || alunos[0].alunoId;
        selector.value = String(chatStudentId);
      }
    } catch (err) {
      selector.innerHTML = '<option value="">Não foi possível carregar os alunos</option>';
    }
    renderChatHistory();
  };

  window.changeActiveStudent = function (id) {
    chatStudentId = id ? parseInt(id, 10) : null;
    chatLast = "";
    renderChatHistory();
  };

  const CHAT_WELCOME = `
    <div style="background: rgba(255,255,255,0.15); padding: 10px 14px; border-radius: 12px 12px 12px 0px; align-self: flex-start; max-width: 85%; line-height: 1.4; border: 1px solid rgba(255,255,255,0.2);">
      Olá! Se tiver qualquer dúvida sobre o material ou os tópicos do curso, envie aqui!
    </div>`;

  function drawChat(msgs) {
    const container = document.getElementById("chatMessages");
    if (!container) return;
    const signature = JSON.stringify(msgs.map(m => m.id));
    if (signature === chatLast) return;
    chatLast = signature;
    container.innerHTML = CHAT_WELCOME;
    msgs.forEach(msg => {
      const isMe = user && msg.remetenteId === user.id;
      const bubble = document.createElement("div");
      const base = "padding: 10px 14px; max-width: 85%; line-height: 1.4; word-break: break-word;";
      if (msg.ehSistema) {
        bubble.style.cssText = base + "background: rgba(245,158,11,0.18); border-radius: 12px; align-self: flex-start;";
      } else if (isMe) {
        bubble.style.cssText = base + "background: #3B82F6; color: white; border-radius: 12px 12px 0px 12px; align-self: flex-end;";
      } else {
        bubble.style.cssText = base + "background: rgba(16, 185, 129, 0.2); color: inherit; border-radius: 12px 12px 12px 0px; align-self: flex-start;";
      }
      const strong = document.createElement("strong");
      const nome = msg.ehSistema ? "🤖 Notificação do Sistema"
        : (msg.remetentePerfil === "Professor" ? "👨‍🏫 Prof. " + msg.remetenteNome : msg.remetenteNome);
      strong.textContent = nome + ":";
      bubble.appendChild(strong);
      bubble.appendChild(document.createTextNode(" " + msg.texto));
      container.appendChild(bubble);
    });
    container.scrollTop = container.scrollHeight;
  }

  async function pollChat() {
    if (!user || !course || document.hidden) return;
    if (isTeacher() && !chatStudentId) return;
    try {
      drawChat(await Api.get(`/api/cursos/${course.id}/chat${chatQuery()}`));
    } catch (e) { /* silencioso: tenta de novo no próximo ciclo */ }
  }

  window.renderChatHistory = async function () {
    const container = document.getElementById("chatMessages");
    if (!container) return;
    if (!user) { container.innerHTML = CHAT_WELCOME; return; }
    if (!chatTimer) chatTimer = setInterval(pollChat, 12000);
    if (isStudent() && !course.matriculaId) { container.innerHTML = CHAT_WELCOME; return; }
    chatLast = "";
    if (isTeacher() && !chatStudentId) { container.innerHTML = CHAT_WELCOME; return; }
    await pollChat();
    if (container.innerHTML.trim() === "") container.innerHTML = CHAT_WELCOME;
  };

  window.sendMessage = async function () {
    const input = document.getElementById("chatInput");
    const text = input.value.trim();
    if (!text) return;
    if (!user) { showToast("Você precisa entrar na sua conta para usar o chat."); return; }
    if (isTeacher() && !chatStudentId) { showToast("Selecione um aluno para responder."); return; }
    if (!online()) return;
    input.disabled = true;
    try {
      if (isStudent()) await ensureMatricula();
      await Api.post(`/api/cursos/${course.id}/chat`, { texto: text, alunoId: isTeacher() ? chatStudentId : null });
      input.value = "";
      chatLast = "";
      await pollChat();
      if (isTeacher()) showToast("Resposta registrada!");
    } catch (err) {
      showToast(err.message);
    } finally {
      input.disabled = false;
      input.focus();
    }
  };
})();
