"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { access } from "../data";
export type UserResult = {message:string;error?:boolean};
export async function setMember(_: UserResult, form: FormData): Promise<UserResult> {
  const v=z.object({email:z.string().trim().email().max(254),role:z.enum(["call_center","finance"]),active:z.enum(["on","off"])}).safeParse(Object.fromEntries(form));
  if(!v.success)return {message:"Confere o e-mail e escolhe o perfil.",error:true};
  const {db,role}=await access();
  if(role!=="admin")return {message:"Acesso reservado a Admin.",error:true};
  const {error}=await db.rpc("ops_admin_set_member",{p_email:v.data.email,p_role:v.data.role,p_active:v.data.active==="on"});
  if(error){
    const known=["Acesso reservado a Admin.","Conta de início de sessão não confirmada.","Conta não registada nesta equipa.","Esta conta não pode ser gerida neste painel."];
    return {message:known.includes(error.message)?error.message:"Não foi possível atualizar a conta.",error:true};
  }
  revalidatePath("/depositos/utilizadores");
  return {message:v.data.active==="on"?"Acesso registado.":"Acesso desativado."};
}
