-- Contingut del blog i límit d'intents de login.
-- Els permisos són explícits perquè no depenguin dels valors per defecte del projecte.

create table public.posts (
  id         text primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  title      text not null check (char_length(title) between 1 and 120),
  date       date not null,
  tags       text[] not null default '{}' check (cardinality(tags) <= 10),
  summary    text not null default '' check (char_length(summary) <= 240),
  content    text not null default '' check (char_length(content) <= 100000),
  status     text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index posts_status_date_idx on public.posts (status, date desc);

create table public.pages (
  slug       text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  title      text not null check (char_length(title) between 1 and 120),
  content    text not null default '' check (char_length(content) <= 100000),
  updated_at timestamptz not null default now()
);

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.set_updated_at() from public, anon, authenticated;

create trigger posts_updated_at before update on public.posts
  for each row execute function public.set_updated_at();
create trigger pages_updated_at before update on public.pages
  for each row execute function public.set_updated_at();

-- ---------- Permisos i RLS ----------

revoke all on public.posts, public.pages from public, anon, authenticated;
grant select on public.posts, public.pages to anon, authenticated;
grant insert, update, delete on public.posts to authenticated;
grant update on public.pages to authenticated;

alter table public.posts enable row level security;
alter table public.pages enable row level security;

-- L'administrador és qui té app_metadata.role = 'admin'. L'usuari no pot editar app_metadata.
create policy "Lectura pública de publicades" on public.posts
  for select to anon using (status = 'published');

create policy "Lectura de publicades o administrador" on public.posts
  for select to authenticated
  using (status = 'published' or (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "L'administrador crea" on public.posts
  for insert to authenticated
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "L'administrador edita" on public.posts
  for update to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "L'administrador esborra" on public.posts
  for delete to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create policy "Lectura pública de pàgines" on public.pages
  for select to anon, authenticated using (true);

create policy "L'administrador edita pàgines" on public.pages
  for update to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- ---------- Límit d'intents de login ----------
-- Només hi accedeix el servidor (service_role). RLS sense polítiques: ningú més hi veu res.

create table public.login_attempts (
  client       text primary key,
  attempts     integer not null default 1,
  window_start timestamptz not null default now()
);

alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from public, anon, authenticated;
grant select, insert, update, delete on public.login_attempts to service_role;

-- 10 intents per client cada 15 minuts. L'upsert és atòmic: no es pot esquivar en paral·lel.
create function public.consume_login_attempt(p_client text) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_attempts integer;
begin
  delete from public.login_attempts
   where window_start < now() - interval '1 day' and client <> p_client;

  insert into public.login_attempts as a (client) values (p_client)
  on conflict (client) do update set
    attempts     = case when a.window_start < now() - interval '15 minutes' then 1 else a.attempts + 1 end,
    window_start = case when a.window_start < now() - interval '15 minutes' then now() else a.window_start end
  returning a.attempts into v_attempts;

  return v_attempts <= 10;
end;
$$;

create function public.reset_login_attempts(p_client text) returns void
language sql security invoker set search_path = '' as $$
  delete from public.login_attempts where client = p_client;
$$;

revoke execute on function public.consume_login_attempt(text), public.reset_login_attempts(text)
  from public, anon, authenticated;
grant execute on function public.consume_login_attempt(text), public.reset_login_attempts(text)
  to service_role;
