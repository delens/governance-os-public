-- Waitlist for Pro, used until a test-mode payment link is connected.

create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  source text not null default 'pro',
  created_at timestamptz not null default now(),
  constraint waitlist_email_key unique (email)
);

alter table public.waitlist enable row level security;

create policy "waitlist_no_direct_select"
  on public.waitlist for select
  to anon, authenticated
  using (false);

create policy "waitlist_no_direct_insert"
  on public.waitlist for insert
  to anon, authenticated
  with check (false);

create policy "waitlist_no_direct_update"
  on public.waitlist for update
  to anon, authenticated
  using (false)
  with check (false);

create policy "waitlist_no_direct_delete"
  on public.waitlist for delete
  to anon, authenticated
  using (false);

revoke all on table public.waitlist from anon, authenticated, public;

create or replace function public.join_waitlist(p_email text, p_source text default 'pro')
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_email is null or char_length(p_email) > 320 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'a valid email is required';
  end if;
  insert into public.waitlist (email, source)
  values (lower(trim(p_email)), coalesce(nullif(trim(p_source), ''), 'pro'))
  on conflict (email) do nothing;
  return true;
end;
$$;

revoke all on function public.join_waitlist(text, text) from public;
grant execute on function public.join_waitlist(text, text) to anon, authenticated;

comment on table public.waitlist is 'Emails collected when Pro checkout is not yet connected.';
comment on function public.join_waitlist(text, text) is 'Intentional public RPC: join the Pro waitlist with an email. Does not list other rows.';
