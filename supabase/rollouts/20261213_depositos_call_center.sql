-- Standalone rollout for the existing INUNDE call-center project. No legacy DDL.
begin;
create table public.ops_units (id uuid primary key default gen_random_uuid(), label text not null unique);
create table public.ops_members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 tenant_id uuid not null references public.ops_units,
 role text not null check (role in ('admin','ceo','operations','call_center','finance','auditor')),
 active boolean not null default true
);
alter table public.ops_units enable row level security;
alter table public.ops_members enable row level security;
revoke all on public.ops_units,public.ops_members from public,anon,authenticated;
grant select (user_id,role,active) on public.ops_members to authenticated;
create policy ops_own_membership on public.ops_members for select to authenticated using(user_id=auth.uid() and active);
grant select,insert,update on public.ops_units,public.ops_members to service_role;
-- INUNDE Ops: lançamento pelo call center e confirmação por pessoa distinta.
create table public.ops_choices (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.ops_units,
 kind text not null check (kind in ('partner','pickup','place','zone','rider')),
 label text not null check (length(btrim(label)) between 1 and 100),
 fee integer check (fee is null or (fee between 0 and 2000000 and kind='zone')),
 active boolean not null default true
);
alter table public.ops_choices add unique(id,tenant_id);
create unique index ops_choices_name on public.ops_choices(tenant_id,kind,lower(btrim(label)));
create table public.ops_rider_contacts (
 choice_id uuid primary key, tenant_id uuid not null references public.ops_units,
 phone text not null check (phone ~ '^[+]245[0-9]{9}$'),
 foreign key(choice_id,tenant_id) references public.ops_choices(id,tenant_id) on delete cascade
);
create table public.ops_deposit_orders (
 id uuid primary key default gen_random_uuid(), tenant_id uuid not null references public.ops_units,
 service text check(service in ('icomida','ientrega','iloja')),
 channel text check(channel in ('app','fora_app')),
 settlement text check(settlement in ('rider_om','no_rider_deposit')),
 day date not null, partner text not null, pickup text, place text not null, zone text, rider text not null,
 delivery_fee integer not null check(delivery_fee between 0 and 2000000),
 base integer check(base between 1 and 2000000), om_fee integer,
 expected integer generated always as (base+om_fee) stored,
 transfer_fee integer generated always as (case when base+om_fee between 500 and 1500000 then 50 end) stored,
 sender_cost integer generated always as (case when base+om_fee between 500 and 1500000 then base+om_fee+50 end) stored,
 recorded_by uuid, created_at timestamptz not null default now(),
 history_key text, unique(tenant_id,history_key),
 check ((history_key is null and service is not null and channel is not null and zone is not null
   and recorded_by is not null and settlement is not null
   and ((settlement='rider_om' and base is not null and om_fee is not null)
    or (settlement='no_rider_deposit' and base is null and om_fee is null)))
   or (history_key is not null and base is null and om_fee is null))
);
create index ops_deposit_day on public.ops_deposit_orders(tenant_id,day,id);
create table public.ops_deposit_events (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.ops_deposit_orders,
 amount integer not null check(amount between 0 and 2011200),
 reference text, recorded_by uuid not null,
 created_at timestamptz not null default now(),
 check ((amount=0 and reference is null) or (amount>0 and reference is not null and length(reference) between 2 and 100)),
 tenant_id uuid not null references public.ops_units
);
create index ops_deposit_events_order on public.ops_deposit_events(order_id);
create unique index ops_deposit_ref on public.ops_deposit_events(tenant_id,reference) where reference is not null;

create function public.ops_deposit_tenant(roles text[]) returns uuid language sql stable
security definer set search_path = '' as $$
 select tenant_id from public.ops_members where user_id=auth.uid() and active and role=any(roles)
$$;
alter table public.ops_rider_contacts enable row level security;
revoke all on public.ops_rider_contacts from public,anon,authenticated;
grant select on public.ops_rider_contacts to authenticated;
grant select,insert,update on public.ops_rider_contacts to service_role;
create policy ops_contacts_staff on public.ops_rider_contacts for select to authenticated using
 (tenant_id=public.ops_deposit_tenant(array['admin','ceo','call_center','operations']));
alter table public.ops_choices enable row level security;
alter table public.ops_deposit_orders enable row level security;
alter table public.ops_deposit_events enable row level security;
revoke all on public.ops_choices,public.ops_deposit_orders,public.ops_deposit_events from public,anon,authenticated;
grant select on public.ops_choices,public.ops_deposit_orders to authenticated;
grant select(order_id,amount) on public.ops_deposit_events to authenticated;
grant select,insert,update on public.ops_choices,public.ops_deposit_orders,public.ops_deposit_events to service_role;
create policy ops_choices_read on public.ops_choices for select to authenticated using
 (tenant_id=public.ops_deposit_tenant(array['admin','ceo','finance','call_center','operations','auditor']));
create policy ops_orders_read on public.ops_deposit_orders for select to authenticated using
 (tenant_id=public.ops_deposit_tenant(array['admin','ceo','finance','call_center','operations','auditor']));
create policy ops_events_read on public.ops_deposit_events for select to authenticated using
 (tenant_id=public.ops_deposit_tenant(array['admin','ceo','finance','call_center','operations','auditor']));

create function public.ops_save_choice(p_kind text,p_label text,p_fee integer,p_active boolean,p_phone text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare tid uuid; out_id uuid;
begin
 tid:=public.ops_deposit_tenant(case when p_kind in ('rider','zone')
  then array['admin','ceo','operations'] else array['admin','ceo','operations','call_center'] end);
 if tid is null then raise exception 'Acesso insuficiente.'; end if;
 if p_phone is not null and (p_kind<>'rider' or p_phone !~ '^[+]245[0-9]{9}$') then
   raise exception 'Número de telefone inválido.';
 end if;
 if p_kind in ('partner','pickup','place') then
   insert into public.ops_choices(tenant_id,kind,label) values(tid,p_kind,btrim(p_label))
   on conflict(tenant_id,kind,lower(btrim(label))) do nothing returning id into out_id;
   if out_id is null then select id into out_id from public.ops_choices where tenant_id=tid
     and kind=p_kind and lower(btrim(label))=lower(btrim(p_label)); end if;
 else
   insert into public.ops_choices(tenant_id,kind,label,fee,active)
   values(tid,p_kind,btrim(p_label),p_fee,p_active)
   on conflict(tenant_id,kind,lower(btrim(label))) do update
   set fee=coalesce(excluded.fee,ops_choices.fee),active=excluded.active returning id into out_id;
 end if;
 if p_kind='rider' and p_phone is not null then
   insert into public.ops_rider_contacts(choice_id,tenant_id,phone) values(out_id,tid,p_phone)
   on conflict(choice_id) do update set phone=excluded.phone;
 end if;
 return out_id;
end $$;

create function public.ops_create_deposit_order(p_service text,p_channel text,p_settlement text,p_day date,
 p_partner uuid,p_pickup uuid,p_place uuid,p_zone uuid,p_rider uuid,p_delivery_fee integer,p_base integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare tid uuid; out_id uuid; tariff integer; n_partner text; n_pickup text; n_place text; n_zone text; n_rider text;
begin
 tid:=public.ops_deposit_tenant(array['admin','call_center']);
 if tid is null then raise exception 'Acesso insuficiente.'; end if;
 if p_day is null or p_day > (now() at time zone 'Africa/Bissau')::date then raise exception 'Data inválida.'; end if;
 if p_settlement is null or p_settlement not in ('rider_om','no_rider_deposit') then raise exception 'Método de depósito inválido.'; end if;
 if p_settlement='rider_om' and (p_base is null or p_base not between 1 and 2000000) then raise exception 'Valor fora da tabela Orange Money.'; end if;
 if p_settlement='rider_om' then
 select fee into tariff from (values (2500,125),(5000,250),(10000,350),(15000,450),
   (25000,550),(50000,1050),(100000,1600),(250000,1900),(500000,3200),
   (1000000,6400),(1500000,9600),(2000000,11200)) r(cap,fee) where p_base<=cap order by cap limit 1;
 else p_base:=null; end if;
 select label into n_partner from public.ops_choices where id=p_partner and tenant_id=tid and kind='partner' and active;
 select label into n_pickup from public.ops_choices where id=p_pickup and tenant_id=tid and kind='pickup' and active;
 select label into n_place from public.ops_choices where id=p_place and tenant_id=tid and kind='place' and active;
 select label into n_zone from public.ops_choices where id=p_zone and tenant_id=tid and kind='zone' and active;
 select label into n_rider from public.ops_choices where id=p_rider and tenant_id=tid and kind='rider' and active;
 if (p_partner is not null and n_partner is null) or (p_pickup is not null and n_pickup is null)
  or (p_service='icomida' and n_partner is null) or (n_partner is null and n_pickup is null) or n_place is null or n_zone is null or n_rider is null then raise exception 'Uma opção já não está disponível.'; end if;
 insert into public.ops_deposit_orders(tenant_id,service,channel,settlement,day,partner,pickup,place,zone,rider,delivery_fee,base,om_fee,recorded_by)
 values(tid,p_service,p_channel,p_settlement,p_day,coalesce(n_partner,n_pickup),coalesce(n_pickup,n_partner),n_place,n_zone,n_rider,p_delivery_fee,p_base,tariff,auth.uid())
 returning id into out_id;
 return out_id;
end $$;

create function public.ops_confirm_deposit(p_order uuid,p_amount integer,p_reference text) returns uuid
language plpgsql security definer set search_path='' as $$
declare tid uuid; out_id uuid; current_order public.ops_deposit_orders; ref text; received bigint;
begin
 tid:=public.ops_deposit_tenant(array['admin','finance']);
 if tid is null then raise exception 'Acesso insuficiente.'; end if;
 select * into current_order from public.ops_deposit_orders where id=p_order and tenant_id=tid for update;
 if not found or current_order.history_key is not null or current_order.settlement is distinct from 'rider_om' then raise exception 'Entrega não disponível para confirmação.'; end if;
 if current_order.recorded_by=auth.uid() then raise exception 'A confirmação exige uma pessoa diferente.'; end if;
 if p_amount is null or p_amount not between 0 and 2011200 then raise exception 'Montante inválido.'; end if;
 ref:=nullif(upper(btrim(p_reference)),'');
 if p_amount>0 and ref is null then raise exception 'Indica a referência do depósito.'; end if;
 if p_amount=0 and ref is not null then raise exception 'Não introduzas referência se não houve depósito.'; end if;
 select coalesce(sum(amount),0) into received from public.ops_deposit_events where order_id=p_order;
 if p_amount=0 and (received>0 or exists(select 1 from public.ops_deposit_events where order_id=p_order))
   then raise exception 'Esta verificação já foi registada.'; end if;
 insert into public.ops_deposit_events(tenant_id,order_id,recorded_by,amount,reference)
 values(tid,p_order,auth.uid(),p_amount,ref) returning id into out_id;
 return out_id;
exception when unique_violation then
 raise exception 'Essa referência Orange Money já foi registada.';
end $$;

create view public.ops_deposit_report with (security_invoker=true) as
 select o.id,o.tenant_id,o.day,o.service,o.channel,o.partner,o.pickup,o.place,o.zone,o.rider,o.delivery_fee,
 o.base,o.om_fee,o.transfer_fee,o.sender_cost,o.expected,case when o.settlement='rider_om' and e.n>0 then e.received end received,
 case when o.settlement='rider_om' and e.n>0 then greatest(o.expected-e.received,0) end missing,
 case when o.settlement='rider_om' and e.n>0 then greatest(e.received-o.expected,0) end excess,
 case when o.history_key is not null then 'Histórico'
      when o.settlement='no_rider_deposit' then 'Sem depósito do motoboy'
      when e.n=0 then 'A conferir' when e.received=0 then 'Não encontrado'
      when e.received<o.expected then 'Parcial' when e.received=o.expected then 'Confirmado' else 'Excedente' end state
 from public.ops_deposit_orders o
 cross join lateral (select coalesce(sum(amount),0) received,count(order_id) n from public.ops_deposit_events where order_id=o.id) e;
revoke all on public.ops_deposit_report from public,anon,authenticated;
grant select on public.ops_deposit_report to authenticated;

revoke all on function public.ops_deposit_tenant(text[]) from public,anon,authenticated;
revoke all on function public.ops_save_choice(text,text,integer,boolean,text) from public,anon,authenticated;
revoke all on function public.ops_create_deposit_order(text,text,text,date,uuid,uuid,uuid,uuid,uuid,integer,integer) from public,anon,authenticated;
revoke all on function public.ops_confirm_deposit(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.ops_deposit_tenant(text[]), public.ops_save_choice(text,text,integer,boolean,text),
 public.ops_create_deposit_order(text,text,text,date,uuid,uuid,uuid,uuid,uuid,integer,integer),
 public.ops_confirm_deposit(uuid,integer,text) to authenticated;
-- Account lifecycle stays in Supabase Authentication; this manages only this module.
create table public.ops_member_changes (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null references public.ops_units,
 actor_id uuid not null,
 member_id uuid not null,
 before_role text,
 before_active boolean,
 after_role text not null,
 after_active boolean not null,
 changed_at timestamptz not null default now()
);
alter table public.ops_member_changes enable row level security;
revoke all on public.ops_member_changes from public,anon,authenticated;
grant select on public.ops_member_changes to service_role;

create function public.ops_admin_set_member(p_email text,p_role text,p_active boolean)
returns void language plpgsql security definer set search_path='' as $$
declare tid uuid; uid uuid; n bigint; prior public.ops_members;
begin
 select tenant_id into tid from public.ops_members where user_id=auth.uid() and active and role='admin' for share;
 if tid is null then raise exception 'Acesso reservado a Admin.'; end if;
 if p_role is null or p_role not in ('call_center','finance') or p_active is null
   or p_email is null or length(btrim(p_email)) not between 3 and 254 then
   raise exception 'Esta conta não pode ser gerida neste painel.';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('inunde-ops-member'),pg_catalog.hashtext(lower(btrim(p_email))));
 select count(*),min(u.id::text)::uuid into n,uid from auth.users u
   where lower(u.email)=lower(btrim(p_email)) and u.email_confirmed_at is not null;
 if n<>1 then raise exception 'Conta de início de sessão não confirmada.'; end if;
 if uid=auth.uid() then raise exception 'Esta conta não pode ser gerida neste painel.'; end if;
 select * into prior from public.ops_members where user_id=uid for update;
 if found then
   if prior.tenant_id<>tid or prior.role not in ('call_center','finance') then
     raise exception 'Esta conta não pode ser gerida neste painel.';
   end if;
   if prior.active=p_active and (not p_active or prior.role=p_role) then return; end if;
   if not p_active then p_role:=prior.role; end if;
   update public.ops_members set role=p_role,active=p_active where user_id=uid and tenant_id=tid;
 else
   if not p_active then raise exception 'Conta não registada nesta equipa.'; end if;
   insert into public.ops_members(user_id,tenant_id,role,active) values(uid,tid,p_role,true);
 end if;
 insert into public.ops_member_changes(tenant_id,actor_id,member_id,before_role,before_active,after_role,after_active)
 values(tid,auth.uid(),uid,prior.role,prior.active,p_role,p_active);
end $$;

create function public.ops_admin_list_members()
returns table(email text,role text,active boolean) language plpgsql stable security definer set search_path='' as $$
declare tid uuid;
begin
 tid:=public.ops_deposit_tenant(array['admin']);
 if tid is null then raise exception 'Acesso reservado a Admin.'; end if;
 return query select u.email::text,m.role,m.active from public.ops_members m
 join auth.users u on u.id=m.user_id where m.tenant_id=tid and m.role in ('call_center','finance')
 order by u.email;
end $$;
revoke all on function public.ops_admin_set_member(text,text,boolean),public.ops_admin_list_members() from public,anon,authenticated;
grant execute on function public.ops_admin_set_member(text,text,boolean),public.ops_admin_list_members() to authenticated;

commit;
