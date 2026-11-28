-- Keep the minimum: the account email lives only in Supabase Auth; profiles holds no copy of it.
alter table public.profiles drop column if exists email;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

comment on table public.profiles is 'One row per signed-in user: id, optional display_name chosen in the app, plan, stripe_customer_id, timestamps. No email or provider profile data is copied here.';
