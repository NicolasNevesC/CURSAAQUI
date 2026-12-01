// ============================================================
// aluno-api.js - Painel do aluno (aluno.html) integrado à Cursa-API
//
// Carregado DEPOIS do script inline de aluno.html. Troca o que antes
// vivia no localStorage (XP local, treino com gabarito no navegador,
// medalhas calculadas no cliente, troca de "persona") pelos dados do banco.
// ============================================================

(function () {
  "use strict";

  let dashboard = null; // GET /api/alunos/me/dashboard

  async function loadDashboardData() {
    try {
      dashboard = await Api.get("/api/alunos/me/dashboard");
    } catch (err) {
      dashboard = null;
      if (err.status !== 401) showToast(err.message);
    }
  }

  // Inicialização: catálogo, usuário, progresso e painel vindos da API
  window.bootStudentPage = async function () {
    try {
      await CursaData.loadCatalog();
      await CursaData.refreshUser();
      await CursaData.loadStudent();
    } catch (err) {
      if (err.status !== 401) showToast(err.message);
    }
    await loadDashboardData();
  };

  // ───────────── XP / nível exibidos nos cabeçalhos ─────────────
  function paintXp() {
    const user = getLoggedUser();
    if (!user) return;
    const level = user.level || 1;
    const xp = user.xp || 0;
    const needed = level * 1000;
    const pct = Math.min(100, Math.round((xp / needed) * 100));
    const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    set("sbUserLvl", `Nível ${level} • ${xp} XP`);
    set("heroLevelBadge", `⭐ Nível ${level} • ${level === 1 ? "Básico" : (level === 2 ? "Intermediário" : "Avançado")}`);
    set("heroXpBadge", `⚡ ${xp} / ${needed} XP (${pct}%)`);
    set("statTotalXp", `${xp} XP`);
    const fill = document.getElementById("sbXpFill");
    if (fill) fill.style.width = pct + "%";
  }

  // XP agora é concedido (e validado) pela API
  window.addStudentXp = function () { /* mantido por compatibilidade: o XP vem da API */ };

  // ───────────── Treino rápido (GET /api/treino, POST /api/treino/responder) ─────────────
  window.setupQuizPool = async function () {
    const box = document.getElementById("quickTrainingBox");
    quizQuestionsPool = [];
    currentQuizQuestionIndex = 0;
    quizSessionScore = quizSessionScore || 0;
    if (box) box.innerHTML = `<p style="color: var(--muted);">Carregando questões…</p>`;
    try {
      const list = await Api.get("/api/treino?qtd=10");
      quizQuestionsPool = list.map(q => ({
        questaoId: q.questaoId,
        courseTitle: (CursaData.courseById(q.cursoId) || {}).title || "Treino Rápido",
        question: q.enunciado,
        options: q.alternativas.slice().sort((a, b) => a.ordem - b.ordem).map(a => a.texto),
        correct: undefined
      }));
    } catch (err) {
      if (box) box.innerHTML = `<p style="color: var(--muted);">Não foi possível carregar o treino agora. ${esc(err.message)}</p>`;
      return;
    }
    loadQuizQuestion(0);
  };

  window.handleQuizAnswer = async function (qIdx, selectedOptIdx) {
    const q = quizQuestionsPool[qIdx % quizQuestionsPool.length];
    const list = document.getElementById("quizOptionsList");
    if (!list || !q) return;
    const optElements = list.querySelectorAll(".quiz-opt");
    optElements.forEach(el => el.onclick = null); // um clique por questão
    try {
      const res = await Api.post("/api/treino/responder",
        { questaoId: q.questaoId, alternativaEscolhida: selectedOptIdx });
      if (res.correta) {
        optElements[selectedOptIdx].classList.add("correct");
        quizSessionScore++;
        showToast(`🎉 Resposta Correta! +${res.xpGanho} XP conquistados!`);
      } else {
        optElements[selectedOptIdx].classList.add("wrong");
        if (optElements[res.respostaCorreta]) optElements[res.respostaCorreta].classList.add("correct");
        showToast("❌ Resposta incorreta! Veja o gabarito destacado em verde.");
      }
      const user = getLoggedUser();
      if (user) { user.xp = res.xpTotal; user.level = res.nivel; saveLoggedUser(user); }
      if (res.subiuNivel) showToast(`🌟 LEVEL UP! Você subiu para o Nível ${res.nivel}! Novos cursos foram destrancados!`);
      paintXp();
      await loadDashboardData();
      renderBadges();
      const tracker = document.getElementById("quizScoreTracker");
      if (tracker) tracker.innerHTML = `Acertos nesta sessão: <strong>${quizSessionScore}</strong>`;
    } catch (err) {
      showToast(err.message);
      loadQuizQuestion(qIdx); // permite tentar de novo
    }
  };

  window.loadNextQuizQuestion = async function () {
    if (currentQuizQuestionIndex + 1 >= quizQuestionsPool.length) {
      await window.setupQuizPool(); // busca um novo lote de questões
      return;
    }
    currentQuizQuestionIndex++;
    loadQuizQuestion(currentQuizQuestionIndex);
  };

  // ───────────── Medalhas (conquistas calculadas pela API) ─────────────
  window.renderBadges = function () {
    const container = document.getElementById("badgesContainer");
    if (!container) return;
    const list = (dashboard && dashboard.conquistas) || [];
    let unlocked = 0;
    container.innerHTML = list.map(b => {
      if (b.desbloqueada) unlocked++;
      return `
        <div class="badge-card ${b.desbloqueada ? "unlocked" : "locked"}">
          <div class="badge-icon">${esc(b.icone)}</div>
          <div class="badge-title">${esc(b.titulo)}</div>
          <div class="badge-desc">${esc(b.descricao)}</div>
          <span style="font-size: 0.68rem; font-weight: 700; margin-top: 10px; color: ${b.desbloqueada ? "#10B981" : "var(--muted)"};">
            ${b.desbloqueada ? "✅ Desbloqueada" : "🔒 Bloqueada"}
          </span>
        </div>`;
    }).join("");
    const counter = document.getElementById("unlockedBadgesCount");
    if (counter) counter.textContent = `${unlocked} / ${list.length} desbloqueadas`;
  };

  // ───────────── Certificado (POST /api/matriculas/{id}/certificado) ─────────────
  window.openCertModal = async function (courseTitle) {
    const user = getLoggedUser();
    if (!user) return;
    const rec = Object.values(getStudentProgressRecords()).find(r => r.title === courseTitle);
    if (!rec || rec.progress < 100 || rec.quizPassed === false) {
      const nota = rec && rec.quizScorePercent !== undefined ? rec.quizScorePercent : 0;
      showToast(`🔒 Certificado bloqueado: aproveitamento de ${nota}%. Nota mínima necessária: 60%.`);
      return;
    }
    let cert;
    try {
      cert = await Api.post(`/api/matriculas/${rec.matriculaId}/certificado`);
    } catch (err) {
      showToast(err.message);
      return;
    }
    document.getElementById("certModalStudentName").textContent = cert.alunoNome || user.name;
    document.getElementById("certModalCourseName").textContent = cert.cursoTitulo || courseTitle;
    document.getElementById("certModalDate").textContent = new Date(cert.dataEmissao).toLocaleDateString("pt-BR");
    const hoursEl = document.getElementById("certModalHours");
    if (hoursEl) hoursEl.textContent = `Carga Horária Oficial: ${cert.cargaHoraria}h`;
    let codeEl = document.getElementById("certModalCode");
    if (!codeEl) {
      codeEl = document.createElement("div");
      codeEl.id = "certModalCode";
      codeEl.style.cssText = "font-size:0.72rem;color:#64748B;margin-top:8px;word-break:break-all;text-align:center;";
      const dateEl = document.getElementById("certModalDate");
      (dateEl.parentElement || document.getElementById("certModal")).appendChild(codeEl);
    }
    codeEl.textContent = "Código de validação: " + cert.codigoValidacao;
    document.getElementById("certModal").classList.add("open");
  };

  // ───────────── Navegação ─────────────
  window.watchCourse = function (title) {
    const c = (window.courses || []).find(x => x.title === title);
    window.location.href = c ? `course.html?id=${encodeURIComponent(c.id)}`
      : `course.html?name=${encodeURIComponent(title)}`;
  };

  // Alternar "persona" era um recurso de demonstração (trocava de aluno sem senha): removido.
  window.openPersonaSwitcher = function () { window.location.href = "cursos.html"; };
  window.closePersonaSwitcher = function () {};

  window.doLogout = function () { logout(); };
})();
