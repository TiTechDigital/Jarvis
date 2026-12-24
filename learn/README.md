# The server for learning together

Takes in lines like `way/windows/spotify/search/ctrl+k`, and gives out the ones that worked for enough people. What it may and may not know is described in [docs/SHARING.md](../docs/SHARING.md).

- `server.js` the three requests, for any place that runs a `fetch` handler; also the same rules without a database
- `schema.js` writes `schema.sql` from the word lists of the program. After a change of `app/mind/tongue.js`: `npm run schema`, and run the file on the database
- `neon.mjs` is the same server as a Neon Function. `npm run pack` makes the one file it needs; `words.json` holds the word lists it checks against
- `local.js` runs it on your computer: `node local.js`, then start TiJarvis from source with `JARVIS_LESSONS=http://127.0.0.1:8790`
- `check.js` tries a **test** database with 400 pretend computers

## Its own sign-in

The server never signs in as the owner of the database. It has a role of its own that can read, change and delete nothing by itself and may only step into `jarvis_door`, the role with the five functions. Make a role with a password and without any rights, then run once:

```sql
grant jarvis_door to lessons_server with inherit false, set true;
```

Give the server its address as the secret `DATABASE_URL`. The one a Neon Function gets by itself belongs to a role named `neondb_owner`. A project whose owner has another name does not have that role, and then every request ends with 503.

## Words

New words have to be in the database before a version that uses them is released, because the database refuses what it does not know. Never remove a word while older versions are in use.

The program connects to the address in `lessons` in `app/package.json`. A copy of the program with an empty address has no question, no settings page and no connection.
