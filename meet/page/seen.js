// The page about what the server sees, in the language of the reader. The English text stands in seen.html, and here are the others in the same order.
const TEXT = {
  it: [
    'Cosa vede questo server.', 'TiJarvis vive sul tuo computer. Questo piccolo server aiuta solo il tuo telefono e il tuo computer a trovarsi. Non ti serve nessun account.', 'Lo gestisce TiTech Digital, a Stoccolma, in Svezia.',
    'Vede', 'Gli indirizzi internet del tuo telefono e del tuo computer, come ogni sito web.', 'Un numero casuale per il tuo computer, mentre aspetta il tuo telefono. Senza nessun nome.', 'Quando i due si collegano, per quanto tempo e quanti dati passano.',
    'Non può vedere', 'Il tuo schermo, la tua voce e quello che scrivi. Viaggiano cifrati dall\'uno all\'altro, direttamente quando la rete lo permette. Altrimenti passano da questo server, sempre cifrati.', 'Il tuo PIN e la chiave nel codice che hai inquadrato.', 'Il tuo nome, o il nome del tuo computer.',
    'Cosa conserva', 'Niente di tutto questo. Non ha un database e non annota chi si collega. Tiene un indirizzo in memoria mentre sei collegato, e lo dimentica qualche minuto dopo.', 'Finché non fai entrare i tuoi telefoni e non mostri un codice, il tuo computer non si collega affatto.',
    'Cosa è bene sapere', 'Anche la pagina del telefono arriva da questo server. Chi gestisce un server così potrebbe cambiare quella pagina e prendersi il tuo PIN. Quindi usane solo uno di cui ti fidi, o gestiscine uno tuo.', 'Come gestirne uno tuo, e il codice di questo server',
  ],
  sq: [
    'Çfarë sheh ky server.', 'TiJarvis jeton në kompjuterin tënd. Ky server i vogël vetëm e ndihmon telefonin dhe kompjuterin tënd ta gjejnë njëri-tjetrin. Nuk të duhet asnjë llogari.', 'E mban TiTech Digital, në Stokholm, Suedi.',
    'Ai sheh', 'Adresat e internetit të telefonit dhe kompjuterit tënd, si çdo faqe interneti.', 'Një numër të rastësishëm për kompjuterin tënd, ndërsa ai pret telefonin. Pa asnjë emër.', 'Kur lidhen të dy, për sa kohë, dhe sa të dhëna kalojnë.',
    'Ai nuk mund të shohë', 'Ekranin tënd, zërin tënd dhe çfarë shkruan. Ato shkojnë të koduara nga njëri te tjetri, drejtpërdrejt kur e lejon rrjeti. Përndryshe kalojnë nga ky server, gjithmonë të koduara.', 'PIN-in tënd dhe çelësin në kodin që skanove.', 'Emrin tënd, ose emrin e kompjuterit tënd.',
    'Çfarë ruan', 'Asgjë nga këto. Nuk ka bazë të dhënash dhe nuk shënon kush lidhet. Një adresë e mban në memorie ndërsa je i lidhur, dhe e harron disa minuta më vonë.', 'Para se t\'i lejosh telefonat e tu dhe të tregosh një kod, kompjuteri yt nuk lidhet fare me të.',
    'Çfarë duhet të dish', 'Edhe faqja e telefonit vjen nga ky server. Kush mban një server të tillë mund ta ndryshojë atë faqe dhe të ta marrë PIN-in. Prandaj përdor vetëm një që i beson, ose mbaj tëndin.', 'Si të mbash tëndin, dhe kodi i këtij serveri',
  ],
};
const all = [...document.querySelectorAll('#seen :is(h1, h2, li, p:not(:has(a)), p > a)')], own = (() => { try { return localStorage.getItem('language'); } catch { return ''; } })();
const code = [location.hash.slice(1), own, navigator.language].map((c) => String(c || '').toLowerCase().split(/[-_]/)[0]).find((c) => c === 'en' || Object.hasOwn(TEXT, c)) || 'en';
if (code !== 'en') { all.forEach((e, i) => { e.textContent = TEXT[code][i]; }); document.documentElement.lang = code; document.title = TEXT[code][0].replace(/\.$/, ''); }
for (const e of document.querySelectorAll('[data-ours]')) e.hidden = location.hostname !== 'meet.tijarvis.titechdigital.it';
