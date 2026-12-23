-- Atualização não destrutiva: somente os pedidos da Big Lanches.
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
