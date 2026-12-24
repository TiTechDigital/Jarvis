// The small sign on top of the screen for as long as a phone sees it.
document.querySelector('p').textContent = `${decodeURIComponent(location.hash.slice(1))} sees this screen`;
document.querySelector('button').onclick = () => window.him.ask('phone', 'end');
