-- Histórico das solicitações feitas pelo frontend. Sem headers de autenticação.
create table public.request_history (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  endpoint_url text not null check (length(endpoint_url) <= 4096),
  request_payload jsonb not null,
  response_payload jsonb,
  http_status integer check (http_status between 100 and 599),
  duration_ms integer check (duration_ms >= 0),
  status text not null check (status in ('pending','completed','partial','http_error','invalid_response','connection_error','timeout')),
  primary key (user_id, request_id),
  check (octet_length(request_payload::text) <= 160000),
  check (octet_length(response_payload::text) <= 160000)
);
create index request_history_owner_date_idx on public.request_history (user_id, created_at desc, request_id desc);
alter table public.request_history enable row level security;
revoke all on public.request_history from public, anon, authenticated;
grant select, insert, update on public.request_history to authenticated;
create policy request_history_select_own on public.request_history for select to authenticated using ((select auth.uid()) = user_id);
create policy request_history_insert_own on public.request_history for insert to authenticated with check ((select auth.uid()) = user_id);
create policy request_history_update_own on public.request_history for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
