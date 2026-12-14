import Image from "next/image";
import { Geist } from "next/font/google";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card,CardContent } from "@/components/ui/card";
import { Depositos } from "@/components/depositos/Depositos";
import { signOutOps } from "./login/actions";
import { access, normalize, loadRows, readRoles, bissauday, type Choice, type Row } from "./data";
const geist=Geist({subsets:["latin"]});
export const metadata={title:"Depósitos | INUNDE Ops"};
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=new URLSearchParams();
 for(const [k,v] of Object.entries(await searchParams))if(typeof v==="string")params.set(k,v);
 const {db,role,signedIn}=await access();
 if(!signedIn)redirect("/depositos/login");
 if(!readRoles.includes(role))return <Card><CardContent className="p-6">O teu perfil não tem acesso ao controlo de depósitos. <form action={signOutOps}><button className="underline">Terminar sessão</button></form></CardContent></Card>;
 const f=normalize(params);
 let choices:Choice[]=[]; let rows:Row[]=[]; let problem="";
 try{
   const [c,r]=await Promise.all([db.from("ops_choices").select("id,kind,label,fee,active").order("label"),loadRows(db,f)]);
   if(c.error)throw new Error("Não foi possível carregar o catálogo. Confirma a migração no Supabase.");
   choices=c.data as Choice[];rows=r;
   if(["admin","ceo","operations","call_center"].includes(role)){
     const {data}=await db.from("ops_rider_contacts").select("choice_id,phone");
     const phones=new Map((data??[]).map(row=>[row.choice_id,row.phone]));
     choices=choices.map(choice=>({...choice,phone:phones.get(choice.id)}));
   }
 }catch(error){problem=error instanceof Error?error.message:"Não foi possível carregar os dados.";}
 return <main className={geist.className+" mx-auto max-w-screen-2xl space-y-5 px-3 py-5 sm:px-7"}>
  <header className="rounded-[1.75rem] bg-black px-5 py-5 text-white sm:px-7">
   <div className="flex items-center gap-3"><Image src="/inunde/simbolo.png" alt="" width={42} height={42} className="rounded-[26%] bg-white p-1"/><Image src="/inunde/inunde.png" alt="INUNDE" width={98} height={34} className="w-[98px] object-contain"/><div className="text-xs font-semibold uppercase tracking-widest text-[#79DEA7]">Tesouraria de entregas</div></div>
   <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Controlo de depósitos</h1>
   <p className="mt-2 max-w-2xl text-sm text-[#BEBEBE]">Do registo no call center à confirmação no Orange Money. iComida, iEntrega e iLoja.</p>
   {role==="admin"&&<Link href="/depositos/utilizadores" className="mt-3 inline-block text-sm underline">Gerir utilizadores</Link>}
   <form action={signOutOps}><button className="mt-3 text-sm underline">Terminar sessão</button></form>
  </header>
  {problem?<Card><CardContent className="p-5" role="alert">{problem} <Link className="underline" href="/depositos">Tentar novamente</Link></CardContent></Card>:<Depositos rows={rows} choices={choices} role={role} today={bissauday()} filters={f} />}
 </main>;
}