import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";

const read = file => readFileSync("out/"+file, "utf8");
const home = read("index.html");
const routes = ["why-a-pharma-person-started-using-ai", "what-i-learned-at-cpu",
  "pharma-review-with-ai", "ai-cognitive-delegation", "learning-to-become-a-learner", "a-day-without-my-phone"];

test("exported study has navigable content before hydration", () => {
  assert.match(home,/rel="canonical"/);
  assert.match(home,/application\/ld\+json/);
  assert.match(home,/application\/rss\+xml/);
  for (const key of ["read","play","do"]) {
    assert.ok(home.includes(`aria-controls="${key}"`) && home.includes(`id="${key}"`));
  }
  for (const file of ["library.webp","portrait.jpg","think.svg","learn.svg","bull.svg","wechat.jpg",
    "channels.jpeg","tail-weight.mp4","bullwhip.png","ruler.html"]) {
    assert.ok(existsSync("out/assets/"+file),file);
  }
  for (const host of ["xiaohongshu.com","douyin.com","instagram.com","facebook.com","mailto:"])
    assert.ok(home.includes(host),host);
});

test("original articles retain stable routes unless explicitly withdrawn", () => {
  const {withdrawn, articles} = JSON.parse(readFileSync("content/publications.json","utf8"));
  const rss = read("feed.xml"), map = read("sitemap.xml"), archive = read("articles/index.html");
  for (const slug of new Set([...routes,...articles.map(a=>a.slug),...withdrawn])) {
    const path = "articles/"+slug+"/";
    if (withdrawn.includes(slug)) {
      assert.ok(!existsSync("out/"+path));
      for (const output of [home,archive,rss,map]) assert.ok(!output.includes(path));
      continue;
    }
    assert.ok(archive.includes(path));
    const html = read(path+"index.html");
    for (const tag of ["<article>",'rel="canonical"','application/ld+json']) assert.ok(html.includes(tag),path+tag);
    assert.equal(rss.split(path+"</link>").length,2,slug);
    assert.equal(map.split(path+"</loc>").length,2,slug);
  }
});

test("static routes, assets and candidate indexing policy", () => {
  assert.match(read("robots.txt"),/Disallow: \//);
  const files = readdirSync("out",{recursive:true});
  for (const file of files.filter(name => /\.(html|xml|txt|js)$/.test(name))) {
    if (!statSync("out/"+file).isFile()) continue;
    const content = read(file);
    assert.doesNotMatch(file,/stock-trading/i);
    assert.ok(!/stock-trading|股票交易|私人量化|交易复盘|量化策略|NOTION_TOKEN|NOTION_PAGE_ID/i.test(content),file);
    if (!file.endsWith(".html")) continue;
    for (const [,path] of content.matchAll(/(?:href|src)="(\/[^?#"]*)/g))
      assert.ok(existsSync("out"+decodeURIComponent(path)),file+" links to "+path);
  }
});

test("cloud candidate guard rejects production and unrelated branches before build", () => {
  for (const [stage,ref] of [["production","codex/p23-study"],["preview","main"],["preview","other"]]) {
    const result = spawnSync(process.execPath,["scripts/preview.mjs"],{encoding:"utf8",
      env:{VERCEL:"1",VERCEL_ENV:stage,VERCEL_GIT_COMMIT_REF:ref,CONTENT_MODE:"off"}});
    assert.notEqual(result.status,0);
    assert.match(result.stderr,/Candidate branch only/);
  }
});
