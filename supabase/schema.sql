create table public.pcp_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null,
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  constraint pcp_state_object check (
    jsonb_typeof(state) = 'object' and
    state ? 'sheets' and jsonb_typeof(state -> 'sheets') = 'array' and
    jsonb_array_length(state -> 'sheets') between 1 and 1000 and
    octet_length(state::text) <= 26214400
  )
);
comment on table public.pcp_workspaces is 'Estado completo do PCP PRO por usuário: planilhas, atividades, recursos, materiais, apontamentos, fotos e histórico. Controle otimista de versão.';
alter table public.pcp_workspaces enable row level security;
create policy pcp_read_own on public.pcp_workspaces for select to authenticated
  using ((select auth.uid()) = user_id);
create policy pcp_insert_own on public.pcp_workspaces for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy pcp_update_own on public.pcp_workspaces for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.pcp_workspaces from anon, authenticated;
grant select, insert, update on public.pcp_workspaces to authenticated;

create function public.save_pcp_workspace(p_expected_version bigint, p_state jsonb)
returns table(version bigint, updated_at timestamptz)
language plpgsql security invoker set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Autenticação necessária' using errcode = '28000'; end if;
  if p_expected_version is null or p_expected_version < 0 then
    raise exception 'Versão inválida' using errcode = '22023';
  end if;
  if p_expected_version = 0 then
    return query
      insert into public.pcp_workspaces(user_id, state)
      values(v_user, p_state)
      on conflict(user_id) do nothing
      returning pcp_workspaces.version, pcp_workspaces.updated_at;
  else
    return query
      update public.pcp_workspaces w set
        state = p_state, version = w.version + 1, updated_at = clock_timestamp()
      where w.user_id = v_user and w.version = p_expected_version
      returning w.version, w.updated_at;
  end if;
  if not found then
    raise exception 'Há alterações mais recentes na nuvem. Carregue a versão online antes de salvar.' using errcode = '40001';
  end if;
end;
$$;
revoke all on function public.save_pcp_workspace(bigint,jsonb) from public, anon;
grant execute on function public.save_pcp_workspace(bigint,jsonb) to authenticated;

create view public.pcp_programacoes with (security_invoker = true) as
select w.user_id, w.version, w.updated_at,
  s ->> 'id' as programacao_id, s ->> 'name' as nome, s as dados
from public.pcp_workspaces w cross join lateral jsonb_array_elements(w.state -> 'sheets') s;
create view public.pcp_atividades with (security_invoker = true) as
select p.user_id, p.programacao_id, p.nome as programacao,
  t ->> 'id' as atividade_id, t ->> 'atividade' as atividade,
  t ->> 'disciplina' as disciplina, t ->> 'frente' as frente, t as dados
from public.pcp_programacoes p cross join lateral jsonb_array_elements(coalesce(p.dados -> 'tasks', '[]'::jsonb)) t;
create view public.pcp_recursos with (security_invoker = true) as
select p.user_id, p.programacao_id, r ->> 'id' as recurso_id,
  r ->> 'name' as nome, r as dados
from public.pcp_programacoes p cross join lateral jsonb_array_elements(coalesce(p.dados -> 'resourcePool', '[]'::jsonb)) r;
revoke all on public.pcp_programacoes, public.pcp_atividades, public.pcp_recursos from anon, authenticated;
grant select on public.pcp_programacoes, public.pcp_atividades, public.pcp_recursos to authenticated;
