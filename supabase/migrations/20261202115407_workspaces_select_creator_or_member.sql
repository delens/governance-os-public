-- INSERT ... RETURNING applies SELECT policies before the AFTER trigger
-- that adds the owner membership, so createWorkspace().select() was rejected
-- with "new row violates row-level security policy". Allow the creator to
-- read their own row so the first save works; members still use membership.

drop policy if exists "workspaces_select_member" on public.workspaces;

create policy "workspaces_select_member"
  on public.workspaces for select
  to authenticated
  using (
    (select auth.uid()) = created_by
    or private.is_workspace_member(id)
  );
