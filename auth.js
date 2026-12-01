// ============================================================
// auth.js - Gerenciador de Autenticação, Rotas e Sessões
// Responsável por: login, logout, cadastro, controle de rotas
// e inicialização de dados de demonstração no localStorage.
// ============================================================

// ─────────────────────────────────────────────────────────────
// Os dados (usuários, matrículas, atividades...) vêm da Cursa-API.
// Não existem mais contas/dados de demonstração gravados no navegador.
// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────
// redirectByRole(user)
// Redireciona o usuário para o painel correspondente ao seu perfil.
// ─────────────────────────────────────────────────────────────
function redirectByRole(user) {
  if (!user) return;
  if (user.role === "teacher" || user.role === "Professor") {
    window.location.href = "professor.html";
  } else if (user.role === "student" || user.role === "Aluno") {
    window.location.href = "aluno.html";
  } else {
    window.location.href = "aluno.html";
  }
}

// ─────────────────────────────────────────────────────────────
// isSessionValid(user)
// Valida se o usuário tem sessão ativa e se o token não expirou.
// ─────────────────────────────────────────────────────────────
function isSessionValid(user) {
  if (!user || !user.email) return false;
  if (!window.ApiSession || !ApiSession.token()) return false; // sem token válido = sem sessão
  if (user.tokenExpiresAt && new Date(user.tokenExpiresAt).getTime() < Date.now()) {
    ApiSession.clear();
    return false;
  }
  return true;
}

// ─────────────────────────────────────────────────────────────
// protectStudentPage()
// Protege a tela aluno.html.
// - Sem sessão válida -> redireciona para index.html
// - Professor tentando acessar -> redireciona para professor.html
// ─────────────────────────────────────────────────────────────
function protectStudentPage() {
  const user = Storage.getLoggedUser();
  if (!user || !isSessionValid(user)) {
    ApiSession.clear();
    window.location.replace("index.html?auth=required");
    return null;
  }
  if (user.role === "teacher" || user.role === "Professor") {
    window.location.replace("professor.html");
    return null;
  }
  return user;
}

// ─────────────────────────────────────────────────────────────
// protectTeacherPage()
// Protege a tela professor.html.
// - Sem sessão válida -> redireciona para index.html
// - Aluno tentando acessar -> redireciona para aluno.html
// ─────────────────────────────────────────────────────────────
function protectTeacherPage() {
  const user = Storage.getLoggedUser();
  if (!user || !isSessionValid(user)) {
    ApiSession.clear();
    window.location.replace("index.html?auth=required");
    return null;
  }
  if (user.role === "student" || user.role === "Aluno") {
    window.location.replace("aluno.html");
    return null;
  }
  return user;
}

// ─────────────────────────────────────────────────────────────
// redirectIfAlreadyAuthenticated()
// Chamado na página inicial (index.html) para encaminhar usuários já
// autenticados ao painel do seu perfil, evitando loops no logout.
// ─────────────────────────────────────────────────────────────
function redirectIfAlreadyAuthenticated() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("action") === "logout") {
    CursaData.logout();
    return;
  }
  // Usuários autenticados podem navegar livremente na página inicial (index.html)
  // sem serem forçados de volta ao dashboard.
}

// ─────────────────────────────────────────────────────────────
// Limpeza de formulário de cadastro (Criar Conta)
// Garante que todos os campos, estados internos e validações
// sejam limpos ao alternar de aba ou ao fechar o modal.
// ─────────────────────────────────────────────────────────────
function clearRegisterForm() {
  const registerForm = document.getElementById("registerForm");
  if (registerForm) {
    const inputs = registerForm.querySelectorAll("input, select, textarea");
    inputs.forEach(input => {
      if (input.type === "checkbox" || input.type === "radio") {
        input.checked = false;
      } else if (input.tagName === "SELECT") {
        input.selectedIndex = 0;
      } else {
        input.value = "";
      }
      input.classList.remove("error", "is-invalid", "invalid");
      input.style.borderColor = "";
    });

    const errorEls = registerForm.querySelectorAll(".error-message, .validation-error, .invalid-feedback, [data-error]");
    errorEls.forEach(el => {
      el.textContent = "";
      el.style.display = "none";
    });
  }

  // Limpeza explícita por ID para garantir compatibilidade com todos os layouts
  const nameEl     = document.getElementById("registerName");
  const emailEl    = document.getElementById("registerEmail");
  const passwordEl = document.getElementById("registerPassword");
  const roleEl     = document.getElementById("registerRole");

  if (nameEl) { nameEl.value = ""; nameEl.style.borderColor = ""; }
  if (emailEl) { emailEl.value = ""; emailEl.style.borderColor = ""; }
  if (passwordEl) { passwordEl.value = ""; passwordEl.style.borderColor = ""; }
  if (roleEl) { roleEl.selectedIndex = 0; }
}

// ─────────────────────────────────────────────────────────────
// openAuthModal() / closeAuthModal()
// ─────────────────────────────────────────────────────────────
function openAuthModal(){
  clearRegisterForm();
  const l = document.getElementById("loginForm");
  const r = document.getElementById("registerForm");
  if (l) l.style.display = "block";
  if (r) r.style.display = "none";

  const modal = document.getElementById("authModal");
  if (modal) modal.style.display = "flex";
}

function closeAuthModal(){
  clearRegisterForm();
  const modal = document.getElementById("authModal");
  if (modal) modal.style.display = "none";
}

// ─────────────────────────────────────────────────────────────
// showLogin() / showRegister()
// ─────────────────────────────────────────────────────────────
function showLogin(){
  clearRegisterForm();
  const l = document.getElementById("loginForm");
  const r = document.getElementById("registerForm");
  if (l) l.style.display = "block";
  if (r) r.style.display = "none";
}

function showRegister(){
  clearRegisterForm();
  const l = document.getElementById("loginForm");
  const r = document.getElementById("registerForm");
  if (l) l.style.display = "none";
  if (r) r.style.display = "block";
}

// ─────────────────────────────────────────────────────────────
// Estado de "enviando" dos botões de autenticação (evita clique duplo)
// ─────────────────────────────────────────────────────────────
function setAuthBusy(btnId, busy, idleText) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.disabled = busy;
  btn.textContent = busy ? "Aguarde…" : idleText;
}

// ─────────────────────────────────────────────────────────────
// register() - cria a conta de ALUNO na API (POST /api/auth/cadastro)
// Contas de professor são criadas pela administração, não aqui.
// ─────────────────────────────────────────────────────────────
async function register(){
  const nameEl     = document.getElementById("registerName");
  const emailEl    = document.getElementById("registerEmail");
  const passwordEl = document.getElementById("registerPassword");

  if (!nameEl || !emailEl || !passwordEl) return;

  const name     = nameEl.value.trim();
  const email    = emailEl.value.trim();
  const password = passwordEl.value;

  if (!name || !email || !password) {
    showToast("Preencha todos os campos!");
    return;
  }
  if (password.length < 6) {
    showToast("A senha deve ter pelo menos 6 caracteres.");
    return;
  }

  setAuthBusy("registerSubmit", true, "Criar Conta");
  try {
    const user = await CursaData.register({ nome: name, email, senha: password });
    showToast("Conta criada com sucesso! Bem-vindo(a), " + user.name.split(" ")[0] + "!");
    closeAuthModal();
    redirectByRole(user);
  } catch (err) {
    showToast(err.message);
  } finally {
    setAuthBusy("registerSubmit", false, "Criar Conta");
  }
}

// ─────────────────────────────────────────────────────────────
// login() - autentica na API (POST /api/auth/login)
//   - Aluno -> aluno.html
//   - Professor -> professor.html
// ─────────────────────────────────────────────────────────────
async function login(){
  const emailInput    = document.getElementById("loginEmail");
  const passwordInput = document.getElementById("loginPassword");

  if (!emailInput || !passwordInput) return;

  const email    = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    showToast("Informe e-mail e senha.");
    return;
  }

  setAuthBusy("loginSubmit", true, "Entrar");
  try {
    const user = await CursaData.login(email, password);
    showToast("Login realizado com sucesso!");
    closeAuthModal();
    passwordInput.value = "";
    redirectByRole(user);
  } catch (err) {
    showToast(err.status === 401 ? "E-mail ou senha incorretos." : err.message);
  } finally {
    setAuthBusy("loginSubmit", false, "Entrar");
  }
}

// ─────────────────────────────────────────────────────────────
// toggleUserMenu()
// ─────────────────────────────────────────────────────────────
function toggleUserMenu() {
  const menu = document.getElementById("user-menu");
  if (!menu) return;
  menu.style.display = (menu.style.display === "flex") ? "none" : "flex";
}

// ─────────────────────────────────────────────────────────────
// logout()
// Encerra a sessão e redireciona de forma limpa para index.html
// ─────────────────────────────────────────────────────────────
function logout() {
  CursaData.logout();

  if (typeof updateAuthUI === "function") {
    updateAuthUI();
  }
  
  if (typeof showToast === "function") {
    showToast("Sessão encerrada!");
  }
  
  window.location.href = "index.html?action=logout";
}

