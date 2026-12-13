const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
test("PostgreSQL: roles, tenant, fee, partial receipt and unique Orange Money reference",{skip:!process.env.INUNDE_PGLITE_PATH},async()=>{
 const {PGlite}=require(process.env.INUNDE_PGLITE_PATH);
 const db=new PGlite();
 const ids={t:"10000000-0000-4000-8000-000000000001",other:"10000000-0000-4000-8000-000000000002",call:"20000000-0000-4000-8000-000000000001",fin:"20000000-0000-4000-8000-000000000002",admin:"20000000-0000-4000-8000-000000000003",outsider:"20000000-0000-4000-8000-000000000004"};
 try{
 await db.exec(`create role anon; create role authenticated; create role service_role;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('app.test_uid',true),'')::uuid $$;
 grant usage on schema auth to authenticated;
 create table tenants(id uuid primary key);
 create table profiles(id uuid primary key, tenant_id uuid references tenants,role text,status text);
 grant select,update on profiles to authenticated;
 insert into tenants values ('${ids.t}'),('${ids.other}');
 insert into profiles values ('${ids.call}','${ids.t}','call_center','active'),('${ids.fin}','${ids.t}','finance','active'),
 ('${ids.admin}','${ids.t}','admin','active'),('${ids.outsider}','${ids.other}','finance','active');`);
 await db.exec(readFileSync("supabase/migrations/20261213000001_depositos.sql","utf8"));
 async function who(uid){await db.exec("reset role");await db.query("select set_config('app.test_uid',$1,false)",[uid]);await db.exec("set role authenticated");}
 const pick=async(kind,label,fee=null)=>(await db.query("select ops_save_choice($1,$2,$3,true) as id",[kind,label,fee])).rows[0].id;
 const make=async(uid,choices)=>{await who(uid);return (await db.query("select ops_create_deposit_order('icomida','fora_app','rider_om','2026-07-01',$1,null,$2,$3,$4,750,1750) as id",choices)).rows[0].id};
 const check=(id,n,ref)=>db.query("select ops_confirm_deposit($1,$2,$3)",[id,n,ref]);
 const report=async id=>(await db.query("select expected,transfer_fee,sender_cost,received,missing,excess,state from ops_deposit_report where id=$1",[id])).rows[0];
 await who(ids.admin);
 const choices=[await pick("partner","Parceiro teste"),await pick("place","Destino teste"),await pick("zone","Praça",750),await pick("rider","Motoboy teste")];
 const o=await make(ids.call,choices); const o2=await make(ids.admin,choices);
 assert.equal((await report(o)).expected,1875);
 assert.equal((await report(o)).transfer_fee,50);
 assert.equal((await report(o)).sender_cost,1925);
 await assert.rejects(check(o2,1875,"TESTE2"),/pessoa diferente/);
 await who(ids.call);
 await assert.rejects(db.query("update profiles set role='finance' where id=$1",[ids.call]),/Acesso insuficiente/);
 await assert.rejects(check(o,1875,"TESTE3"),/Acesso insuficiente/);
 await who(ids.outsider);assert.equal(await report(o),undefined);
 await assert.rejects(check(o,1875,"TESTE3"),/não disponível/);
 await who(ids.fin);
 await check(o,0,null); assert.equal((await report(o)).state,"Não encontrado");
 await check(o,1500,"Ref-1"); assert.equal((await report(o)).state,"Parcial");
 assert.equal(Number((await report(o)).missing),375);
 await assert.rejects(check(o2,375," ref-1 "),/já foi registada/);
 await check(o,375,"Ref-2"); assert.equal((await report(o)).state,"Confirmado");
 await who(ids.call);assert.equal((await report(o)).state,"Confirmado");
 await db.exec("reset role");
 if(process.env.INUNDE_TEST_IMPORT) {
    const historical=readFileSync(process.env.INUNDE_TEST_IMPORT,"utf8");
    await db.exec(historical); await db.exec(historical);
    const total=await db.query("select count(*) n from ops_deposit_report where state='Histórico' and received is null and missing is null");
    assert.equal(Number(total.rows[0].n),555);
    const zones=await db.query("select count(*) n from ops_choices where kind='zone' and label<>'Praça'");
    assert.equal(Number(zones.rows[0].n),37);
 }
 await db.exec("set role anon");
 await assert.rejects(db.query("select * from ops_deposit_report"),/permission denied/);
 }finally{await db.close();}
});