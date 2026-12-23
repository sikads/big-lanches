-- Amplia apenas o fluxo de pedidos da Big Lanches. Não apaga nem altera pedidos.
-- Pode ser executado novamente e é compatível com a versão anterior do site.
begin;
alter table public.big_lanches_orders
  drop constraint if exists big_lanches_orders_status_check,
  add constraint big_lanches_orders_status_check check (
    status in ('novo','confirmado','preparando','pronto','em_entrega','finalizado','cancelado')
    and (status <> 'em_entrega' or mode = 'Entrega')
  );

-- Comandas ainda pendentes continuam na fila mesmo após despacho.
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

drop index if exists public.big_lanches_orders_print_idx;
create index big_lanches_orders_print_idx on public.big_lanches_orders (created_at)
  where print_state = 'pending' and status in ('confirmado','preparando','pronto','em_entrega');
commit;
