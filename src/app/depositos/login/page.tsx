"use client";
import Image from "next/image";
import {useActionState} from "react";
import {signInOps} from "./actions";
import {Input} from "@/components/ui/input";
import {Button} from "@/components/ui/button";
export default function SignIn(){
 const [error,submit,busy]=useActionState(signInOps,"");
 return <main className="mx-auto mt-16 max-w-sm space-y-4 rounded-[1.75rem] border border-neutral-800 bg-black p-6 text-white">
  <div className="flex items-center gap-3"><Image src="/inunde/simbolo.png" alt="" width={42} height={42} className="rounded-[26%] bg-white p-1"/><Image src="/inunde/inunde.png" alt="INUNDE" width={98} height={34} className="w-[98px] object-contain"/></div>
  <h1 className="text-2xl font-bold">INUNDE · Controlo de depósitos</h1>
  <p>Usa uma conta de equipa com acesso ao módulo.</p>
  <form action={submit} className="space-y-4">
   <label className="block">E-mail<Input className="mt-1 border-neutral-600 bg-neutral-900 text-white" name="email" autoComplete="username" type="email" required/></label>
   <label className="block">Palavra-passe<Input className="mt-1 border-neutral-600 bg-neutral-900 text-white" name="password" autoComplete="current-password" type="password" required/></label>
   {error&&<p role="alert" className="text-red-300">{error}</p>}
   <Button className="rounded-full bg-[#44B57C] text-black hover:bg-[#79DEA7]" disabled={busy}>{busy?"A entrar…":"Entrar"}</Button>
  </form>
 </main>
}
