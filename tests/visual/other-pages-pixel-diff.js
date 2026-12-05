const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const http=require('http'),fs=require('fs'),path=require('path');
const STUB=fs.readFileSync('/tmp/stub-cur.js','utf8'); const svg=require('/home/claude/ibr20/p0/IBR20-Store-Publish/tests/fixtures/img-stub.js');
const serve=(root)=>http.createServer((q,s)=>{const p=decodeURIComponent(q.url.split('?')[0]);const f=path.join(root,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.writeHead(404);return s.end();}s.writeHead(200,{'content-type':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html; charset=utf-8'});fs.createReadStream(f).pipe(s);}).listen(0);
(async()=>{const A=serve('/tmp/basewt'),B=serve('/home/claude/ibr20/p0/IBR20-Store-Publish');const b=await chromium.launch();const out=[];
for(const w of [1366,390])for(const pg of ['products.html','product.html?id=00000000-0000-4000-8000-000000000001','cart.html','wishlist.html','contact.html','IBR20_about.html','track-order.html']){const shots=[];
for(const srv of [A,B]){const ctx=await b.newContext({viewport:{width:w,height:900},isMobile:w<500,hasTouch:w<500,reducedMotion:'reduce'});await ctx.addInitScript(()=>{window.__IBR_STUB_MODE='ok';sessionStorage.setItem('ibr-welcome-shown-v2','1');localStorage.setItem('ibr-analytics-consent-v1','denied');});
const p=await ctx.newPage();await p.route('**/*',r=>{const u=r.request().url();if(u.startsWith('http://localhost'))return r.continue();if(/supabase-js@2/.test(u))return r.fulfill({contentType:'text/javascript',body:STUB});if(u.startsWith('https://img.test/'))return r.fulfill({contentType:'image/svg+xml',body:svg(u)});return r.abort();});
await p.goto(`http://localhost:${srv.address().port}/${pg}`);await p.waitForTimeout(2200);await p.addStyleTag({content:'*{animation:none!important;transition:none!important;caret-color:transparent!important}'});shots.push(await p.screenshot({fullPage:true}));await ctx.close();}
out.push([w,pg.split('?')[0],Buffer.compare(shots[0],shots[1])===0]);}
console.log(JSON.stringify(out));await b.close();A.close();B.close();})();
