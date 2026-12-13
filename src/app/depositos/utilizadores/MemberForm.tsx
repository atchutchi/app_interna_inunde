"use client";
import {useActionState} from "react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {setMember,type UserResult} from "./actions";
const initial:UserResult={message:""};
export function MemberForm(){
 const [result,action,busy]=useActionState(setMember,initial);
 return <form action={action} className="grid gap-4 sm:grid-cols-3">
   <label className="space-y-1 text-sm font-medium">E-mail da conta<Input name="email" type="email" required maxLength={254} autoComplete="off"/></label>
   <label className="space-y-1 text-sm font-medium">Perfil<select name="role" className="block h-10 w-full rounded-md border p-2" defaultValue="call_center"><option value="call_center">Call Center</option><option value="finance">Finanças</option></select></label>
   <label className="space-y-1 text-sm font-medium">Acesso<select name="active" className="block h-10 w-full rounded-md border p-2"><option value="on">Ativar</option><option value="off">Desativar</option></select></label>
   <div className="sm:col-span-3"><Button disabled={busy}>{busy?"A guardar…":"Guardar acesso"}</Button></div>
   {result.message&&<p role={result.error?"alert":"status"} className={result.error?"text-sm text-red-800 sm:col-span-3":"text-sm sm:col-span-3"}>{result.message}</p>}
 </form>
}
