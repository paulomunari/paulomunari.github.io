/* Página "Relatar problema": lê os parâmetros, monta a mensagem e abre o e-mail ou o GitHub.
   Nada é enviado pelo site, e o texto digitado não é guardado nem vai para o Analytics.
   Por isso os botões não são links: o Analytics registra o endereço dos links externos clicados.
   Os textos de cada idioma ficam em window.TXT, no HTML da página. */
(function () {
"use strict";
var EMAIL = "contato@paulomunari.com.br";
var PROJETOS = {
  "gerador-orcamento": { nome: "Gerador de Orçamento", repo: "gerador-orcamento" },
  "bateu-fome": { nome: "Bateu Fome", repo: "bateu-fome" },
  "routedoc": { nome: "RouteDoc", repo: "routedoc" },
  "munitools": { nome: "MuniTools", repo: "MuniTools" },
  "planta-baixa": { nome: "Arqo", repo: "planta-baixa" },
  "vila-nova": { nome: "Vila Nova", repo: "vila-nova" },
  "site": { nome: "Site", repo: "paulomunari.github.io" }
};
// O Windows não abre mailto com mais de uns 2.000 caracteres. No GitHub, o limite é maior,
// mas o endereço cresce quando a pessoa ainda precisa entrar na conta.
var MAX_EMAIL = 1900, MAX_GITHUB = 4500;

/* ---------- parâmetros: lista fixa, o resto é ignorado ---------- */
var q = new URLSearchParams(location.search), pagina = document.documentElement.lang.slice(0, 2);
var projeto = q.get("projeto") || "", versao = q.get("versao") || "", lang = q.get("lang");
if (!Object.prototype.hasOwnProperty.call(PROJETOS, projeto)) projeto = "";
if (!projeto || !/^[0-9A-Za-z.-]{1,20}$/.test(versao)) versao = "";

function endereco(lg) {
  var p = [];
  if (projeto) p.push("projeto=" + projeto);
  if (versao) p.push("versao=" + versao);
  return "/relatar/" + (lg === "pt" ? "" : lg + "/") + (p.length ? "?" + p.join("&") : "");
}
// O endereço de destino sai sem "lang", então não há como entrar em laço.
if (/^(pt|en|es)$/.test(lang || "") && lang !== pagina) { location.replace(endereco(lang)); return; }

/* ---------- aparelho ---------- */
function navegador() {
  var u = navigator.userAgent, m, i, n = "", so;
  var L = [["Edge", /Edg(?:A|iOS)?\/(\d+)/], ["Opera", /OPR\/(\d+)/], ["Samsung Internet", /SamsungBrowser\/(\d+)/],
    ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/], ["Chrome", /(?:Chrome|CriOS)\/(\d+)/], ["Safari", /Version\/(\d+).*Safari/]];
  for (i = 0; i < L.length && !n; i++) if ((m = u.match(L[i][1]))) n = L[i][0] + " " + m[1];
  so = /Android/.test(u) ? "Android" : /iPhone|iPad|iPod/.test(u) ? "iOS" : /Windows/.test(u) ? "Windows" : /Mac OS X/.test(u) ? "macOS" : /CrOS/.test(u) ? "ChromeOS" : /Linux/.test(u) ? "Linux" : "";
  return n ? n + (so ? ", " + so : "") : u.slice(0, 200);
}
function tela() { return screen.width + " x " + screen.height + " (" + TXT.janela + " " + innerWidth + " x " + innerHeight + ")"; }

document.addEventListener("DOMContentLoaded", function () {
  var $ = function (id) { return document.getElementById(id); };
  var sel = $("projeto"), oque = $("oque"), como = $("como"), dados = $("dados"), aviso = $("aviso"), planoB = $("planob"), copia = $("copia");

  if (projeto) sel.value = projeto;
  [].forEach.call(document.querySelectorAll(".lg a"), function (a) { a.href = endereco(a.hreflang.slice(0, 2)); });

  // A versão recebida é do projeto que abriu a página: se a pessoa trocar o projeto, ela não vale mais.
  function versaoAtual() { return sel.value === projeto ? versao : ""; }
  function nome() { return sel.value === "site" ? TXT.site : PROJETOS[sel.value].nome; }
  // Caractere partido ao meio faz o encodeURIComponent dar erro.
  function letras(s) { return Array.from(s.replace(/\r\n?/g, "\n").trim()).map(function (c) { return /^[\uD800-\uDFFF]$/.test(c) ? "\uFFFD" : c; }); }

  function assunto() {
    var v = dados.checked && versaoAtual();
    return "[" + nome() + (v ? " " + v : "") + "] " + TXT.assunto;
  }
  // max: quantos caracteres do texto digitado entram (sem ele, entra tudo)
  function mensagem(max) {
    var a = letras(oque.value), b = letras(como.value), l = [], v = versaoAtual();
    function parte(t, n) { return t.length <= n ? t.join("") : t.slice(0, n).join("") + "\n" + TXT.cortado; }
    if (max === undefined) max = Infinity;
    l.push(TXT.mProjeto + ": " + nome(), "", TXT.mOque + ":", parte(a, max));
    if (b.length) l.push("", TXT.mComo + ":", parte(b, Math.max(0, max - a.length)));
    if (dados.checked) {
      l.push("");
      if (v) l.push(TXT.mVersao + ": " + v);
      l.push(TXT.mNavegador + ": " + navegador(), TXT.mTela + ": " + tela());
    }
    return l.join("\n");
  }
  function urlEmail(corpo) { return "mailto:" + EMAIL + "?subject=" + encodeURIComponent(assunto()) + "&body=" + encodeURIComponent(corpo.replace(/\n/g, "\r\n")); }
  function urlGithub(corpo) { return "https://github.com/paulomunari/" + PROJETOS[sel.value].repo + "/issues/new?title=" + encodeURIComponent(assunto()) + "&body=" + encodeURIComponent(corpo); }
  // maior trecho que cabe no endereço
  function caber(url, limite) {
    var u = url(mensagem()), min = 0, max, meio;
    if (u.length <= limite) return { url: u, cortou: false };
    max = letras(oque.value).length + letras(como.value).length;
    while (min < max) {
      meio = Math.ceil((min + max) / 2);
      if (url(mensagem(meio)).length <= limite) min = meio; else max = meio - 1;
    }
    return { url: url(mensagem(min)), cortou: true };
  }

  function dizer(t) { aviso.textContent = t; }
  function limpar() { dizer(""); planoB.hidden = true; copia.value = ""; }
  function erro(campo, id, t) {
    $(id).textContent = t;
    if (t) campo.setAttribute("aria-invalid", "true"); else campo.removeAttribute("aria-invalid");
  }
  function valido() {
    var semProjeto = !sel.value, semTexto = !oque.value.trim();
    erro(sel, "eprojeto", semProjeto ? TXT.eProjeto : "");
    erro(oque, "eoque", semTexto ? TXT.eOque : "");
    limpar();
    if (semProjeto) sel.focus(); else if (semTexto) oque.focus();
    return !semProjeto && !semTexto;
  }
  function atualizar() {
    var v = versaoAtual(), e, g;
    $("vai").textContent = dados.checked ? TXT.vai + " " + (v ? TXT.mVersao.toLowerCase() + " " + v + "; " : "") + navegador() + "; " + TXT.mTela.toLowerCase() + " " + tela() + "." : TXT.naoVai;
    if (!sel.value) { $("longo").textContent = ""; return; }
    e = urlEmail(mensagem()).length > MAX_EMAIL; g = urlGithub(mensagem()).length > MAX_GITHUB;
    $("longo").textContent = g ? TXT.longoAmbos : e ? TXT.longoEmail : "";
  }

  $("bemail").onclick = function () {
    if (!valido()) return;
    var r = caber(urlEmail, MAX_EMAIL);
    dizer(r.cortou ? TXT.cortouEmail : TXT.abriuEmail);
    window.open(r.url, "_self");
  };
  $("bgithub").onclick = function () {
    if (!valido()) return;
    var r = caber(urlGithub, MAX_GITHUB);
    dizer(r.cortou ? TXT.cortouGithub : TXT.abriuGithub);
    window.open(r.url, "_blank", "noopener");
  };
  $("bcopiar").onclick = function () {
    if (!valido()) return;
    var t = assunto() + "\n\n" + mensagem();
    function manual() {
      planoB.hidden = false; copia.value = t; copia.focus(); copia.select();
      var foi = false;
      try { foi = document.execCommand("copy"); } catch (e) {}
      if (foi) { limpar(); $("bcopiar").focus(); dizer(TXT.copiou); } else dizer(TXT.naoCopiou);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { dizer(TXT.copiou); }, manual);
    else manual();
  };

  $("form").onsubmit = function (e) { e.preventDefault(); };
  $("form").addEventListener("input", function (e) {
    if (e.target === copia) return;
    if (sel.value) erro(sel, "eprojeto", "");
    if (oque.value.trim()) erro(oque, "eoque", "");
    limpar(); atualizar();
  });
  addEventListener("resize", atualizar);
  atualizar();
});
})();
