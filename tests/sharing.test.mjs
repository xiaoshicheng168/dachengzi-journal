import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("every published article and creative detail has a share entry and matching canonical path",()=>{
  const paths=Array.from(readFileSync("out/sitemap.xml","utf8").matchAll(/<loc>(.*?)<\/loc>/g),
    match=>new URL(match[1]).pathname);
  const details=paths.filter(path=>/^\/(works|articles)\/[^/]+\/$/.test(path));
  assert.ok(details.length>=9);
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
});
