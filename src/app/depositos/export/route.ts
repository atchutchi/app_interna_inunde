import { NextRequest } from "next/server";
import { access, loadRows, normalize, readRoles } from "../data";
import { csvCell } from "@/lib/depositos.mjs";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const {db,role}=await access();
 if(!readRoles.includes(role))return new Response("Acesso insuficiente",{status:403});
 try{
  const filters=normalize(req.nextUrl.searchParams);
  const rows=await loadRows(db,filters);
  const headings=["Data","Serviço","Origem","Parceiro","Levantamento","Destino","Zona","Motoboy","Entrega (FCFA)","Base","Cobertura de levantamento","Envio estimado","Total estimado do remetente","Esperado na conta","Recebido","Em falta após verificação","Excedente","Estado"];
  const values=rows.map(r=>[r.day,r.service,r.channel,r.partner,r.pickup,r.place,r.zone,r.rider,r.delivery_fee,r.base,r.om_fee,r.transfer_fee,r.sender_cost,r.expected,r.received,r.missing,r.excess,r.state]);
  const csv=[headings,...values].map(line=>line.map(csvCell).join(";")).join("\r\n");
  return new Response("\uFEFF"+csv,{headers:{"Content-Type":"text/csv; charset=utf-8","Cache-Control":"private, no-store","Content-Disposition":'attachment; filename="INUNDE-depositos-'+filters.day+'.csv"'}});
 }catch(error){return new Response(error instanceof Error?error.message:"Exportação indisponível",{status:503});}
}