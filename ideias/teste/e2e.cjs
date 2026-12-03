// Teste de ponta a ponta do app Ideias: node ideias/teste/e2e.cjs
// Usa um reconhecedor de voz falso (o Chromium de teste não tem microfone).
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const raiz = path.join(__dirname, "..");
const tipos = { ".html": "text/html", ".js": "text/javascript", ".webmanifest": "application/manifest+json", ".png": "image/png" };
const srv = http.createServer((q, r) => {
  let f = path.join(raiz, decodeURIComponent(q.url.split("?")[0]));
  if (f.endsWith("/")) f += "index.html";
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": tipos[path.extname(f)] || "text/plain" }); r.end(d); } });
});

const FALSO = `
  window.__rec = null;
  window.SpeechRecognition = window.webkitSpeechRecognition = class {
    constructor(){ window.__rec = this; this.lang=""; }
    start(){ setTimeout(()=>this.onstart&&this.onstart(),0); }
    stop(){ setTimeout(()=>this.onend&&this.onend(),10); }
    abort(){ setTimeout(()=>this.onend&&this.onend(),10); }
  };
  window.__fala = (partes) => {
    const results = partes.map(([t,fim]) => { const a=[{transcript:t}]; a.isFinal=fim; return a; });
    window.__rec.onresult({ resultIndex:0, results });
  };`;

let falhas = 0;
const ok = (cond, nome) => { console.log((cond ? "ok   " : "FALHA ") + nome); if (!cond) falhas++; };

(async () => {
  await new Promise(r => srv.listen(0, r));
  const url = `http://localhost:${srv.address().port}/index.html`;
  const b = await chromium.launch();
  const ctx = await b.newContext({ acceptDownloads: true });
  await ctx.addInitScript(FALSO);
  const p = await ctx.newPage();
  p.on("pageerror", e => { console.log("erro na página:", e.message); falhas++; });
  await p.goto(url);

  // Gravar: texto parcial aparece, parar salva no topo
  await p.click("#gravar");
  await p.waitForFunction(() => window.__rec);
  ok(await p.evaluate(() => window.__rec.lang) === "pt-BR", "reconhecimento em pt-BR");
  await p.evaluate(() => __fala([["fazer um cardápio", true], [" de inverno", false]]));
  ok((await p.textContent("#ao-vivo")).includes("fazer um cardápio de inverno"), "texto aparece enquanto fala");
  await p.click("#parar");
  await p.waitForSelector("#editor:visible");
  ok(await p.inputValue("#editor") === "fazer um cardápio de inverno", "depois de parar, ideia aberta para corrigir");
  await p.fill("#editor", "fazer um cardápio de inverno com sopas");
  await p.click("#pronto");
  ok((await p.textContent("li:first-child .texto")) === "fazer um cardápio de inverno com sopas", "ideia salva e corrigida no topo");

  // Gravação vazia não salva
  await p.click("#gravar"); await p.waitForSelector("#parar:visible");
  await p.click("#parar");
  await p.waitForSelector("#sheet", { state: "hidden" });
  ok(await p.locator(".ideia").count() === 1, "gravação sem fala não cria ideia");

  // Safari encerra sozinho: o que foi falado é salvo
  await p.click("#gravar"); await p.waitForSelector("#parar:visible");
  await p.evaluate(() => { __fala([["ligar pro Marcos", true]]); window.__rec.onend(); });
  await p.waitForSelector("#editor:visible");
  await p.click("#pronto");
  ok((await p.textContent("li:first-child .texto")) === "ligar pro Marcos", "fim espontâneo salva o que foi dito");

  // Busca
  await p.fill("#busca", "sopas");
  ok(await p.locator(".ideia").count() === 1, "busca filtra");
  await p.fill("#busca", "");

  // Editar e apagar persistem
  await p.click("li:first-child > .ideia");
  await p.fill("#editor", "ligar pro Marcos sobre o orçamento");
  await p.click("#pronto");
  await p.click("li:last-child > .ideia");
  await p.click("#descartar");
  await p.click("#confirmar-apagar");
  await p.reload();
  ok(await p.locator(".ideia").count() === 1 && (await p.textContent(".ideia .texto")) === "ligar pro Marcos sobre o orçamento", "editar e apagar ficam salvos após recarregar");

  // Categorias: escolher, filtrar, criar nova, apagar categoria
  await p.click("li:first-child > .ideia");
  await p.click('.cat-opcao[data-cat="casa"]');
  await p.click("#pronto");
  ok((await p.textContent("li:first-child .meta")).includes("Casa"), "categoria escolhida aparece na ideia");
  await p.click("#escrever"); await p.fill("#editor", "outra ideia");
  await p.click("#mais-cat"); await p.fill("#cat-rapida", "Viagem"); await p.press("#cat-rapida", "Enter");
  ok(await p.getAttribute('.cat-opcao:has-text("Viagem")', "aria-pressed") === "true", "nova categoria criada e já escolhida");
  await p.click("#pronto");
  await p.click('.filtro[data-cat="casa"]');
  ok(await p.locator(".ideia").count() === 1 && (await p.textContent(".ideia .texto")).includes("Marcos"), "filtro mostra só a categoria");
  await p.click('.filtro[data-cat=""]');
  await p.click("#abrir-cats");
  await p.click('#lista-cats li:has(input[value="Viagem"]) .cat-remover');
  await p.click("#fechar-cats");
  ok(!(await p.textContent("#filtros")).includes("Viagem") && (await p.textContent("#ideias")).includes("Sem categoria"), "apagar categoria deixa as ideias sem categoria");
  await p.click('li:has-text("outra ideia") > .ideia'); await p.click("#descartar"); await p.click("#confirmar-apagar");
  await p.reload();
  ok((await p.textContent("li:first-child .meta")).includes("Casa"), "categoria fica salva após recarregar");

  // Exportar
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#exportar")]);
  const arq = await dl.path();
  const dados = JSON.parse(fs.readFileSync(arq, "utf8"));
  ok(dados.ideias.length === 1 && dados.categorias.length === 4, "exportar gera arquivo com ideias e categorias");

  // Importar inválido
  const ruim = path.join(require("os").tmpdir(), "ruim.json"); fs.writeFileSync(ruim, "isso não é json");
  await p.setInputFiles("#arquivo", ruim);
  await p.waitForFunction(() => document.querySelector("#msg").textContent.includes("não"));
  ok(await p.locator(".ideia").count() === 1, "importar inválido mostra erro e não apaga nada");

  // Importar junta sem duplicar
  dados.categorias.push({ id: "c9", nome: "Estudos", cor: "#8b5cf6" });
  dados.ideias.push({ id: "x1", texto: "ideia importada", criada: "2026-01-01T10:00:00.000Z", cat: "c9" });
  const bom = path.join(require("os").tmpdir(), "bom.json"); fs.writeFileSync(bom, JSON.stringify(dados));
  await p.setInputFiles("#arquivo", bom);
  await p.waitForFunction(() => document.querySelectorAll(".ideia").length === 2);
  ok(await p.locator(".ideia").count() === 2, "importar junta sem duplicar");
  ok((await p.textContent("#filtros")).includes("Estudos"), "importar traz as categorias novas");

  // Sem reconhecimento de voz: caixa de texto (ditado do teclado)
  const p2 = await b.newPage();
  await p2.addInitScript(() => { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; });
  p2.on("pageerror", e => { console.log("erro na página:", e.message); falhas++; });
  await p2.goto(url);
  await p2.click("#gravar");
  await p2.waitForSelector("#editor:visible");
  await p2.fill("#editor", "ditado pelo teclado");
  await p2.click("#pronto");
  ok((await p2.textContent("li:first-child .texto")) === "ditado pelo teclado", "sem reconhecimento, escreve/dita no teclado");

  // Permissão negada: também cai na caixa de texto
  await p.click("#gravar"); await p.waitForSelector("#parar:visible");
  await p.evaluate(() => { window.__rec.onerror({ error: "not-allowed" }); window.__rec.onend(); });
  await p.waitForSelector("#editor:visible");
  ok(await p.isVisible("#editor"), "microfone negado abre a caixa de texto");

  await b.close(); srv.close();
  console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
