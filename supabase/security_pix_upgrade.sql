-- Big Lanches 2.5.0. Preserva pedidos anteriores e todas as tabelas de outras lojas.
begin;
-- Sessões revogáveis; só hashes dos tokens são persistidos.
create table if not exists public.big_lanches_admin_sessions (
 token_hash text primary key check (char_length(token_hash)=64),
 expires_at timestamptz not null
);
alter table public.big_lanches_admin_sessions enable row level security;
revoke all on public.big_lanches_admin_sessions from public,anon,authenticated;
grant select,insert,delete on public.big_lanches_admin_sessions to service_role;
create index if not exists big_lanches_admin_sessions_expiry_idx on public.big_lanches_admin_sessions(expires_at);
alter table public.big_lanches_orders add column if not exists pix_expires_at timestamptz;
alter table public.big_lanches_orders add column if not exists pix_expired_at timestamptz;
create index if not exists big_lanches_pix_expiry_idx
on public.big_lanches_orders (pix_expires_at)
where payment='Pix' and pix_paid_at is null and status not in ('cancelado','finalizado');

-- A operação é atômica e usa o relógio do banco. Somente o servidor pode executá-la.
create or replace function public.big_lanches_expire_pix(p_ids uuid[] default null)
returns integer language plpgsql security invoker set search_path='' as $$
declare affected integer;
begin
 update public.big_lanches_orders
 set status='cancelado', pix_expired_at=now(), updated_at=now()
 where payment='Pix' and pix_paid_at is null
   and status not in ('cancelado','finalizado')
   and pix_expires_at is not null and pix_expires_at<=now()
   and (p_ids is null or id=any(p_ids));
 get diagnostics affected = row_count;
 return affected;
end;
$$;
revoke all on function public.big_lanches_expire_pix(uuid[]) from public, anon, authenticated;
grant execute on function public.big_lanches_expire_pix(uuid[]) to service_role;
-- Barreira adicional contra confirmação/preparo em corrida com o vencimento.
create or replace function public.big_lanches_enforce_pix_deadline()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.payment='Pix' and old.pix_paid_at is null and old.pix_expires_at is not null
    and old.pix_expires_at<=clock_timestamp() and new.status not in ('cancelado') then
   raise exception using errcode='P0001', message='Pedido Pix expirado';
 end if;
 return new;
end;
$$;
revoke all on function public.big_lanches_enforce_pix_deadline() from public, anon, authenticated;
drop trigger if exists big_lanches_enforce_pix_deadline on public.big_lanches_orders;
create trigger big_lanches_enforce_pix_deadline before update on public.big_lanches_orders
for each row execute function public.big_lanches_enforce_pix_deadline();
alter table public.big_lanches_orders enable row level security;
alter table public.big_lanches_rate_limits enable row level security;
revoke all on public.big_lanches_orders,public.big_lanches_rate_limits from public,anon,authenticated;
commit;
