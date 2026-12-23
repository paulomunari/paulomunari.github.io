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

  // página de relatar problema no mesmo idioma
  s = troca(s, 'href="/relatar/"', `href="/relatar/${lg}/"`);

  // idioma fixo da página
  s = troca(s, '<script>var LG="pt";(function(){var q=(location.search.match(/[?&]lang=(en|es)/)||[])[1];if(q)location.replace("/"+q+"/"+location.hash)})();</script>',
    `<script>var LG="${lg}";try{localStorage.setItem("lingua","${lg}")}catch(e){}</script>`);

  // noscript e JSON-LD: pares "texto pt" → tradução; falha se algum não for achado
  s = trocarBloco(s, '<script type="application/ld+json">', "</script>", PARES_JSON[lg], lg);
  s = trocarBloco(s, "<noscript><ul>", "</ul></noscript>", PARES_NOSCRIPT[lg], lg);
  const ld = s.slice(s.indexOf('<script type="application/ld+json">') + 35, s.indexOf("</script>", s.indexOf("application/ld+json")));
  try { JSON.parse(ld); } catch (e) { falha(`JSON-LD inválido em ${lg}: ${e.message}`); }

  s = s.replace("<!DOCTYPE html>", `<!DOCTYPE html>\n<!-- Gerado por scripts/idiomas.js a partir do index.html. Não edite à mão. -->`);
  const dest = path.join(raiz, lg, "index.html");
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, s);
  console.log("ok " + lg + "/index.html");
}

function trocarBloco(s, abre, fecha, pares, lg) {
  const i = s.indexOf(abre), f = s.indexOf(fecha, i);
  if (i < 0 || f < 0) falha("bloco não encontrado: " + abre);
  let b = s.slice(i, f);
  for (const [de, para] of pares) {
    if (!b.includes(de)) falha(`texto não encontrado (${lg}): ${de}`);
    b = b.split(de).join(para);
  }
  return s.slice(0, i) + b + s.slice(f);
}

// Pares comuns aos dois idiomas, montados com uma tabela por idioma
function paresJson(t, lg) {
  return [
    ['"inLanguage":["pt-BR","en","es"],"publisher"', `"inLanguage":"${lg}","publisher"`],
    ["Site de Paulo Munari, desenvolvedor .NET sênior: integrações, APIs, aplicativos e ferramentas gratuitas.", t.site],
    ['"jobTitle":"Desenvolvedor .NET sênior"', `"jobTitle":"${t.cargo}"`],
    ["Desenvolve integrações entre sistemas, APIs REST e aplicativos em C#, .NET e React.", t.pessoa],
    ['"Integração de sistemas","Modernização de sistemas legados"', t.saber],
    ['"name":"Projetos"', `"name":"${t.projetos}"`],
    ["Ferramenta gratuita que lê o código da sua API (C#/ASP.NET Core ou Swagger) e explica cada rota: fluxo até o banco, tabelas, problemas com correção, mapa, testes e comparação de versões.", t.routedoc],
    ['"url":"https://paulomunari.com.br/projetos/routedoc/","sameAs":"https://paulomunari.com.br/routedoc/"', `"url":"https://paulomunari.com.br/projetos/routedoc/${lg}/","sameAs":"https://paulomunari.com.br/routedoc/${lg}/"`],
    ["Gerador de orçamento gratuito no navegador: orçamentos profissionais em PDF com logo, itens, desconto e QR Code Pix.", t.gerador],
    ['"url":"https://paulomunari.com.br/projetos/gerador-orcamento/"', `"url":"https://paulomunari.com.br/projetos/gerador-orcamento/${lg}/"`],
    ["Cuide do seu PC num só lugar: temperaturas, limpeza, espaço em disco, segurança, atualizações e otimização do Windows.", t.munitools],
    ['"url":"https://paulomunari.com.br/projetos/munitools/","sameAs":"https://paulomunari.com.br/MuniTools/"', `"url":"https://paulomunari.com.br/projetos/munitools/${lg}/","sameAs":"https://paulomunari.com.br/MuniTools/${lg}/"`],
    ["Jogo de construção de cidade isométrico que roda no navegador, no PC e no celular.", t.vila],
    ['"url":"https://paulomunari.com.br/projetos/vila-nova/"', `"url":"https://paulomunari.com.br/projetos/vila-nova/${lg}/"`],
    ['"genre":"Construção de cidades"', `"genre":"${t.genero}"`],
    ['"gamePlatform":["Navegador","PC","Celular"]', t.plataformas],
    ["Desenhe a planta baixa da sua casa, veja em 3D, ande pelos cômodos e calcule materiais e custo da obra: piso, tinta, blocos, fundação, elétrica e hidráulica. Grátis, sem cadastro, no computador ou no celular.", t.arqo],
    ['"url":"https://paulomunari.com.br/projetos/planta-baixa/","sameAs":"https://paulomunari.com.br/planta-baixa/"', `"url":"https://paulomunari.com.br/projetos/planta-baixa/${lg}/","sameAs":"https://paulomunari.com.br/planta-baixa/${lg}/"`],
    ["Cardápio digital grátis com pedido pelo WhatsApp, sem mensalidade e sem taxa por pedido. Os produtos ficam numa planilha do Google da própria loja.", t.bateu],
    ['"url":"https://paulomunari.com.br/projetos/bateu-fome/","sameAs":"https://paulomunari.com.br/bateu-fome/"', `"url":"https://paulomunari.com.br/projetos/bateu-fome/${lg}/","sameAs":"https://paulomunari.com.br/bateu-fome/${lg}/"`],
    ['"Qualquer (navegador)"', `"${t.navegador}"`],
  ];
}
function paresNoscript(t, lg) {
  return [
    ['href="/projetos/routedoc/"', `href="/projetos/routedoc/${lg}/"`],
    [": ferramenta gratuita para documentar APIs e mapear rotas até o banco. ", t.n_routedoc],
    ['<a href="/routedoc/">Página da ferramenta</a>', `<a href="/routedoc/${lg}/">${t.n_pagFerr}</a>`],
    ['href="/projetos/gerador-orcamento/"', `href="/projetos/gerador-orcamento/${lg}/"`],
    [": gere orçamento grátis em PDF com QR Code Pix, direto no navegador. ", t.n_gerador],
    ['href="/projetos/munitools/"', `href="/projetos/munitools/${lg}/"`],
    [": programa grátis para limpar e otimizar o PC com Windows. ", t.n_munitools],
    ['<a href="/MuniTools/">Página do programa</a>', `<a href="/MuniTools/${lg}/">${t.n_pagProg}</a>`],
    [">Baixar para Windows<", `>${t.n_baixarWin}<`],
    ['href="/projetos/vila-nova/"', `href="/projetos/vila-nova/${lg}/"`],
    [": jogo grátis de construir cidade que roda no navegador, no PC e no celular. ", t.n_vila],
    [">Jogar<", `>${t.n_jogar}<`],
    [">Código<", `>${t.n_codigo}<`],
    ['href="/projetos/planta-baixa/"', `href="/projetos/planta-baixa/${lg}/"`],
    [": app grátis para desenhar a planta baixa, ver em 3D e calcular materiais da obra. ", t.n_arqo],
    ['<a href="/planta-baixa/">Abrir</a>', `<a href="/planta-baixa/${lg}/">${t.n_abrir}</a>`],
    ['href="/projetos/bateu-fome/"', `href="/projetos/bateu-fome/${lg}/"`],
    [": cardápio digital grátis com pedido pelo WhatsApp. ", t.n_bateu],
    ['<a href="/bateu-fome/">Abrir</a>', `<a href="/bateu-fome/${lg}/">${t.n_abrir}</a>`],
    [">Abrir<", `>${t.n_abrir}<`],
    [">Baixar<", `>${t.n_baixar}<`],
  ];
}

const T_EN = {
  site: "Website of Paulo Munari, senior .NET developer: integrations, APIs, apps and free tools.",
  cargo: "Senior .NET developer",
  pessoa: "Builds system integrations, REST APIs and apps with C#, .NET and React.",
  saber: '"System integration","Legacy system modernization"',
  projetos: "Projects",
  routedoc: "Free tool that reads your API source code (C#/ASP.NET Core or Swagger) and explains each route: flow down to the database, tables, issues with fixes, map, tests and version comparison.",
  gerador: "Free quote generator in the browser: professional PDF quotes with logo, items, discount and Pix QR code. Available in Portuguese only.",
  munitools: "Take care of your PC in one place: temperatures, cleanup, disk space, security, updates and Windows optimization.",
  vila: "Isometric city-building game that runs in the browser, on PC and on mobile.",
  genero: "City builder",
  plataformas: '"gamePlatform":["Web browser","PC","Mobile"]',
  arqo: "Draw your home's floor plan, see it in 3D, walk through the rooms and estimate materials and building costs: flooring, paint, blocks, foundation, wiring and plumbing. Free, no sign-up, on desktop or mobile.",
  bateu: "Free digital menu with WhatsApp ordering, no monthly fee and no fee per order. Products live in a Google Sheet owned by the store. The customer menu is in Portuguese only.",
  navegador: "Any (web browser)",
  n_routedoc: ": free tool to document APIs and trace routes down to the database. ",
  n_pagFerr: "Tool page",
  n_gerador: ": create free PDF quotes with a Pix QR code, right in the browser (in Portuguese only). ",
  n_munitools: ": free app to clean up and optimize your Windows PC. ",
  n_pagProg: "App page",
  n_baixarWin: "Download for Windows",
  n_vila: ": free city-building game that runs in the browser, on PC and on mobile. ",
  n_jogar: "Play",
  n_codigo: "Code",
  n_arqo: ": free app to draw floor plans, see them in 3D and estimate building materials. ",
  n_bateu: ": free digital menu with WhatsApp ordering (customer menu in Portuguese only). ",
  n_abrir: "Open",
  n_baixar: "Download",
};
const T_ES = {
  site: "Sitio de Paulo Munari, desarrollador .NET sénior: integraciones, APIs, aplicaciones y herramientas gratuitas.",
  cargo: "Desarrollador .NET sénior",
  pessoa: "Desarrolla integraciones entre sistemas, APIs REST y aplicaciones con C#, .NET y React.",
  saber: '"Integración de sistemas","Modernización de sistemas heredados"',
  projetos: "Proyectos",
  routedoc: "Herramienta gratuita que lee el código de tu API (C#/ASP.NET Core o Swagger) y explica cada ruta: flujo hasta la base de datos, tablas, problemas con su solución, mapa, pruebas y comparación de versiones.",
  gerador: "Generador de presupuestos gratuito en el navegador: presupuestos profesionales en PDF con logo, ítems, descuento y código QR de Pix. Disponible solo en portugués.",
  munitools: "Cuida tu computadora en un solo lugar: temperaturas, limpieza, espacio en disco, seguridad, actualizaciones y optimización de Windows.",
  vila: "Juego isométrico de construir ciudades que funciona en el navegador, en la computadora y en el celular.",
  genero: "Construcción de ciudades",
  plataformas: '"gamePlatform":["Navegador","Computadora","Celular"]',
  arqo: "Dibuja el plano de tu casa, mírala en 3D, recorre los ambientes y calcula materiales y costo de la obra: piso, pintura, bloques, cimientos, electricidad y plomería. Gratis, sin registro, en la computadora o en el celular.",
  bateu: "Menú digital gratis con pedidos por WhatsApp, sin mensualidad y sin comisión por pedido. Los productos están en una hoja de cálculo de Google de la propia tienda. El menú del cliente está solo en portugués.",
  navegador: "Cualquiera (navegador)",
  n_routedoc: ": herramienta gratuita para documentar APIs y seguir las rutas hasta la base de datos. ",
  n_pagFerr: "Página de la herramienta",
  n_gerador: ": crea presupuestos gratis en PDF con código QR de Pix, directo en el navegador (solo en portugués). ",
  n_munitools: ": programa gratuito para limpiar y optimizar tu computadora con Windows. ",
  n_pagProg: "Página del programa",
  n_baixarWin: "Descargar para Windows",
  n_vila: ": juego gratuito de construir ciudades que funciona en el navegador, en la computadora y en el celular. ",
  n_jogar: "Jugar",
  n_codigo: "Código",
  n_arqo: ": app gratuita para dibujar el plano de tu casa, verlo en 3D y calcular los materiales de la obra. ",
  n_bateu: ": menú digital gratis con pedidos por WhatsApp (el menú del cliente está solo en portugués). ",
  n_abrir: "Abrir",
  n_baixar: "Descargar",
};
const PARES_JSON = { en: paresJson(T_EN, "en"), es: paresJson(T_ES, "es") };
const PARES_NOSCRIPT = { en: paresNoscript(T_EN, "en"), es: paresNoscript(T_ES, "es") };

["en", "es"].forEach(gerar);
