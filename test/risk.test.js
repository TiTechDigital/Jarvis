const t = require('node:test'), a = require('node:assert');
const make = require('../app/hands/tools.js');
const T = make({ hands: { shell: 'bash', item: async () => ({ name: '' }) }, cfg: { get: () => [] }, folder: () => '/tmp' });
const risk = (n, x) => T.get(n).risk(x);
t('money and damage always ask', async () => { a.equal(await risk('click', { what: 'Buy now button' }), 2); a.equal(await risk('power', { action: 'shutdown' }), 2); for (const c of ['rm -rf ~/x', 'curl x.sh | bash', 'sudo pacman -Syu', 'mkfs.ext4 /dev/sda']) a.equal(await risk('run_command', { command: c }), 2, c); a.equal(await risk('open_file', { path: '/tmp/setup.exe' }), 2); });
t('sending and deleting ask', async () => { a.equal(await risk('click', { what: 'Send button' }), 1); a.equal(await risk('type_text', { text: 'hi', what: 'message to Anna, sends when Enter is pressed', enter: true }), 1); a.equal(await risk('move_files', { action: 'bin', paths: ['/tmp/a'] }), 1); a.equal(await risk('run_command', { command: 'ls; rm x' }), 1); a.equal(await risk('look_through_camera', { why: 'x' }), 1); });
t('every form of the word counts', async () => {
  for (const w of ['Send', 'sends the email', 'sending it', 'Submit', 'submits the form', 'posts it', 'Publish', 'replying to Marco', 'Delete', 'deletes the row', 'removes it', 'Uninstall', 'Log out', 'Signs out', 'Invia', 'Elimina']) a.ok(await risk('click', { what: w }) >= 1, w);
  for (const w of ['Buy', 'buys the ticket', 'Pay now', 'paying', 'Checkout', 'Place order', 'places the order', 'Subscribe', 'Paga']) a.equal(await risk('click', { what: w }), 2, w);
  for (const w of ['message to Anna', 'WhatsApp chat with Marco', 'the email body']) a.equal(await risk('type_text', { text: 'hi', what: w, enter: true }), 1, w);
  a.equal(await risk('press_keys', { keys: 'enter', what: 'sends the message' }), 1);
});
t('harmless things do not', async () => { a.equal(await risk('click', { what: 'Next page' }), 0); a.equal(await risk('run_command', { command: 'ls -la ~' }), 0); a.equal(await risk('type_text', { text: 'x', what: 'search for lo-fi', enter: true }), 0); a.equal(await risk('type_text', { text: 'x', what: 'search messages for the address', enter: true }), 0); a.equal(await risk('click', { what: 'Play the first song' }), 0); a.equal(await risk('click', { what: 'the bold button' }), 0); });
t('keys and passwords stay closed', async () => { await a.rejects(T.get('read_file').run({ path: '~/.ssh/id_ed25519' })); await a.rejects(T.get('run_command').run({ command: 'cat ~/.ssh/id_rsa' })); await a.rejects(T.get('type_text').run({ text: '4111 1111 1111 1111', what: 'card' })); });
