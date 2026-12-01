// ============================================================
// professor-api.js - Painel do professor (professor.html) integrado à Cursa-API
//
// Carregado DEPOIS do script inline de professor.html. As atividades,
// o detalhe das respostas, o parecer e a lista de alunos vêm do banco:
//   GET /api/tentativas · GET /api/tentativas/{id} · PUT /api/tentativas/{id}/correcao
//   GET /api/professores/me/resumo · GET /api/professores/me/alunos
// ============================================================

(function () {
  "use strict";

  function renderAll() {
    renderOverview();
    const corr = document.getElementById("correcoes");
    if (corr && corr.classList.contains("active")) renderCorr();
    const alunos = document.getElementById("alunos");
    if (alunos && alunos.classList.contains("active")) renderAlunos();
  }

  window.bootTeacherPage = async function () {
    if (!ApiSession.token()) return;
    try {
      await CursaData.loadCatalog();
      await CursaData.refreshUser();
      await CursaData.loadTeacher();
    } catch (err) {
      if (err.status !== 401) showToast(err.message);
    }
    initPersona();
    renderAll();
  };

  // Abre a correção já com as respostas e o gabarito vindos da API
  const originalOpenModal = window.openModal;
  window.openModal = async function (id) {
    const subs = getSubs();
    const sub = subs.find(s => s.id === id);
    if (!sub) return;
    try {
      Object.assign(sub, await CursaData.loadAttemptDetail(id));
      saveSubs(subs);
    } catch (err) {
      showToast(err.message);
      return;
    }
    originalOpenModal(id);
  };

  // Salva o parecer no banco (PUT /api/tentativas/{id}/correcao)
  window.saveCorr = async function () {
    if (!curSubId) return;
    const fb = document.getElementById("mFb").value.trim() || "Atividade avaliada pelo professor.";
    const btn = document.querySelector("#corrModal .btn-primary[onclick*='saveCorr']");
    if (btn) btn.disabled = true;
    try {
      await Api.put(`/api/tentativas/${curSubId}/correcao`, { feedback: fb });
      await CursaData.loadTeacher();
      showToast("✅ Correção e parecer salvos com sucesso!");
      closeModal();
      renderAll();
    } catch (err) {
      showToast(err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  // "Alunos": quem está matriculado nos cursos do professor (mesmo sem atividade enviada)
  window.renderAlunos = function () {
    const g = document.getElementById("alunosGrid");
    if (!g) return;
    const list = JSON.parse(localStorage.getItem("teacher_students") || "[]");
    if (list.length === 0) {
      g.innerHTML = '<div class="empty"><span>👨‍🎓</span><p>Nenhum aluno matriculado nos seus cursos ainda.</p></div>';
      return;
    }
    const cols = ["#3B82F6", "#8B5CF6", "#10B981", "#F59E0B", "#EF4444", "#06B6D4"];
    g.innerHTML = list.map((st, i) => {
      const c = cols[i % cols.length];
      const ini = String(st.nome || "?").split(" ").map(n => n[0]).join("").substring(0, 2).toUpperCase();
      return '<div class="aluno-card"><div class="aluno-hdr"><div class="aluno-av" style="background:linear-gradient(135deg,' + c + ',' + c + '99);">' + esc(ini) +
        '</div><div class="aluno-info"><strong>' + esc(st.nome) + '</strong><small>' + esc(st.email) +
        '</small></div></div><div class="aluno-stats-row"><div class="a-stat"><strong>' + esc(st.atividades) +
        '</strong><small>Atividades</small></div><div class="a-stat"><strong>' + esc(st.corrigidas) +
        '</strong><small>Corrigidas</small></div><div class="a-stat"><strong>' + esc(Math.round(Number(st.aproveitamento))) +
        '%</strong><small>Aproveit.</small></div></div></div>';
    }).join("");
  };

  window.doLogout = function () { logout(); };
})();
