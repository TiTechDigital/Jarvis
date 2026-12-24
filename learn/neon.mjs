// The server as a Neon Function, right next to the database in Frankfurt. DATABASE_URL comes from Neon and is in no file of ours.
//   npm run pack      makes dist/index.mjs, and the file to upload next to it
import server from './server.js';
const url = new URL(process.env.DATABASE_URL); url.pathname = '/lessons';
// Of a chain of addresses only the last one was written by the machine in front of us. The others can be made up by whoever asks.
const address = (r) => (r.headers.get('x-forwarded-for') || '').split(',').pop().trim();
export default { fetch: server.makeServer({ db: server.neon(url.href), address, log: (l) => console.log(l) }) };
