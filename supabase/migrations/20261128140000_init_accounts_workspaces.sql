-- Accounts, workspaces and anonymous diagnostic results for Governance OS.
-- Helper functions live in the private schema so they are not exposed through the Data API.

create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon, authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  plan text not null default 'free' check (plan in ('free', 'pro', 'team')),
  stripe_customer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_stripe_customer_id_key unique (stripe_customer_id)
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  schema_version text not null check (char_length(schema_version) between 1 and 40),
  model jsonb not null check (jsonb_typeof(model) = 'object'),
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table public.diagnostics (
  id uuid primary key default gen_random_uuid(),
  share_id text not null,
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  notes jsonb not null default '{}'::jsonb,
  confidence jsonb not null default '{}'::jsonb,
  email text,
  created_at timestamptz not null default now(),
  constraint diagnostics_share_id_key unique (share_id)
);

create index workspace_members_user_id_idx on public.workspace_members (user_id);
create index workspaces_created_by_idx on public.workspaces (created_by);

create or replace function private.new_share_id()
returns text
language sql
volatile
set search_path = public, extensions
as $$
  select rtrim(replace(replace(encode(extensions.gen_random_bytes(12), 'base64'), '+', '-'), '/', '_'), '=');
$$;

create or replace function private.diagnostics_set_share_id()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.share_id is null or new.share_id = '' then
    new.share_id := private.new_share_id();
  end if;
  return new;
end;
$$;

create trigger diagnostics_share_id
  before insert on public.diagnostics
  for each row execute function private.diagnostics_set_share_id();

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create trigger workspaces_updated_at
  before update on public.workspaces
  for each row execute function private.set_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    nullif(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.add_workspace_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

create trigger on_workspace_created
  after insert on public.workspaces
  for each row execute function private.add_workspace_owner();

create or replace function private.is_workspace_member(_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = _workspace_id
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.workspace_role(_workspace_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role
  from public.workspace_members m
  where m.workspace_id = _workspace_id
    and m.user_id = (select auth.uid())
$$;

create or replace function private.protect_profile_billing()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('postgres', 'service_role', 'supabase_admin') then
    new.plan := old.plan;
    new.stripe_customer_id := old.stripe_customer_id;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_billing
  before update on public.profiles
  for each row execute function private.protect_profile_billing();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.diagnostics enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "workspaces_select_member"
  on public.workspaces for select
  to authenticated
  using (private.is_workspace_member(id));

create policy "workspaces_insert_own"
  on public.workspaces for insert
  to authenticated
  with check ((select auth.uid()) = created_by);

create policy "workspaces_update_editor"
  on public.workspaces for update
  to authenticated
  using (private.workspace_role(id) in ('owner', 'editor'))
  with check (
    private.workspace_role(id) in ('owner', 'editor')
    and created_by = workspaces.created_by
  );

create policy "workspaces_delete_owner"
  on public.workspaces for delete
  to authenticated
  using (private.workspace_role(id) = 'owner');

create policy "members_select"
  on public.workspace_members for select
  to authenticated
  using (private.is_workspace_member(workspace_id));

create policy "members_insert_owner"
  on public.workspace_members for insert
  to authenticated
  with check (private.workspace_role(workspace_id) = 'owner');

create policy "members_update_owner"
  on public.workspace_members for update
  to authenticated
  using (private.workspace_role(workspace_id) = 'owner')
  with check (private.workspace_role(workspace_id) = 'owner');

create policy "members_delete_owner"
  on public.workspace_members for delete
  to authenticated
  using (private.workspace_role(workspace_id) = 'owner');

create policy "diagnostics_no_direct_select"
  on public.diagnostics for select
  to anon, authenticated
  using (false);

create policy "diagnostics_no_direct_insert"
  on public.diagnostics for insert
  to anon, authenticated
  with check (false);

create policy "diagnostics_no_direct_update"
  on public.diagnostics for update
  to anon, authenticated
  using (false)
  with check (false);

create policy "diagnostics_no_direct_delete"
  on public.diagnostics for delete
  to anon, authenticated
  using (false);

create or replace function public.submit_diagnostic(
  p_answers jsonb,
  p_notes jsonb default '{}'::jsonb,
  p_confidence jsonb default '{}'::jsonb,
  p_email text default null
)
returns table (share_id text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_share text;
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'answers required';
  end if;
  if p_email is not null and char_length(p_email) > 320 then
    raise exception 'email too long';
  end if;
  insert into public.diagnostics (answers, notes, confidence, email)
  values (
    p_answers,
    coalesce(p_notes, '{}'::jsonb),
    coalesce(p_confidence, '{}'::jsonb),
    nullif(trim(p_email), '')
  )
  returning diagnostics.share_id into v_share;
  return query select v_share;
end;
$$;

create or replace function public.get_diagnostic(p_share_id text)
returns table (
  share_id text,
  answers jsonb,
  notes jsonb,
  confidence jsonb,
  created_at timestamptz,
  has_email boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select d.share_id, d.answers, d.notes, d.confidence, d.created_at, (d.email is not null) as has_email
  from public.diagnostics d
  where d.share_id = p_share_id
$$;

create or replace function public.attach_diagnostic_email(p_share_id text, p_email text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_email is null or char_length(p_email) > 320 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'a valid email is required';
  end if;
  update public.diagnostics
     set email = trim(p_email)
   where share_id = p_share_id
     and email is null;
  return found;
end;
$$;

revoke all on function public.submit_diagnostic(jsonb, jsonb, jsonb, text) from public;
revoke all on function public.get_diagnostic(text) from public;
revoke all on function public.attach_diagnostic_email(text, text) from public;
grant execute on function public.submit_diagnostic(jsonb, jsonb, jsonb, text) to anon, authenticated;
grant execute on function public.get_diagnostic(text) to anon, authenticated;
grant execute on function public.attach_diagnostic_email(text, text) to anon, authenticated;

revoke all on table public.profiles from anon, public;
revoke all on table public.workspaces from anon, public;
revoke all on table public.workspace_members from anon, public;
revoke all on table public.diagnostics from anon, authenticated, public;

grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.workspaces to authenticated;
grant select, insert, update, delete on table public.workspace_members to authenticated;

comment on table public.profiles is 'One row per signed-in user. plan is set by the billing webhook, not by the client.';
comment on table public.workspaces is 'A workspace holds one operating-model document (jsonb) and its schema version.';
comment on table public.workspace_members is 'owner / editor / viewer membership. Team invites come later.';
comment on table public.diagnostics is 'Anonymous quick-diagnostic results, addressed only by unguessable share_id.';
comment on function public.submit_diagnostic(jsonb, jsonb, jsonb, text) is
  'Intentional public RPC: anonymous visitors can save a quick diagnostic. Does not expose other rows.';
comment on function public.get_diagnostic(text) is
  'Intentional public RPC: fetch one result by unguessable share_id. Email is not returned.';
comment on function public.attach_diagnostic_email(text, text) is
  'Intentional public RPC: attach an email once, by share_id, after the visitor consents.';
