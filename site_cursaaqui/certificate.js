// ─────────────────────────────────────────────────────────────
// checkCertificateEligibility(user, courseName)
// Função pura: decide se o usuário logado pode emitir o
// certificado do curso informado. Nega por padrão: só libera
// quando existe registro de progresso DO PRÓPRIO USUÁRIO para
// o curso, com progress >= 100 e quizPassed === true.
// Retorna { ok: true, record } ou { ok: false, reason, message }.
// ─────────────────────────────────────────────────────────────
function checkCertificateEligibility(user, courseName){
  const progressKey = `user_courses_progress_${user.email}`;
  const records = JSON.parse(localStorage.getItem(progressKey)) || {};
  const rec = Object.values(records).find(r => r.title === courseName);

  if (!rec) {
    return { ok: false, reason: "not_started", message: "🔒 Você ainda não iniciou este curso." };
  }
  if (!rec.matriculaId) {
    return { ok: false, reason: "no_enrollment", message: "🔒 Matrícula não encontrada. Atualize a página e tente novamente." };
  }

  if (rec.progress < 100) {
    return { ok: false, reason: "incomplete", message: `🔒 Conclua 100% do curso para liberar o certificado (atual: ${rec.progress}%).` };
  }

  if (rec.quizPassed !== true) {
    const nota = rec.quizScorePercent !== undefined ? rec.quizScorePercent : 0;
    return { ok: false, reason: "quiz_failed", message: `🔒 Certificado bloqueado: aproveitamento de ${nota}%. A nota mínima exigida é 60%.` };
  }

  return { ok: true, record: rec };
}

// Emite (ou recupera) o certificado na API: POST /api/matriculas/{id}/certificado.
// A API só emite com curso concluído (100% + aprovado), então a regra vale no servidor também.
async function generateCertificate(courseName){
  const user = Storage.getLoggedUser();
  if(!user){
    showToast("Faça login primeiro.");
    return;
  }

  const eligibility = checkCertificateEligibility(user, courseName);
  if (!eligibility.ok) {
    showToast(eligibility.message);
    return;
  }

  let cert;
  try {
    cert = await Api.post(`/api/matriculas/${eligibility.record.matriculaId}/certificado`);
  } catch (err) {
    showToast(err.message);
    return;
  }

  const modal = document.getElementById("certificateModal");
  if (modal) modal.style.display="flex";

  const userEl = document.getElementById("certUser");
  if (userEl) userEl.innerText = cert.alunoNome || user.name;

  const courseEl = document.getElementById("certCourse");
  if (courseEl) courseEl.innerText = cert.cursoTitulo || courseName;

  const dateEl = document.getElementById("certDate");
  if (dateEl) dateEl.innerText = new Date(cert.dataEmissao).toLocaleDateString("pt-BR");

  const hoursEl = document.getElementById("certHours");
  if (hoursEl) hoursEl.innerText = `Carga Horária Oficial: ${cert.cargaHoraria}h`;

  // Código de validação (verificável em GET /api/certificados/{codigo})
  let codeEl = document.getElementById("certCode");
  if (!codeEl && dateEl && dateEl.parentElement) {
    codeEl = document.createElement("div");
    codeEl.id = "certCode";
    codeEl.style.cssText = "font-size:0.72rem;color:#64748B;margin-top:6px;word-break:break-all;";
    dateEl.parentElement.appendChild(codeEl);
  }
  if (codeEl) codeEl.innerText = "Código de validação: " + cert.codigoValidacao;
}

function closeCertificate(){
  const modal = document.getElementById("certificateModal");
  if (modal) modal.style.display = "none";
}

function printCertificate() {
  document.body.classList.add("printing-cert");
  window.print();
}

window.addEventListener("afterprint", () => {
  document.body.classList.remove("printing-cert");
});