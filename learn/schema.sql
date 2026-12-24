-- What all Jarvises learned together. Written by schema.js, do not change it by hand. It can be run again at any time.
-- The server signs in as a role that may only call the five functions below. It cannot read or change a table by itself.
create schema if not exists learn;
revoke all on schema learn from public;

-- Every word a lesson may be made of.
create table if not exists learn.word (kind text not null, word text not null, primary key (kind, word));
-- One row: one computer had this experience. "mark" is a number that computer made from a secret of its own. It is another one for every
-- lesson, so the rows of one computer do not belong together, and nobody can tell whose they are. There is a day, and no time.
create table if not exists learn.seen (
  lesson text not null check (length(lesson) <= 90),
  mark   text not null check (mark ~ '^[A-Za-z0-9_-]{22}$'),
  good   smallint not null check (good between 0 and 20),
  bad    smallint not null check (bad between 0 and 20 and good + bad > 0),
  first  date not null default (now() at time zone 'utc')::date,
  day    date not null default (now() at time zone 'utc')::date,
  primary key (lesson, mark));
create index if not exists seen_day on learn.seen (day);
revoke all on all tables in schema learn from public;

-- Only added to: older versions of the program still use the words they know.
insert into learn.word (kind, word) select k, unnest(string_to_array(w, ' ')) from (values
  ('system', 'windows linux'),
  ('program', 'spotify youtube youtube-music netflix prime-video disney-plus twitch soundcloud apple-music tidal deezer vlc mpv obs plex chrome edge firefox brave opera vivaldi gmail outlook thunderbird google-calendar google-drive google-docs google-sheets google-slides google-maps google-meet google-keep google-photos google word excel powerpoint onenote teams writer calc impress onlyoffice whatsapp telegram discord slack signal messenger zoom skype instagram facebook x reddit linkedin tiktok pinterest chatgpt claude gemini perplexity notion obsidian trello asana todoist evernote miro canva figma dropbox onedrive wikipedia amazon ebay explorer files settings notepad notepad-plus-plus terminal task-manager calculator paint snipping-tool photos store kate okular evince acrobat vscode cursor visual-studio android-studio intellij pycharm webstorm sublime-text github github-desktop gitlab postman docker vercel netlify supabase photoshop illustrator indesign premiere-pro after-effects lightroom gimp inkscape krita blender davinci-resolve audacity capcut autocad steam epic-games'),
  ('want', 'search find address-bar play pause next previous shuffle repeat mute camera full-screen captions new-tab reopen-tab private-window history downloads bookmark reload new-file new-folder open-file save save-as print export undo redo copy paste select-all replace bold italic underline link comment table filter sum chart new-slide start-show compose new-chat reply calendar new-event today menu settings sidebar zoom-in zoom-out home back forward library terminal-panel command-palette run format emoji'),
  ('keys', 'f1 f2 f3 f4 f5 f6 f7 f8 f9 f10 f11 ctrl+a ctrl+b ctrl+c ctrl+e ctrl+f ctrl+g ctrl+h ctrl+i ctrl+j ctrl+k ctrl+l ctrl+m ctrl+n ctrl+o ctrl+p ctrl+r ctrl+s ctrl+t ctrl+u ctrl+v ctrl+y ctrl+z ctrl+0 ctrl+1 ctrl+2 ctrl+3 ctrl+4 ctrl+5 ctrl+6 ctrl+7 ctrl+8 ctrl+9 ctrl+left ctrl+right ctrl+up ctrl+down ctrl+home ctrl+end ctrl+pageup ctrl+pagedown ctrl+tab ctrl+space ctrl+plus ctrl+minus ctrl+comma ctrl+dot ctrl+slash ctrl+backslash ctrl+equals ctrl+f1 ctrl+f2 ctrl+f3 ctrl+f5 ctrl+f6 ctrl+f7 ctrl+f8 ctrl+f9 ctrl+f10 ctrl+f11 ctrl+f12 alt+0 alt+1 alt+2 alt+3 alt+4 alt+5 alt+6 alt+7 alt+8 alt+9 alt+left alt+right alt+up alt+down alt+home alt+end alt+pageup alt+pagedown alt+tab alt+esc alt+plus alt+minus alt+comma alt+dot alt+slash alt+backslash alt+equals alt+f1 alt+f3 alt+f5 alt+f6 alt+f7 alt+f8 alt+f9 alt+f10 alt+f11 alt+f12 shift+f1 shift+f2 shift+f3 shift+f4 shift+f5 shift+f6 shift+f7 shift+f8 shift+f9 shift+f10 shift+f11 shift+f12 ctrl+shift+a ctrl+shift+b ctrl+shift+c ctrl+shift+e ctrl+shift+f ctrl+shift+g ctrl+shift+h ctrl+shift+l ctrl+shift+m ctrl+shift+n ctrl+shift+o ctrl+shift+p ctrl+shift+r ctrl+shift+s ctrl+shift+t ctrl+shift+u ctrl+shift+v ctrl+shift+y ctrl+shift+z ctrl+shift+0 ctrl+shift+1 ctrl+shift+2 ctrl+shift+3 ctrl+shift+4 ctrl+shift+5 ctrl+shift+6 ctrl+shift+7 ctrl+shift+8 ctrl+shift+9 ctrl+shift+left ctrl+shift+right ctrl+shift+up ctrl+shift+down ctrl+shift+home ctrl+shift+end ctrl+shift+pageup ctrl+shift+pagedown ctrl+shift+tab ctrl+shift+space ctrl+shift+plus ctrl+shift+minus ctrl+shift+comma ctrl+shift+dot ctrl+shift+slash ctrl+shift+backslash ctrl+shift+equals ctrl+shift+f1 ctrl+shift+f2 ctrl+shift+f3 ctrl+shift+f5 ctrl+shift+f6 ctrl+shift+f7 ctrl+shift+f8 ctrl+shift+f9 ctrl+shift+f10 ctrl+shift+f11 ctrl+shift+f12 alt+shift+0 alt+shift+1 alt+shift+2 alt+shift+3 alt+shift+4 alt+shift+5 alt+shift+6 alt+shift+7 alt+shift+8 alt+shift+9 alt+shift+left alt+shift+right alt+shift+up alt+shift+down alt+shift+home alt+shift+end alt+shift+pageup alt+shift+pagedown alt+shift+tab alt+shift+space alt+shift+esc alt+shift+plus alt+shift+minus alt+shift+comma alt+shift+dot alt+shift+slash alt+shift+backslash alt+shift+equals alt+shift+f1 alt+shift+f2 alt+shift+f3 alt+shift+f4 alt+shift+f5 alt+shift+f6 alt+shift+f7 alt+shift+f8 alt+shift+f9 alt+shift+f10 alt+shift+f11 alt+shift+f12'),
  ('tool', 'npm npx node yarn pnpm bun vite next tsc eslint jest vitest playwright python pip pytest git docker cargo go dotnet php composer java gradle mvn flutter make'),
  ('problem', 'port-busy module-missing command-missing file-missing no-rights version-clash type-error syntax-error not-defined import-style script-missing no-connection timeout merge-conflict not-a-repository test-failed out-of-memory cors variable-missing'),
  ('cure', 'install clean-install free-port make-folder init-git init-project build make-venv generate update-packages change-package-file change-config change-test change-code another-command'),
  ('job', 'shop dashboard game portfolio blog website presentation document table extension bot api script app'),
  ('about', 'colours style language texts pictures contact name people parts'),
  ('how', 'app web')) x (k, w) on conflict do nothing;

-- Is this a lesson? The same question the program asks before anything leaves the computer.
create or replace function learn.known(t text) returns boolean language sql stable set search_path = '' as $$
  with p as (select string_to_array(t, '/') as a), need as (
    select case a[1] when 'way' then array['system','program','want','keys'] when 'open' then array['system','program','how']
                     when 'fix' then array['tool','problem','cure'] when 'ask' then array['job','about'] end as k, a from p)
  select t is not null and k is not null and cardinality(a) = cardinality(k) + 1
     and (select bool_and(exists (select 1 from learn.word w where w.kind = k[i] and w.word = a[i + 1])) from generate_subscripts(k, 1) i) from need
$$;

-- Takes experiences in: [[lesson, mark, good, bad], ...]. Gives back how many it kept.
create or replace function learn.give(l jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; today date := (now() at time zone 'utc')::date;
begin
  if jsonb_typeof(l) is distinct from 'array' or jsonb_array_length(l) > 150 then raise exception 'too much'; end if;
  if (select reltuples from pg_catalog.pg_class where oid = 'learn.seen'::regclass) > 5000000 then raise exception 'full'; end if;
  with x as (select distinct on (e->>0, e->>1) e->>0 as t, e->>1 as m, e->>2 as g, e->>3 as b from jsonb_array_elements(l) e where jsonb_typeof(e) = 'array'),
       y as (select t, m, g::smallint as g, b::smallint as b from x where m ~ '^[A-Za-z0-9_-]{22}$' and g ~ '^(1?[0-9]|20)$' and b ~ '^(1?[0-9]|20)$' and g || b <> '00' and learn.known(t)),
       -- Two thousand computers are more than enough to know whether a lesson is right.
       z as (select y.* from y where exists (select 1 from learn.seen s where s.lesson = y.t and s.mark = y.m) or (select count(*) from learn.seen s where s.lesson = y.t) < 2000)
  insert into learn.seen as s (lesson, mark, good, bad, first, day) select t, m, g, b, today, today from z order by t, m
  on conflict (lesson, mark) do update set good = excluded.good, bad = excluded.bad, day = excluded.day;
  get diagnostics n = row_count; return n;
end $$;

-- Deletes experiences: [[lesson, mark], ...]. Only the computer that sent them knows the marks.
create or replace function learn.forget(l jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if jsonb_typeof(l) is distinct from 'array' or jsonb_array_length(l) > 150 then raise exception 'too much'; end if;
  delete from learn.seen s using jsonb_array_elements(l) e where jsonb_typeof(e) = 'array' and s.lesson = e->>0 and s.mark = e->>1;
  get diagnostics n = row_count; return n;
end $$;

-- What is sure enough for everybody: it worked for enough different computers, not all on one day, and rarely went wrong.
create or replace function learn.sure(people integer default 3, days integer default 2, score integer default 70)
returns table (lesson text, worked integer, percent integer) language sql stable security definer set search_path = '' as $$
  select s.lesson, count(*) filter (where s.good > s.bad)::int, round(100.0 * count(*) filter (where s.good > s.bad) / count(*))::int
  from learn.seen s where s.day > (now() at time zone 'utc')::date - 365 group by s.lesson
  having count(*) filter (where s.good > s.bad) >= greatest(people, 2) and count(distinct s.first) >= days and 100.0 * count(*) filter (where s.good > s.bad) / count(*) >= score
  order by 2 desc, 3 desc, 1 limit 5000
$$;

-- Numbers only. This is all we ever look at.
create or replace function learn.numbers() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('lessons', count(distinct lesson), 'experiences', count(*), 'today', count(*) filter (where first = (now() at time zone 'utc')::date)) from learn.seen
$$;

-- What nobody has confirmed for a year goes.
create or replace function learn.tidy() returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; begin delete from learn.seen where day < (now() at time zone 'utc')::date - 365; get diagnostics n = row_count; return n; end $$;

revoke all on all functions in schema learn from public;
do $$ begin if not exists (select 1 from pg_catalog.pg_roles where rolname = 'jarvis_door') then create role jarvis_door nologin; end if; end $$;
-- Whoever signs in for the server has to step down to this role first.
grant jarvis_door to current_user;
grant usage on schema learn to jarvis_door;
grant execute on function learn.give(jsonb), learn.forget(jsonb), learn.sure(integer, integer, integer), learn.numbers(), learn.tidy() to jarvis_door;
