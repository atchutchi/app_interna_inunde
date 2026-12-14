import Link from "next/link";
import {redirect} from "next/navigation";
import {Card,CardContent,CardHeader,CardTitle} from "@/components/ui/card";
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from "@/components/ui/table";
import {access} from "../data";
import {MemberForm} from "./MemberForm";
export const dynamic="force-dynamic";
export const metadata={title:"Utilizadores | INUNDE Ops"};
type Member={email:string;role:"call_center"|"finance";active:boolean};
export default async function Users(){
 const {db,role,signedIn}=await access();
 if(!signedIn)redirect("/depositos/login");
 if(role!=="admin")redirect("/depositos");
 const {data,error}=await db.rpc("ops_admin_list_members");
 const members=(data??[]) as Member[];
 return <main className="mx-auto max-w-4xl space-y-5 p-5">
   <Link href="/depositos" className="text-sm underline">Voltar aos depósitos</Link>
   <h1 className="text-2xl font-bold">Utilizadores</h1>
   <Card><CardHeader><CardTitle>Registar ou alterar acesso</CardTitle>
   <p className="text-sm text-muted-foreground">Usa o e-mail de uma conta já confirmada no Supabase. Se ainda não existir, o administrador do projeto cria-a primeiro em Authentication. Este painel não envia convites.</p></CardHeader>
   <CardContent><MemberForm/></CardContent></Card>
   <Card><CardHeader><CardTitle>Contas do módulo</CardTitle></CardHeader><CardContent>
    {error?<p role="alert">Não foi possível listar as contas.</p>:members.length===0?<p>Não há contas de Call Center ou Finanças registadas.</p>:<Table><TableHeader><TableRow><TableHead>E-mail</TableHead><TableHead>Perfil</TableHead><TableHead>Acesso</TableHead></TableRow></TableHeader><TableBody>
      {members.map(m=><TableRow key={m.email}><TableCell>{m.email}</TableCell><TableCell>{m.role==="finance"?"Finanças":"Call Center"}</TableCell><TableCell>{m.active?"Ativo":"Desativado"}</TableCell></TableRow>)}
    </TableBody></Table>}
   </CardContent></Card>
 </main>;
}
