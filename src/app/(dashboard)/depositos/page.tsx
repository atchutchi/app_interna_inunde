import Image from "next/image";
import { Geist } from "next/font/google";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card,CardContent } from "@/components/ui/card";
import { Depositos } from "@/components/depositos/Depositos";
import { access, normalize, loadRows, readRoles, bissauday, type Choice, type Row } from "./data";
const geist=Geist({subsets:["latin"]});
export const metadata={title:"Depósitos | INUNDE Ops"};
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=new URLSearchParams();
 for(const [k,v] of Object.entries(await searchParams))if(typeof v==="string")params.set(k,v);
 const {db,role}=await access();
 if(!role)redirect("/login");
 if(!readRoles.includes(role))return <Card><CardContent className="p-6">O teu perfil não tem acesso ao controlo de depósitos.</CardContent></Card>;
 const f=normalize(params);
 let choices:Choice[]=[]; let rows:Row[]=[]; let problem="";
 try{
   const [c,r]=await Promise.all([db.from("ops_choices").select("id,kind,label,fee,active").order("label"),loadRows(db,f)]);
   if(c.error)throw new Error("Não foi possível carregar o catálogo. Confirma a migração no Supabase.");
   choices=c.data as Choice[];rows=r;
 }catch(error){problem=error instanceof Error?error.message:"Não foi possível carregar os dados.";}
 return <div className={geist.className+" space-y-5"}>
  <header className="rounded-2xl bg-[#080B1F] px-5 py-5 text-white sm:px-7">
   <div className="flex items-center gap-3"><Image src="/inunde/logo.png" alt="INUNDE" width={76} height={32} className="h-8 w-[76px] rounded bg-white object-contain p-1"/><div className="text-xs font-semibold uppercase tracking-widest text-[#5BE28C]">Tesouraria de entregas</div></div>
   <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Controlo de depósitos</h1>
   <p className="mt-2 max-w-2xl text-sm text-[#D8DCE7]">Do registo no call center à confirmação no Orange Money. iComida, iEntrega e iLoja.</p>
  </header>
  {problem?<Card><CardContent className="p-5" role="alert">{problem} <Link className="underline" href="/depositos">Tentar novamente</Link></CardContent></Card>:<Depositos rows={rows} choices={choices} role={role} today={bissauday()} filters={f} />}
 </div>;
}