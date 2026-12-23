const t = require('node:test'), a = require('node:assert'), fs = require('fs'), path = require('path');
t('only the big window uses up the intro of the day', () => {
  const src = fs.readFileSync(path.join(__dirname, '../app/main/main.js'), 'utf8'), body = /const hello = (\(big\) => \{.*?\}); hello\.main = true;/s.exec(src); a.ok(body);
  const said = []; const hello = new Function('view', 'setTimeout', 'wire', `let met = false, pageUp = false; return ${body[1]}`)(() => ({ a: 1 }), (f) => said.push(f), () => {});
  a.equal(hello(false).fresh, undefined); a.equal(hello(false).fresh, undefined); a.equal(said.length, 0);   // the badge and the bubble
  a.equal(hello(true).fresh, true); a.equal(hello(true).fresh, false); a.equal(said.length, 2);
});
