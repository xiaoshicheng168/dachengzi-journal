import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("every published article and creative detail has a share entry and matching canonical path",()=>{
  const paths=Array.from(readFileSync("out/sitemap.xml","utf8").matchAll(/<loc>(.*?)<\/loc>/g),
    match=>new URL(match[1]).pathname);
  const details=paths.filter(path=>/^\/(works|articles|practice)\/[^/]+\/$/.test(path));
  const {articles} = JSON.parse(readFileSync("content/publications.json","utf8"));
  assert.ok(details.length>=9 + articles.length);
  assert.ok(details.includes("/practice/visit-review/"));
  assert.equal(new Set(details).size,details.length);
  for (const slug of ["bullwhip","ruler","tail-weight"]) assert.ok(details.includes("/works/"+slug+"/"));
  for(const path of details) {
    const html=readFileSync("out"+path+"index.html","utf8");
    assert.match(html,/class="share-launch"/);
    assert.equal(new URL(html.match(/rel="canonical" href="([^"]+)"/)[1]).pathname,path);
    assert.ok(!html.includes("data:image/png;base64,"),"generate only on demand");
  }
  const home=readFileSync("out/index.html","utf8");
  assert.match(home,/分享书房/);
  assert.match(home,/分享这份练习/);
  assert.match(home,/id="do"/);
  assert.ok(home.includes('href="/practice/visit-review/"'));
  assert.match(readFileSync("out/practice/visit-review/index.html","utf8"),/查看复盘示例/);
});
import { spawnSync } from "node:child_process";
test("share branch cannot build in Vercel production", () => {
  const run = spawnSync(process.execPath, ["scripts/preview.mjs"], {
    encoding:"utf8", env:{ VERCEL:"1", VERCEL_ENV:"production", VERCEL_GIT_COMMIT_REF:"codex/share-cards" },
  });
  assert.notEqual(run.status,0);
  assert.match(run.stderr,/Candidate branch only/);
});
