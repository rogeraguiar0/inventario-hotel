-- Rode uma vez no SQL Editor do Supabase (projeto novo).
create table public.colaboradores (
  id uuid primary key references auth.users(id),
  nome text not null check (length(trim(nome)) > 0),
  ativo boolean not null default true
);

create table public.itens (
  id bigint generated always as identity primary key,
  setor text not null check (setor in ('balcao','loja','maleiro','lounge','governanca')),
  nome text not null check (length(trim(nome)) between 1 and 80),
  ativo boolean not null default true
);
create unique index itens_setor_nome on public.itens (setor, lower(trim(nome)));

create table public.inventarios (
  id uuid primary key,               -- gerado no app: evita salvar duas vezes
  colaborador_id uuid not null references public.colaboradores(id),
  data_plantao date not null,
  criado_em timestamptz not null default now()
);

create table public.lancamentos (
  id bigint generated always as identity primary key,
  inventario_id uuid not null references public.inventarios(id) on delete cascade,
  item_id bigint not null references public.itens(id),
  quantidade integer not null check (quantidade between 0 and 100000),
  validade date,
  unique nulls not distinct (inventario_id, item_id, validade)
);

-- Só colaborador cadastrado e ativo acessa qualquer coisa.
create function public.eh_colaborador() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.colaboradores where id = auth.uid() and ativo) $$;

-- Única forma de gravar um inventário: tudo ou nada; autor e data vêm do servidor.
create function public.salvar_inventario(p_id uuid, p_linhas jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_colaborador() then
    raise exception 'Usuário sem permissão';
  end if;
  if jsonb_typeof(p_linhas) is distinct from 'array' or jsonb_array_length(p_linhas) = 0 then
    raise exception 'Inventário vazio';
  end if;

  -- Plantão 19h-07h: até o meio-dia ainda conta como o dia anterior.
  insert into public.inventarios (id, colaborador_id, data_plantao)
  values (p_id, auth.uid(), ((now() at time zone 'America/Sao_Paulo') - interval '12 hours')::date)
  on conflict (id) do nothing;
  if not found then return; end if;  -- reenvio do mesmo inventário

  insert into public.lancamentos (inventario_id, item_id, quantidade, validade)
  select p_id, l.item_id, l.quantidade, l.validade
  from jsonb_to_recordset(p_linhas) as l(item_id bigint, quantidade integer, validade date);
end $$;

alter table public.colaboradores enable row level security;
alter table public.itens         enable row level security;
alter table public.inventarios   enable row level security;
alter table public.lancamentos   enable row level security;

create policy ler on public.colaboradores for select to authenticated using (public.eh_colaborador());
create policy ler on public.itens         for select to authenticated using (public.eh_colaborador());
create policy ler on public.inventarios   for select to authenticated using (public.eh_colaborador());
create policy ler on public.lancamentos   for select to authenticated using (public.eh_colaborador());
create policy incluir on public.itens for insert to authenticated with check (public.eh_colaborador() and ativo);

revoke all on public.colaboradores, public.itens, public.inventarios, public.lancamentos from anon, authenticated;
grant select on public.colaboradores, public.itens, public.inventarios, public.lancamentos to authenticated;
grant insert (setor, nome) on public.itens to authenticated;

revoke execute on function public.salvar_inventario(uuid, jsonb), public.eh_colaborador() from public, anon;
grant execute on function public.salvar_inventario(uuid, jsonb), public.eh_colaborador() to authenticated;
