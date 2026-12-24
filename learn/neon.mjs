// The server as a Neon Function, right next to the database in Frankfurt. DATABASE_URL comes from Neon and is in no file of ours.
//   npx esbuild neon.mjs --bundle --platform=node --target=node24 --format=esm --outfile=dist/index.mjs --banner:js="import{createRequire as r}from'module';const require=r(import.meta.url);"
import pg from 'pg';
import server from './server.js';
const url = new URL(process.env.DATABASE_URL); url.pathname = '/lessons';
const pool = new pg.Pool({ connectionString: url.href, max: 4, idleTimeoutMillis: 20000, connectionTimeoutMillis: 8000 }); pool.on('error', () => {});
// Of a chain of addresses only the last one was written by the machine in front of us. The others can be made up by whoever asks.
const address = (r) => (r.headers.get('x-forwarded-for') || '').split(',').pop().trim();
export default { fetch: server.makeServer({ db: server.postgres(pool), address, log: (l) => console.log(l) }) };
