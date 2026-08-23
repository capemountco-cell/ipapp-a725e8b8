-- Settings the operator controls, read by every visitor.
--
-- ONE ROW PER SETTING, and the value is jsonb so a later setting can be
-- something other than a boolean without another migration.
--
-- PUBLIC READ, NO WRITE POLICY AT ALL — the same shape `prop_design_index`
-- uses. A visitor has to be able to read whether the coverage note is on,
-- because the footer renders it on every page with the publishable key. Nobody
-- may write: an anon key that could set a row here could change what the site
-- says about its own coverage, which is precisely the claim this product is
-- built to be trusted on. Writes arrive from a server function holding the
-- service-role key, which bypasses row level security, and from nothing else.

create table if not exists public.prop_site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.prop_site_settings enable row level security;

drop policy if exists prop_site_settings_read on public.prop_site_settings;
create policy prop_site_settings_read
  on public.prop_site_settings
  for select
  to anon, authenticated
  using (true);

-- Deliberately absent: any insert, update or delete policy.

-- The shipped default is OFF, and that loses no disclosure: the footer already
-- carries prop's standing coverage statement and the "nothing here is legal
-- advice" line on every screen. What this toggles is the DETAILED note, which
-- was rendered inline a second time on the landing and on /saved.
insert into public.prop_site_settings (key, value)
values ('coverage_note_in_footer', 'false'::jsonb)
on conflict (key) do nothing;
