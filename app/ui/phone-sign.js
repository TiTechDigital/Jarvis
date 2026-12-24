// The small sign on top of the screen, for as long as a phone sees it or he writes down a meeting.
const [kind, ...text] = location.hash.slice(1).split('/'), b = document.querySelector('button'); document.querySelector('p').textContent = decodeURIComponent(text.join('/'));
if (kind === 'meeting') { document.title = 'Meeting notes'; b.textContent = 'Finish'; } b.onclick = () => (kind === 'meeting' ? window.him.ask('meeting', 'end') : window.him.ask('phone', 'end'));
