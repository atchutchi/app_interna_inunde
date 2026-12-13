"use client";
import {useActionState} from "react";
import {signInOps} from "./actions";
import {Input} from "@/components/ui/input";
import {Button} from "@/components/ui/button";
export default function SignIn(){
 const [error,submit,busy]=useActionState(signInOps,"");
 return <main className="mx-auto mt-16 max-w-sm space-y-4 rounded-xl border p-6">
  <h1 className="text-2xl font-bold">INUNDE · Controlo de depósitos</h1>
  <p>Usa uma conta de equipa com acesso ao módulo.</p>
  <form action={submit} className="space-y-4">
   <label className="block">E-mail<Input name="email" autoComplete="username" type="email" required/></label>
   <label className="block">Palavra-passe<Input name="password" autoComplete="current-password" type="password" required/></label>
   {error&&<p role="alert" className="text-red-800">{error}</p>}
   <Button disabled={busy}>{busy?"A entrar…":"Entrar"}</Button>
  </form>
 </main>
}
