begin;

create table public.form_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  config jsonb not null default '{"version":1,"webhook_url":"","fields":[]}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint form_settings_config_object check (
    jsonb_typeof(config) = 'object'
    and config ?& array['version', 'webhook_url', 'fields']
    and config ->> 'version' = '1'
    and jsonb_typeof(config -> 'webhook_url') = 'string'
    and jsonb_typeof(config -> 'fields') = 'array'
    and jsonb_array_length(config -> 'fields') <= 20
  )
);

alter table public.form_settings enable row level security;

revoke all on public.form_settings from public, anon, authenticated;
grant select, insert, update on public.form_settings to authenticated;

create policy "participants_read_own_form"
  on public.form_settings for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "participants_create_own_form"
  on public.form_settings for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "participants_update_own_form"
  on public.form_settings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

commit;
