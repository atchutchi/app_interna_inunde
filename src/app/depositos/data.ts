import "server-only";
import { createClient } from "@/lib/supabase/server";
import { periodBounds } from "@/lib/depositos.mjs";
import type { SupabaseClient } from "@supabase/supabase-js";
export type Choice={id:string;kind:"partner"|"pickup"|"place"|"zone"|"rider";label:string;fee:number|null;active:boolean;phone?:string};
export type Row={id:string;day:string;service:string|null;channel:string|null;partner:string;pickup:string|null;place:string;zone:string|null;rider:string;delivery_fee:number;base:number|null;om_fee:number|null;transfer_fee:number|null;sender_cost:number|null;expected:number|null;received:number|null;missing:number|null;excess:number|null;state:string};
const periods=["day","week","month","year"];
const services=["icomida","ientrega","iloja","historico"];
export const readRoles=["admin","ceo","finance","call_center","operations","auditor"];
export const entryRoles=["admin","ceo","call_center","operations"];
export const financeRoles=["admin","ceo","finance"];
export const catalogRoles=["admin","ceo","operations"];
export function bissauday(){return new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Bissau"}).format(new Date());}
export function normalize(raw:URLSearchParams){
 const period=periods.includes(raw.get("period")??"")?raw.get("period")!:"day";
 let day=raw.get("day")??bissauday();
 let bounds; try{bounds=periodBounds(day,period);}catch{day=bissauday();bounds=periodBounds(day,period);}
 const short=(k:string)=>(raw.get(k)??"").slice(0,100);
 const service=services.includes(short("service"))?short("service"):"";
 return {period,day,bounds,service,rider:short("rider"),zone:short("zone"),state:short("state"),channel:short("channel")};
}
export async function access(){
 const typed=await createClient();
 const {data:{user}}=await typed.auth.getUser();
 const db=typed as unknown as SupabaseClient;
 if(!user)return {db,role:"",signedIn:false};
 const {data}=await db.from("ops_members").select("role,active").eq("user_id",user.id).maybeSingle();
 return {db,role:data?.active?String(data.role):"",signedIn:true};
}
export async function loadRows(db:SupabaseClient,filters:ReturnType<typeof normalize>){
 const rows:Row[]=[];
 for(let index=0;index<=10000;index+=500){
   let q=db.from("ops_deposit_report").select("id,day,service,channel,partner,pickup,place,zone,rider,delivery_fee,base,om_fee,transfer_fee,sender_cost,expected,received,missing,excess,state")
      .gte("day",filters.bounds.start).lt("day",filters.bounds.end);
   if(filters.service==="historico")q=q.eq("state","Histórico");
   else if(filters.service)q=q.eq("service",filters.service);
   if(filters.rider)q=q.eq("rider",filters.rider);
   if(filters.zone)q=q.eq("zone",filters.zone);
   if(filters.state)q=q.eq("state",filters.state);
   if(filters.channel)q=q.eq("channel",filters.channel);
   const {data,error}=await q.order("day",{ascending:false}).order("id").range(index,index+499);
   if(error)throw new Error("Não foi possível carregar os depósitos.");
   if(index===10000&&data.length)throw new Error("Mais de 10.000 registos. Encurta o período ou seleciona uma categoria.");
   rows.push(...data as Row[]);
   if(data.length<500)return rows;
 }
 return rows;
}