import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...(process.env.FAKECAM ? ['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+process.env.FAKECAM] : []), '--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const p = await b.newPage();
p.on('console', m => console.log('console:', m.type(), m.text()));
p.on('pageerror', e => console.log('PAGEERROR', e.message));
const [w,h] = (process.argv[3]||'1280x800').split('x').map(Number);
await p.setViewport({ width: w, height: h });
await p.goto('http://localhost:4173/' + (process.argv[2]||''), { waitUntil: 'load' });
await new Promise(r=>setTimeout(r, 2500));
await p.screenshot({ path: '/tmp/shots/a.png' });
const acts = (process.argv[4]||'').split('|').filter(Boolean);
await p.evaluate(()=>{window.__cam=(x,y,z,tx,ty,tz)=>{const s=window.__stage;s.controls.enabled=false;s.tween=null;s.camera.position.set(x,y,z);s.controls.target.set(tx,ty,tz);s.controls.minDistance=0;s.controls.maxDistance=1e3;s.controls.update();}});
let i=0;
for (const a of acts) {
  if (a.startsWith('sel:')) await p.click(a.slice(4)); else await p.evaluate(a);
  await new Promise(r=>setTimeout(r, 1800));
  await p.screenshot({ path: `/tmp/shots/s${i++}.png` });
}
await b.close();
