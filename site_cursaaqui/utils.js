// ============================================================
// utils.js - Funções utilitárias de segurança (escape/validação)
//
// Usadas em todos os pontos onde dados vindos do localStorage,
// da URL ou de input do usuário são inseridos no DOM via
// innerHTML/template strings, para evitar XSS armazenado.
// ============================================================

// Endereço da Cursa-API. Rodando o site localmente usa a API local;
// publicado (GitHub Pages) usa a API hospedada no Azure App Service.
// Para testar o site local contra outra API (ex.: a do Azure), rode no console do navegador:
//   localStorage.setItem("cursaaqui_api_base", "https://...azurewebsites.net")
// (a API só aceita requisições vindas das origens liberadas em CORS).
const API_BASE_URL = (function () {
  let custom = null;
  try { custom = localStorage.getItem("cursaaqui_api_base"); } catch (e) { /* sem storage */ }
  if (custom && /^https?:\/\//i.test(custom)) return custom.replace(/\/+$/, "");
  return ["localhost", "127.0.0.1", ""].includes(window.location.hostname)
    ? "http://localhost:5035"
    : "https://cursaaqui-api-guile-gzbyahekb0a3hacg.canadacentral-01.azurewebsites.net";
})();

// Escapa caracteres especiais de HTML. Converte o valor para
// string (null/undefined viram "") antes de escapar.
function esc(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Valida URLs usadas em href/src dinâmicos. Aceita apenas URLs
// relativas ou com protocolo http/https; qualquer outra coisa
// (javascript:, data:, vbscript:, etc.) retorna "#".
function safeUrl(value) {
  const str = value === null || value === undefined ? "" : String(value).trim();
  if (!str) return "#";

  // URLs relativas (não começam com um esquema tipo "algo:")
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(str)) {
    return str;
  }

  if (/^https?:/i.test(str)) {
    return str;
  }

  return "#";
}

window.esc = esc;
window.safeUrl = safeUrl;


// Imagem de reserva: se a foto de um curso não carregar (sem internet, link quebrado),
// mostra um fundo em degradê em vez do texto "alt" desformatado por cima do card.
(function () {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="340" viewBox="0 0 600 340">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1E3A8A"/>' +
    '<stop offset="1" stop-color="#6D28D9"/></linearGradient></defs>' +
    '<rect width="600" height="340" fill="url(#g)"/>' +
    '<text x="300" y="205" font-size="96" text-anchor="middle">🎓</text></svg>';
  const FALLBACK = "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  document.addEventListener("error", function (e) {
    const t = e.target;
    if (t && t.tagName === "IMG" && !t.dataset.fallback) {
      t.dataset.fallback = "1";
      t.src = FALLBACK;
    }
  }, true);
})();
