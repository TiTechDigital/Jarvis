'use strict';
// Writes schema.sql from the same word lists the program uses, so the database itself refuses everything that is not a lesson.
// node schema.js > schema.sql, and the lists for the server: node schema.js words > words.json
const T = require('../app/mind/tongue');
const KEYS = (() => { const l = [...'abcdefghijklmnopqrstuvwxyz0123456789', 'left', 'right', 'up', 'down', 'home', 'end', 'pageup', 'pagedown', 'tab', 'space', 'esc', 'plus', 'minus', 'comma', 'dot', 'slash', 'backslash', 'equals', ...Array.from({ length: 12 }, (_, i) => `f${i + 1}`)], out = []; for (let m = 0; m < 16; m++) for (const k of l) { const t = [...['ctrl', 'alt', 'shift', 'win'].filter((_, i) => m & (1 << i)), k].join('+'); if (T.keysOf(t) === t) out.push(t); } return out; })();
const WORDS = { system: T.SYSTEMS, program: T.NAMES, want: T.WANTS, keys: KEYS, tool: T.TOOLS, problem: T.PROBLEMS, cure: T.CURES, job: T.JOBS, about: T.ABOUT, how: ['app', 'web'] };
const rows = (k, l) => `  ('${k}', '${l.join(' ')}')`;

const SQL = `-- What all Jarvises learned together. Written by schema.js, do not change it by hand. It can be run again at any time.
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
${Object.entries(WORDS).map(([k, l]) => rows(k, l)).join(',\n')}) x (k, w) on conflict do nothing;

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
`;
const LISTS = JSON.stringify(Object.fromEntries(Object.entries(WORDS).map(([k, l]) => [k, l.join(' ')])), null, 1) + '\n';
module.exports = { SQL, KEYS, WORDS, LISTS };
if (require.main === module) process.stdout.write(process.argv[2] === 'words' ? LISTS : SQL);
