// Gera /en/index.html e /es/index.html a partir do index.html em português.
// Uso: node scripts/idiomas.js  (rodar de novo sempre que o index.html mudar)
const fs = require("fs");
const path = require("path");

const raiz = path.join(__dirname, "..");
const fonte = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
const SITE = "https://paulomunari.com.br/";

// dicionário TX do próprio index.html
const ini = fonte.indexOf("var TX = {");
const fim = fonte.indexOf("\n}};", ini);
if (ini < 0 || fim < 0) throw new Error("Não achei o dicionário TX no index.html");
const TX = new Function(fonte.slice(ini, fim + 4) + " return TX;")();

function falha(msg) { console.error("ERRO: " + msg); process.exit(1); }
function troca(s, de, para) {
  const n = s.split(de).length - 1;
  if (n !== 1) falha(`esperava 1 ocorrência de ${JSON.stringify(de.slice(0, 80))}, achei ${n}`);
  return s.replace(de, () => para);
}
const escAttr = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// conteúdo de um elemento, contando aninhamento da mesma tag
function fimDoElemento(s, depoisDaAbertura, tag) {
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi");
  re.lastIndex = depoisDaAbertura;
  let nivel = 1, m;
  while ((m = re.exec(s))) {
    nivel += m[1] ? -1 : 1;
    if (nivel === 0) return m.index;
  }
  falha("elemento sem fechamento: " + tag);
}

function gerar(lg) {
  const T = TX[lg];
  const L = (k) => (T[k] !== undefined ? T[k] : TX.pt[k]);
  const url = SITE + lg + "/";
  let s = fonte;

  // textos com data-i18n
  const re = /<([a-z0-9]+)\b[^>]*\bdata-i18n="([^"]+)"[^>]*>/gi;
  let saida = "", pos = 0, m;
  while ((m = re.exec(s))) {
    const k = m[2];
    if (T[k] === undefined) falha(`sem tradução em ${lg}: ${k}`);
    const ab = m.index + m[0].length;
    const fe = fimDoElemento(s, ab, m[1]);
    saida += s.slice(pos, ab) + L(k);
    pos = fe; re.lastIndex = fe;
  }
  s = saida + s.slice(pos);

  // atributos com data-i18n-a="attr:chave;attr:chave"
  s = s.replace(/<[a-z0-9]+\b[^>]*\bdata-i18n-a="([^"]+)"[^>]*>/gi, (tag, pares) => {
    pares.split(";").forEach((par) => {
      const [a, k] = par.split(":");
      if (T[k] === undefined) falha(`sem tradução em ${lg}: ${k}`);
      const v = escAttr(L(k));
      const r = new RegExp(`\\s${a}="[^"]*"`);
      tag = r.test(tag) ? tag.replace(r, () => ` ${a}="${v}"`) : tag.replace(/>$/, ` ${a}="${v}">`);
    });
    return tag;
  });

  // cabeçalho
  const titulo = L("title"), curto = L("titleCurto"), desc = escAttr(L("desc"));
  const loc = { pt: "pt_BR", en: "en_US", es: "es_ES" };
  s = troca(s, '<html lang="pt-BR">', `<html lang="${lg}">`);
  s = s.replace(/<title>[^<]*<\/title>/, `<title>${titulo}</title>`);
  s = s.replace(/(<meta name="description" content=")[^"]*/, `$1${desc}`);
  s = troca(s, `<link rel="canonical" href="${SITE}" id="can">`, `<link rel="canonical" href="${url}" id="can">`);
  s = troca(s, `<meta property="og:url" content="${SITE}">`, `<meta property="og:url" content="${url}">`);
  s = s.replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*/g, `$1${escAttr(curto)}`);
  s = s.replace(/(<meta (?:property="og:description"|name="twitter:description") content=")[^"]*/g, `$1${desc}`);
  s = troca(s, '<meta property="og:locale" content="pt_BR">\n<meta property="og:locale:alternate" content="en_US">\n<meta property="og:locale:alternate" content="es_ES">',
    `<meta property="og:locale" content="${loc[lg]}">\n` +
    Object.keys(loc).filter((x) => x !== lg).map((x) => `<meta property="og:locale:alternate" content="${loc[x]}">`).join("\n"));

  // idioma fixo da página
  s = troca(s, '<script>var LG="pt";(function(){var q=(location.search.match(/[?&]lang=(en|es)/)||[])[1];if(q)location.replace("/"+q+"/"+location.hash)})();</script>',
    `<script>var LG="${lg}";try{localStorage.setItem("lingua","${lg}")}catch(e){}</script>`);

  s = s.replace("<!DOCTYPE html>", `<!DOCTYPE html>\n<!-- Gerado por scripts/idiomas.js a partir do index.html. Não edite à mão. -->`);
  const dest = path.join(raiz, lg, "index.html");
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, s);
  console.log("ok " + lg + "/index.html");
}

["en", "es"].forEach(gerar);
