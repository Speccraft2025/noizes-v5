revoke all on table public.waitlist_archive from anon, authenticated;

drop policy if exists "No direct access to waitlist archive" on public.waitlist_archive;
create policy "No direct access to waitlist archive"
  on public.waitlist_archive for all to public
  using (false) with check (false);
