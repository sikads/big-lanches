-- Somente objetos da Big Lanches; não altera tabelas de outros restaurantes.
create table if not exists public.big_lanches_orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  request_id uuid not null unique,
  request_hash text not null,
  customer_name text not null check (char_length(customer_name) between 2 and 100),
  phone text not null check (char_length(phone) between 10 and 13),
  mode text not null check (mode in ('Retirada','Entrega')),
  address text not null default '',
  payment text not null check (payment in ('Pix','Dinheiro','Cartão','Confirmar com a loja')),
  notes text not null default '',
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  subtotal int not null check (subtotal > 0),
  delivery_fee int generated always as (case when mode='Entrega' then 100 else 0 end) stored,
  total int generated always as (subtotal+case when mode='Entrega' then 100 else 0 end) stored,
  status text not null default 'novo' check (status in ('novo','confirmado','preparando','pronto','em_entrega','finalizado','cancelado') and (status <> 'em_entrega' or mode = 'Entrega')),
  print_state text not null default 'pending' check (print_state in ('pending','printing','printed','error')),
  print_token uuid,
  print_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists big_lanches_orders_created_idx on public.big_lanches_orders (created_at desc);
create index if not exists big_lanches_orders_active_idx on public.big_lanches_orders (status, created_at);
create index if not exists big_lanches_orders_print_idx on public.big_lanches_orders (created_at) where print_state = 'pending' and status in ('confirmado','preparando','pronto','em_entrega');

create table if not exists public.big_lanches_rate_limits (
  bucket text primary key,
  hits int not null,
  window_started_at timestamptz not null default now()
);

alter table public.big_lanches_orders enable row level security;
alter table public.big_lanches_rate_limits enable row level security;
revoke all on public.big_lanches_orders, public.big_lanches_rate_limits from anon, authenticated, public;
grant select, insert, update on public.big_lanches_orders to service_role;
grant select, insert, update, delete on public.big_lanches_rate_limits to service_role;
grant usage, select on sequence public.big_lanches_orders_number_seq to service_role;

-- Contador persistente: funciona mesmo em várias instâncias serverless.
create or replace function public.big_lanches_rate_limit(p_bucket text, p_limit int, p_seconds int)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  insert into public.big_lanches_rate_limits as b(bucket,hits,window_started_at)
  values (p_bucket,1,now())
  on conflict(bucket) do update set
    hits = case when b.window_started_at < now() - make_interval(secs=>p_seconds) then 1 else b.hits+1 end,
    window_started_at = case when b.window_started_at < now() - make_interval(secs=>p_seconds) then now() else b.window_started_at end
  returning hits into n;
  if random() < 0.01 then delete from public.big_lanches_rate_limits where window_started_at < now() - interval '2 days'; end if;
  return n <= p_limit;
end;
$$;
revoke all on function public.big_lanches_rate_limit(text,int,int) from public, anon, authenticated;
grant execute on function public.big_lanches_rate_limit(text,int,int) to service_role;

-- Reserva atômica da comanda: duas estações não recebem o mesmo pedido.
-- Um pedido precisa estar confirmado para entrar na fila de impressão.
create or replace function public.big_lanches_claim_print()
returns setof public.big_lanches_orders language sql security invoker set search_path = '' as $$
  with candidate as (
    select id from public.big_lanches_orders
    where print_state = 'pending' and status in ('confirmado','preparando','pronto','em_entrega')
    order by created_at limit 1 for update skip locked
  )
  update public.big_lanches_orders o
  set print_state='printing', print_token=gen_random_uuid(), print_updated_at=now()
  from candidate c where o.id=c.id returning o.*;
$$;
revoke all on function public.big_lanches_claim_print() from public, anon, authenticated;
grant execute on function public.big_lanches_claim_print() to service_role;

-- Atualização segura para instalações anteriores.
alter table public.big_lanches_orders add column if not exists delivery_fee int generated always as (case when mode='Entrega' then 100 else 0 end) stored;
alter table public.big_lanches_orders add column if not exists total int generated always as (subtotal+case when mode='Entrega' then 100 else 0 end) stored;

-- Pix estático: código e referência fixados ao criar o pedido. Confirmação manual.
alter table public.big_lanches_orders add column if not exists pix_payload text;
alter table public.big_lanches_orders add column if not exists pix_txid text;
alter table public.big_lanches_orders add column if not exists pix_paid_at timestamptz;
alter table public.big_lanches_orders add column if not exists cash_given integer check (cash_given is null or (payment='Dinheiro' and cash_given>=total and cash_given<=1000000));

-- Mantém o horário de encerramento. Vendas antigas usam updated_at como aproximação.
alter table public.big_lanches_orders add column if not exists finalized_at timestamptz;
create index if not exists big_lanches_sales_date_idx on public.big_lanches_orders (finalized_at) where status='finalizado';
create or replace function public.big_lanches_sales_summary()
returns table(today_count bigint,today_total bigint,week_count bigint,week_total bigint)
language sql stable security invoker set search_path='' as $$
 with dates as (
   select date_trunc('day', now() at time zone 'America/Sao_Paulo') as today
 ), sales as (
   select o.total, coalesce(o.finalized_at,o.updated_at) at time zone 'America/Sao_Paulo' as sold_at
   from public.big_lanches_orders o where o.status='finalizado'
 )
 select
  count(*) filter(where sold_at>=today and sold_at<today+interval '1 day'),
  coalesce(sum(total) filter(where sold_at>=today and sold_at<today+interval '1 day'),0)::bigint,
  count(*) filter(where sold_at>=today-interval '6 days' and sold_at<today+interval '1 day'),
  coalesce(sum(total) filter(where sold_at>=today-interval '6 days' and sold_at<today+interval '1 day'),0)::bigint
 from sales cross join dates
$$;
revoke all on function public.big_lanches_sales_summary() from public,anon,authenticated;
grant execute on function public.big_lanches_sales_summary() to service_role;

-- Para bancos existentes, aplique também supabase/entrega_upgrade.sql.

-- Para a versão 2.5, execute também supabase/security_pix_upgrade.sql.
