"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
export type Result={message:string,error?:boolean};
const uuid=z.string().uuid();
const money=z.string().regex(/^\d{1,7}$/).transform(Number);
const choiceKinds=z.enum(["partner","pickup","place","zone","rider"]);
function fail(message:string):Result{return {message,error:true};}
async function rpc(name:string,params:Record<string,string|number|boolean|null>):Promise<Result>{
 const s=await createClient();
 const {data:{user}}=await s.auth.getUser();
 if(!user)return fail("Inicia sessão para continuar.");
 // The three RPCs enforce tenant, active profile, roles and financial validation in PostgreSQL.
 const invoke=s.rpc.bind(s) as unknown as (name:string,args:typeof params)=>Promise<{error:{message:string;code?:string}|null}>;
 const {error}=await invoke(name,params);
 if(error) {
   const messages=["Acesso insuficiente.","Data inválida.","Valor fora da tabela Orange Money.","Uma opção já não está disponível.","Entrega não disponível para confirmação.","A confirmação exige uma pessoa diferente.","Montante inválido.","Indica a referência do depósito.","Não introduzas referência se não houve depósito.","Esta verificação já foi registada.","Essa referência Orange Money já foi registada."];
   return fail(messages.includes(error.message)?error.message:"Não foi possível guardar. Confere os campos ou contacta o administrador.");
 }
 revalidatePath("/depositos");
 return {message:"Registo guardado."};
}
export async function saveChoice(_:Result,form:FormData):Promise<Result>{
 const v=z.object({kind:choiceKinds,label:z.string().trim().min(1).max(100),phone:z.string().trim().max(24).optional(),fee:money.or(z.literal("")).default(""),active:z.enum(["on","off"])}).safeParse(Object.fromEntries(form));
 if(!v.success)return fail("Confere o tipo, o nome e a taxa.");
 const d=v.data;
 const raw=d.phone?.replace(/[\s()-]/g,"")??"";
 const phone=/^[0-9]{9}$/.test(raw)?"+245"+raw:raw;
 if(phone&&(d.kind!=="rider"||!/^\+245[0-9]{9}$/.test(phone)))return fail("Indica um telefone válido da Guiné-Bissau.");
 return rpc("ops_save_choice",{p_kind:d.kind,p_label:d.label,p_fee:d.kind==="zone"&&d.fee!==""?d.fee:null,p_active:d.active==="on",p_phone:phone||null});
}
export async function saveOrder(_:Result,form:FormData):Promise<Result>{
 const v=z.object({service:z.enum(["icomida","ientrega","iloja"]),channel:z.enum(["app","fora_app"]),settlement:z.enum(["rider_om","no_rider_deposit"]),day:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),partner:uuid.or(z.literal("")).default(""),pickup:uuid.or(z.literal("")).default(""),place:uuid,zone:uuid,rider:uuid,fee:money,base:money.or(z.literal("")).default("")}).safeParse(Object.fromEntries(form));
 if(!v.success)return fail("Preenche todos os campos com valores inteiros em FCFA.");
 const d=v.data;
 return rpc("ops_create_deposit_order",{p_service:d.service,p_channel:d.channel,p_settlement:d.settlement,p_day:d.day,p_partner:d.partner||null,p_pickup:d.pickup||null,p_place:d.place,p_zone:d.zone,p_rider:d.rider,p_delivery_fee:d.fee,p_base:d.settlement==="rider_om"&&d.base!==""?d.base:null});
}
export async function confirmDeposit(_:Result,form:FormData):Promise<Result>{
 const v=z.object({order:uuid,amount:money,reference:z.string().trim().max(100)}).safeParse(Object.fromEntries(form));
 if(!v.success)return fail("Confere o montante recebido e a referência.");
 return rpc("ops_confirm_deposit",{p_order:v.data.order,p_amount:v.data.amount,p_reference:v.data.reference});
}