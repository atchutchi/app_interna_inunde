const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
test("PostgreSQL: roles, tenant, fee, partial receipt and unique Orange Money reference",{skip:!process.env.INUNDE_PGLITE_PATH},async()=>{
 const {PGlite}=require(process.env.INUNDE_PGLITE_PATH);
 const db=new PGlite();
 const ids={t:"10000000-0000-4000-8000-000000000001",other:"10000000-0000-4000-8000-000000000002",call:"20000000-0000-4000-8000-000000000001",fin:"20000000-0000-4000-8000-000000000002",admin:"20000000-0000-4000-8000-000000000003",outsider:"20000000-0000-4000-8000-000000000004",legacy:"20000000-0000-4000-8000-000000000005",ops:"20000000-0000-4000-8000-000000000006",ceo:"20000000-0000-4000-8000-000000000007"};
 try{
 await db.exec(`create role anon; create role authenticated; create role service_role;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('app.test_uid',true),'')::uuid $$;
 grant usage on schema auth to authenticated;
 create type legacy_role as enum ('admin','ceo','operations','call_center');
 create table profiles(id uuid primary key, email text, full_name text, role legacy_role, created_at timestamptz, updated_at timestamptz);
 create table call_center_tasks(id uuid primary key);
 alter table profiles enable row level security;
 alter table call_center_tasks enable row level security;
 grant select,update on profiles to authenticated;
 create policy legacy_read on profiles for select to authenticated using (id=auth.uid());
 create policy legacy_update on profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
 insert into auth.users values ('${ids.call}'),('${ids.fin}'),('${ids.admin}'),('${ids.outsider}'),('${ids.legacy}'),('${ids.ops}'),('${ids.ceo}');
 insert into profiles (id,full_name,role) values ('${ids.call}','Teste','call_center'),('${ids.legacy}','Anterior','call_center');`);
 const legacyBefore=(await db.query("select tablename,policyname,cmd from pg_policies where tablename in ('profiles','call_center_tasks') order by tablename,policyname")).rows;
 await db.exec(readFileSync("supabase/rollouts/20261213_depositos_call_center.sql","utf8"));
 const legacyAfter=(await db.query("select tablename,policyname,cmd from pg_policies where tablename in ('profiles','call_center_tasks') order by tablename,policyname")).rows;
 assert.deepEqual(legacyAfter,legacyBefore);
 assert.equal((await db.query("select count(*) n from pg_trigger where tgrelid='public.profiles'::regclass and not tgisinternal")).rows[0].n,0);
 await db.exec(`insert into ops_units values ('${ids.t}','INUNDE teste'),('${ids.other}','Isolado');
 insert into ops_members(user_id,tenant_id,role) values ('${ids.call}','${ids.t}','call_center'),('${ids.fin}','${ids.t}','finance'),
 ('${ids.admin}','${ids.t}','admin'),('${ids.outsider}','${ids.other}','finance'),('${ids.ops}','${ids.t}','operations'),('${ids.ceo}','${ids.t}','ceo');`);
 async function who(uid){await db.exec("reset role");await db.query("select set_config('app.test_uid',$1,false)",[uid]);await db.exec("set role authenticated");}
 const pick=async(kind,label,fee=null)=>(await db.query("select ops_save_choice($1,$2,$3,true) as id",[kind,label,fee])).rows[0].id;
 const make=async(uid,choices)=>{await who(uid);return (await db.query("select ops_create_deposit_order('icomida','fora_app','rider_om','2026-07-01',$1,null,$2,$3,$4,750,1750) as id",choices)).rows[0].id};
 const check=(id,n,ref)=>db.query("select ops_confirm_deposit($1,$2,$3)",[id,n,ref]);
 const report=async id=>(await db.query("select expected,transfer_fee,sender_cost,received,missing,excess,state from ops_deposit_report where id=$1",[id])).rows[0];
 await who(ids.admin);
 const choices=[await pick("partner","Parceiro teste"),await pick("place","Destino teste"),await pick("zone","Praça",750),await pick("rider","Motoboy teste")];
 await db.query("select ops_save_choice('rider','Motoboy teste',null,true,'+245000000001')");
 await who(ids.call);
 assert.equal((await db.query("select count(*) n from ops_rider_contacts")).rows[0].n,1);
 const o=await make(ids.call,choices); const o2=await make(ids.admin,choices);
 const before=await report(o);
 assert.equal(before.state,"A conferir");
 assert.equal(before.missing,null);
 assert.equal(before.received,null);
 assert.equal((await report(o)).expected,1875);
 assert.equal((await report(o)).transfer_fee,50);
 assert.equal((await report(o)).sender_cost,1925);
 await assert.rejects(check(o2,1875,"TESTE2"),/pessoa diferente/);
 const byCall=await make(ids.call,choices);
 await who(ids.admin);
 await check(byCall,1875,"VERIFICADO-ADMIN");
 assert.equal((await report(byCall)).state,"Confirmado");
 for(const uid of [ids.ops,ids.ceo]){
   await assert.rejects(make(uid,choices),/Acesso insuficiente/);
   await assert.rejects(check(o,1875,"NAO-PERMITIDO"),/Acesso insuficiente/);
 }
 await assert.rejects(make(ids.fin,choices),/Acesso insuficiente/);
 await who(ids.call);
 await assert.rejects(db.query("update ops_members set role='finance' where user_id=$1",[ids.call]),/permission denied/);
 await db.query("update profiles set full_name='Depois' where id=$1",[ids.call]);
 assert.equal((await db.query("select full_name from profiles where id=$1",[ids.call])).rows[0].full_name,"Depois");
 await assert.rejects(db.query("select reference from ops_deposit_events"),/permission denied/);
 await who(ids.legacy);
 assert.equal(await report(o),undefined);
 await who(ids.call);
 await assert.rejects(check(o,1875,"TESTE3"),/Acesso insuficiente/);
 await who(ids.outsider);assert.equal(await report(o),undefined);
 await assert.rejects(check(o,1875,"TESTE3"),/não disponível/);
 await who(ids.fin);
 assert.equal((await db.query("select count(*) n from ops_rider_contacts")).rows[0].n,0);
 await check(o,0,null); assert.equal((await report(o)).state,"Não encontrado");
 await check(o,1500,"Ref-1"); assert.equal((await report(o)).state,"Parcial");
 assert.equal(Number((await report(o)).missing),375);
 await assert.rejects(check(o2,375," ref-1 "),/já foi registada/);
 await check(o,375,"Ref-2"); assert.equal((await report(o)).state,"Confirmado");
 await who(ids.call);assert.equal((await report(o)).state,"Confirmado");
 await db.exec("reset role");
 const historial=await db.query("insert into ops_deposit_orders(tenant_id,day,partner,place,rider,delivery_fee,history_key) values ($1,'2025-12-01','P','D','R',750,'exemplo') returning id",[ids.t]);
 await who(ids.call);
 const historical=await report(historial.rows[0].id);
 assert.equal(historical.state,"Histórico");
 assert.equal(historical.missing,null);
 await db.exec("reset role");
 await db.exec("set role anon");
 await assert.rejects(db.query("select * from ops_deposit_report"),/permission denied/);
 }finally{await db.close();}
});