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

-- PCP REPORTS: execute a partir desta linha em instalações existentes.
begin;
create schema if not exists pcp_private;
revoke all on schema pcp_private from public, anon, authenticated;
grant usage on schema pcp_private to authenticated;

-- Only administrators can link separate workspaces. Never infer access from
-- a copied project id, a common name, or any client-supplied owner.
create table if not exists pcp_private.report_members (
  member_id uuid references public.pcp_workspaces(user_id) on delete cascade,
  project_id text not null,
  owner_id uuid not null references public.pcp_workspaces(user_id) on delete cascade,
  primary key(member_id, project_id),
  check (owner_id <> member_id)
);
create table if not exists pcp_private.report_issues (
  owner_id uuid references public.pcp_workspaces(user_id) on delete cascade,
  project_id text not null,
  revision integer not null check (revision > 0),
  request_id text not null,
  issued_at timestamptz not null default clock_timestamp(),
  author uuid not null,
  payload jsonb not null,
  primary key(owner_id,project_id,revision),
  unique(owner_id,project_id,request_id)
);
alter table pcp_private.report_members enable row level security;
alter table pcp_private.report_issues enable row level security;
revoke all on pcp_private.report_members, pcp_private.report_issues from public, anon, authenticated;

create or replace function pcp_private.report_access(
  op text, pid text, rid text, body jsonb, num integer
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  own uuid;
  doc pcp_private.report_issues%rowtype;
  next_num integer;
begin
  if actor is null then raise exception 'Autenticação necessária' using errcode='28000'; end if;
  if pid is null or length(pid) not between 1 and 500 then
    raise exception 'Projeto inválido' using errcode='22023';
  end if;
  select m.owner_id into own from pcp_private.report_members m
    where m.member_id=actor and m.project_id=pid for share;
  own := coalesce(own,actor);
  if not exists (select from public.pcp_workspaces w where w.user_id=own
    and w.state->'projects' @> jsonb_build_array(jsonb_build_object('id',pid))) then
    raise exception 'Salve o projeto na nuvem antes de acessar as revisões.' using errcode='42501';
  end if;
  if op='list' then
    return (select coalesce(jsonb_agg(to_jsonb(h) order by h.revision desc),'[]'::jsonb)
      from (select revision, issued_at, author, request_id,
        jsonb_build_object('meta',payload->'meta') as payload
        from pcp_private.report_issues
        where owner_id=own and project_id=pid and (num is null or revision<num)
        order by revision desc limit 50) h);
  elsif op='get' then
    select * into doc from pcp_private.report_issues
      where owner_id=own and project_id=pid and revision=num;
    if not found then raise exception 'Revisão não encontrada'; end if;
  elsif op='issue' then
    if rid is null or rid !~ '^[0-9a-f]{64}$' or body is null
      or jsonb_typeof(body)<>'object' or octet_length(body::text)>26214400 then
      raise exception 'Emissão inválida ou superior a 25 MiB' using errcode='22023';
    end if;
    -- Serialize only issuers of this project. The lock ends at commit/rollback.
    perform pg_advisory_xact_lock(hashtextextended(own::text || ':' || pid,0));
    select * into doc from pcp_private.report_issues
      where owner_id=own and project_id=pid and request_id=rid;
    if found then
      -- Differences are contextual. Always return the original comparison.
      if (doc.payload-'changes') is distinct from (body-'changes') then
        raise exception 'Esta emissão já existe com conteúdo diferente.' using errcode='22023';
      end if;
    else
      select coalesce(max(revision),0)+1 into next_num from pcp_private.report_issues
        where owner_id=own and project_id=pid;
      insert into pcp_private.report_issues(owner_id,project_id,revision,request_id,author,payload)
        values(own,pid,next_num,rid,actor,body) returning * into doc;
    end if;
  else raise exception 'Operação inválida' using errcode='22023';
  end if;
  return to_jsonb(doc)-'owner_id'-'project_id';
end;
$$;
revoke all on function pcp_private.report_access(text,text,text,jsonb,integer) from public,anon;
grant execute on function pcp_private.report_access(text,text,text,jsonb,integer) to authenticated;

create or replace function public.issue_pcp_report(p_project_id text,p_request_id text,p_payload jsonb)
returns jsonb language sql security invoker set search_path = ''
as $$ select pcp_private.report_access('issue',p_project_id,p_request_id,p_payload,null) $$;
create or replace function public.get_pcp_report(p_project_id text,p_revision integer)
returns jsonb language sql security invoker set search_path = ''
as $$ select pcp_private.report_access('get',p_project_id,null,null,p_revision) $$;
create or replace function public.list_pcp_reports(p_project_id text,p_before integer default null)
returns jsonb language sql security invoker set search_path = ''
as $$ select pcp_private.report_access('list',p_project_id,null,null,p_before) $$;
revoke all on function public.issue_pcp_report(text,text,jsonb),public.get_pcp_report(text,integer),
  public.list_pcp_reports(text,integer) from public,anon;
grant execute on function public.issue_pcp_report(text,text,jsonb),public.get_pcp_report(text,integer),
  public.list_pcp_reports(text,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
