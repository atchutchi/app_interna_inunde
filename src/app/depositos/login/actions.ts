"use server";
import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import {z} from "zod";
export async function signInOps(_: string, data: FormData): Promise<string> {
  const input=z.object({email:z.string().trim().email().max(254),password:z.string().min(1).max(1000)}).safeParse(Object.fromEntries(data));
  if(!input.success)return "Preenche o e-mail e a palavra-passe.";
  const s=await createClient();
  const {error}=await s.auth.signInWithPassword(input.data);
  if(error)return "Não foi possível iniciar sessão. Confirma os dados com o administrador.";
  redirect("/depositos");
}
export async function signOutOps() {
  const s=await createClient(); await s.auth.signOut({scope:"local"}); redirect("/depositos/login");
}
