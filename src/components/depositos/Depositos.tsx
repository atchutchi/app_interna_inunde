"use client";
import {useActionState,useState,type ReactNode} from "react";
import {Banknote,ChevronLeft,ChevronRight,ClipboardCheck,Download,Package} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
import {Input} from "@/components/ui/input";
import {Card,CardContent,CardHeader,CardTitle} from "@/components/ui/card";
import {Tabs,TabsContent,TabsList,TabsTrigger} from "@/components/ui/tabs";
import {Table,TableBody,TableCell,TableHead,TableHeader,TableRow} from "@/components/ui/table";
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from "@/components/ui/select";
import {saveChoice,saveOrder,confirmDeposit,type Result} from "@/app/depositos/actions";
import type {Choice,Row,normalize} from "@/app/depositos/data";
import {quote,rates} from "@/lib/depositos.mjs";

const services=[["icomida","iComida"],["ientrega","iEntrega"],["iloja","iLoja"]];
const labels:Record<string,string>=Object.fromEntries(services);
const states=["A conferir","Não encontrado","Parcial","Confirmado","Excedente","Sem depósito do motoboy","Histórico"];
const f=new Intl.NumberFormat("pt-PT");
const cfa=(x:number|null)=>x===null?"—":f.format(x)+" FCFA";
const current:Result={message:""};
const green="bg-[#44B57C] text-[#080B1F] hover:bg-[#5BE28C]";
const input="w-full min-w-0";
function Field({label,children}:{label:string,children:ReactNode}){
 return <label className="block space-y-1.5 text-sm font-medium"><span className="block">{label}</span>{children}</label>;
}
function Notice({state}:{state:Result}){
 return state.message?<p role={state.error?"alert":"status"} className={state.error?"text-sm text-red-700":"text-sm text-emerald-800"}>{state.message}</p>:null;
}
function Pick({name,options,hint="Selecionar",required=true,changed}:{name:string;options:string[][];hint?:string;required?:boolean;changed?:(v:string)=>void}){
 return <Select name={name} onValueChange={changed} required={required}><SelectTrigger className={input} aria-label={name}><SelectValue placeholder={hint}/></SelectTrigger><SelectContent>{options.map(([id,label])=><SelectItem key={id} value={id}>{label}</SelectItem>)}</SelectContent></Select>;
}
function ChoiceEditor({extended}:{extended:boolean}){
 const [kind,setKind]=useState("partner");
 const [state,action,busy]=useActionState(saveChoice,current);
 return <form action={action} className="space-y-3">
  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
  <Field label="Tipo"><select name="kind" value={kind} onChange={e=>setKind(e.target.value)} className="h-10 w-full rounded-md border bg-background px-2">
   <option value="partner">Restaurante / parceiro</option><option value="pickup">Local de levantamento</option><option value="place">Destino da entrega</option>
   {extended&&<><option value="zone">Zona</option><option value="rider">Motoboy</option></>}
  </select></Field>
  <Field label="Nome"><Input name="label" required maxLength={100}/></Field>
  {kind==="rider"&&<Field label="Telefone, opcional"><Input name="phone" type="tel" autoComplete="off" placeholder="+245…" maxLength={24}/></Field>}
  {kind==="zone"&&<Field label="Taxa sugerida (FCFA)"><Input name="fee" type="number" step={1} min={0} max={2000000}/></Field>}
  {kind==="rider"||kind==="zone"?<Field label="Disponibilidade"><select name="active" className="h-10 w-full rounded-md border bg-background px-2"><option value="on">Disponível</option><option value="off">Indisponível</option></select></Field>:<input type="hidden" name="active" value="on"/>}
  </div>
  <Button disabled={busy} variant="outline">{busy?"A guardar…":"Guardar opção"}</Button><Notice state={state}/>
 </form>;
}
function Register({choices,today,extended}:{choices:Choice[];today:string;extended:boolean}){
 const [base,setBase]=useState("");
 const [settlement,setSettlement]=useState("rider_om");
 const deposit=settlement==="rider_om";
 const [fee,setFee]=useState("");
 const [rider,setRider]=useState("");
 const phone=choices.find(c=>c.id===rider)?.phone;
 const [service,setService]=useState("icomida");
 const [state,action,busy]=useActionState(saveOrder,current);
 const q=quote(Number(base));
 const list=(kind:Choice["kind"])=>choices.filter(c=>c.kind===kind&&c.active).map(c=>[c.id,c.label]);
 const kinds:Choice["kind"][]=["place","zone","rider"];
 const ready=kinds.every(k=>list(k).length>0)&&(service==="icomida"?list("partner").length>0:list("pickup").length>0);
 return <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
 <Card><CardHeader><CardTitle>Registar pedido</CardTitle></CardHeader><CardContent>
  <form action={action} className="space-y-4">
   <input type="hidden" name="service" value={service}/>
   <div role="group" aria-label="Serviço" className="flex flex-wrap gap-2">
   {services.map(([k,label])=><Button key={k} type="button" aria-pressed={service===k} variant="outline" className={service===k?green:""} onClick={()=>setService(k)}>{label}</Button>)}
   </div>
   {!ready&&<p className="rounded-md bg-amber-50 p-3 text-sm text-amber-950">Antes de registar pedidos, é preciso ter pelo menos um parceiro ou local de levantamento, destino, zona e motoboy disponível no catálogo.</p>}
   <div className="grid gap-3 sm:grid-cols-2">
    <Field label="Origem"><Pick name="channel" options={[["app","App INUNDE"],["fora_app","Fora da app"]]}/></Field>
    <Field label="Data da entrega"><Input name="day" type="date" defaultValue={today} max={today} required/></Field>
    {service==="icomida"?<Field label="Restaurante"><Pick key="food-partner" name="partner" options={list("partner")}/></Field>:<Field label="Parceiro (opcional)"><Pick key="other-partner" name="partner" options={list("partner")} required={false}/></Field>}
    <Field label={service==="icomida"?"Levantamento (por defeito: restaurante)":"Local de levantamento"}><Pick key={service} name="pickup" options={list("pickup")} required={service!=="icomida"}/></Field>
    <Field label="Destino"><Pick name="place" options={list("place")}/></Field>
    <Field label="Zona"><Pick name="zone" options={list("zone")} changed={id=>setFee(String(choices.find(c=>c.id===id)?.fee??""))}/></Field>
    <Field label="Motoboy disponível"><Pick name="rider" options={list("rider")} changed={setRider}/>{phone&&<a className="block underline" href={"tel:"+phone}>{phone}</a>}</Field>
    <Field label="Taxa de entrega (FCFA)"><Input name="fee" type="number" min={0} max={2000000} step={1} required value={fee} onChange={e=>setFee(e.target.value)}/></Field>
    <Field label="Conferência"><select name="settlement" value={settlement} onChange={e=>setSettlement(e.target.value)} className="h-10 w-full rounded-md border bg-background px-2"><option value="rider_om">Motoboy vai depositar</option><option value="no_rider_deposit">Sem depósito do motoboy</option></select></Field>
    {deposit&&<Field label="Montante base para depósito (FCFA)"><Input name="base" type="number" min={1} max={2000000} step={1} required value={base} onChange={e=>setBase(e.target.value)}/></Field>}
   </div>
   {deposit&&q&&<dl className="grid gap-3 rounded-xl bg-[#F7F8FA] p-4 text-sm sm:grid-cols-2" aria-live="polite">
    <div><dt>Cobertura de levantamento (regra INUNDE)</dt><dd className="font-semibold">{cfa(q.fee)}</dd></div>
    <div><dt>A conferir na conta INUNDE</dt><dd className="font-semibold">{cfa(q.total)}</dd></div>
    <div><dt>Custo de envio estimado</dt><dd className="font-semibold">{cfa(q.transferFee)}</dd></div>
    <div><dt>Total estimado do remetente</dt><dd className="font-semibold">{cfa(q.senderCost)}</dd></div>
   </dl>}
   <Button disabled={!ready||(deposit&&!q)||busy} className={green}>{busy?"A guardar…":"Registar entrega"}</Button><Notice state={state}/>
  </form>
 </CardContent></Card>
 <Card className="self-start"><CardHeader><CardTitle>Adicionar ao catálogo</CardTitle></CardHeader><CardContent><ChoiceEditor extended={extended}/></CardContent></Card>
 </div>;
}
function Check({row}:{row:Row}){
 const [state,action,busy]=useActionState(confirmDeposit,current);
 return <details className="rounded-lg border p-3">
 <summary className="cursor-pointer text-sm font-semibold">Confirmar / não encontrado</summary>
 <form action={action} className="mt-3 space-y-2">
  <input type="hidden" name="order" value={row.id}/>
  <Field label="Entrada na conta (0 se não encontrada)"><Input name="amount" type="number" step={1} min={0} max={2011200} required placeholder={String(row.missing??"")}/></Field>
  <Field label="Referência Orange Money"><Input name="reference" maxLength={100}/></Field>
  <Button className={green} disabled={busy} size="sm">Guardar validação</Button><Notice state={state}/>
 </form>
 </details>;
}
function ActivityTable({rows,finance=false}:{rows:Row[];finance?:boolean}){
 const [pg,page]=useState(0);
 const max=Math.max(0,Math.ceil(rows.length/25)-1);
 const p=Math.min(pg,max);
 if(!rows.length)return <p className="p-5 text-sm text-muted-foreground">Não há registos neste período.</p>;
 return <><Table>
  <TableHeader><TableRow>{["Data / serviço","Levantamento / destino","Motoboy / zona","Entrega","Esperado / recebido","Diferença","Estado",...(finance?["Validação"]:[])].map(h=><TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
  <TableBody>{rows.slice(p*25,p*25+25).map(r=><TableRow key={r.id}>
  <TableCell>{r.day}<br/><span className="text-xs text-muted-foreground">{r.service?labels[r.service]:"Não classificado"}{r.channel?(r.channel==="app"?" · App":" · Fora da app"):""}</span></TableCell>
  <TableCell>{r.pickup??r.partner}<br/><span className="text-xs text-muted-foreground">{r.place}</span></TableCell>
  <TableCell>{r.rider}<br/><span className="text-xs text-muted-foreground">{r.zone??"—"}</span></TableCell>
  <TableCell className="whitespace-nowrap">{cfa(r.delivery_fee)}</TableCell>
  <TableCell className="whitespace-nowrap">{cfa(r.expected)}<br/><span className="text-xs text-muted-foreground">Recebido: {cfa(r.received)}</span></TableCell>
  <TableCell className="whitespace-nowrap">{r.excess?("Excesso: "+cfa(r.excess)):cfa(r.missing)}</TableCell>
  <TableCell><Badge variant="outline" className={r.state==="Confirmado"?"border-emerald-300 bg-emerald-50 text-emerald-900":r.missing?"border-amber-300 bg-amber-50 text-amber-950":""}>{r.state}</Badge></TableCell>
  {finance&&<TableCell className="min-w-[220px]"><Check row={r}/></TableCell>}
  </TableRow>)}</TableBody>
 </Table>
 {max>0&&<div className="flex items-center justify-between p-3 text-sm">
  <Button size="sm" type="button" variant="outline" disabled={!p} onClick={()=>page(p-1)} aria-label="Página anterior"><ChevronLeft size={16}/></Button>
  <span>{p+1} de {max+1}</span>
  <Button size="sm" type="button" variant="outline" disabled={p>=max} onClick={()=>page(p+1)} aria-label="Página seguinte"><ChevronRight size={16}/></Button>
 </div>}</>;
}
export function Depositos({rows,choices,role,today,filters}:{rows:Row[];choices:Choice[];role:string;today:string;filters:ReturnType<typeof normalize>}){
 const extended=["admin","ceo","operations"].includes(role);
 const call=["admin","call_center"].includes(role);
 const finance=["admin","finance"].includes(role);
 const unchecked=rows.filter(r=>r.state==="A conferir");
 const pending=rows.filter(r=>["Não encontrado","Parcial"].includes(r.state)&&Number(r.missing)>0);
 const balance=new Map<string,number>();
 for(const row of pending)balance.set(row.rider,(balance.get(row.rider)??0)+(row.missing??0));
 const sum=(key:"delivery_fee"|"expected"|"received"|"missing"|"excess")=>rows.reduce((n,r)=>n+(r[key]??0),0);
 const query=new URLSearchParams(Object.entries({day:filters.day,period:filters.period,service:filters.service,rider:filters.rider,zone:filters.zone,state:filters.state,channel:filters.channel})).toString();
 return <div className="space-y-4">
 <Card><CardContent className="p-4">
 <form method="get" className="flex flex-wrap items-end gap-3">
 <Field label="Período"><select name="period" defaultValue={filters.period} className="h-10 rounded-md border bg-background px-2">{[["day","Diário"],["week","Semanal"],["month","Mensal"],["year","Anual"]].map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></Field>
 <Field label="Data de referência"><Input name="day" type="date" defaultValue={filters.day} required/></Field>
 <Field label="Serviço"><select name="service" defaultValue={filters.service} className="h-10 rounded-md border bg-background px-2"><option value="">Todos</option>{[...services,["historico","Histórico"]].map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></Field>
 <Field label="Motoboy"><select name="rider" defaultValue={filters.rider} className="h-10 max-w-48 rounded-md border bg-background px-2"><option value="">Todos</option>{Array.from(new Set([...choices.filter(c=>c.kind==="rider").map(c=>c.label),...rows.map(r=>r.rider),...(filters.rider?[filters.rider]:[])])).sort().map(v=><option key={v}>{v}</option>)}</select></Field>
 <Field label="Zona"><select name="zone" defaultValue={filters.zone} className="h-10 max-w-48 rounded-md border bg-background px-2"><option value="">Todas</option>{Array.from(new Set([...choices.filter(c=>c.kind==="zone").map(c=>c.label),...(filters.zone?[filters.zone]:[])])).sort().map(v=><option key={v}>{v}</option>)}</select></Field>
 <Field label="Estado"><select name="state" defaultValue={filters.state} className="h-10 rounded-md border bg-background px-2"><option value="">Todos</option>{states.map(v=><option key={v}>{v}</option>)}</select></Field>
 <Field label="Origem"><select name="channel" defaultValue={filters.channel} className="h-10 rounded-md border bg-background px-2"><option value="">Todas</option><option value="app">App</option><option value="fora_app">Fora da app</option></select></Field>
 <Button variant="outline">Filtrar</Button>
 </form></CardContent></Card>
 <Tabs defaultValue={filters.period==="day"?(call?"registo":finance?"finance":"report"):"report"} key={query}>
 <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
 {call&&<TabsTrigger value="registo"><Package className="mr-1 h-4 w-4"/> Call center</TabsTrigger>}
 {!call&&extended&&<TabsTrigger value="catalogo">Catálogo</TabsTrigger>}
 {finance&&<TabsTrigger value="finance"><ClipboardCheck className="mr-1 h-4 w-4"/> Finanças</TabsTrigger>}
 <TabsTrigger value="report">Relatórios</TabsTrigger><TabsTrigger value="tarifas"><Banknote className="mr-1 h-4 w-4"/> Tarifas</TabsTrigger>
 </TabsList>
 {call&&<TabsContent value="registo"><Register today={today} choices={choices} extended={extended}/></TabsContent>}
 {!call&&extended&&<TabsContent value="catalogo"><Card><CardHeader><CardTitle>Adicionar ao catálogo</CardTitle></CardHeader><CardContent><ChoiceEditor extended/></CardContent></Card></TabsContent>}
 {finance&&<TabsContent value="finance" className="space-y-4">
 <Card><CardHeader><CardTitle>Valores por regularizar no período</CardTitle></CardHeader><CardContent className="flex flex-wrap gap-3">
 {balance.size?Array.from(balance).sort((a,b)=>b[1]-a[1]).map(([r,n])=><Badge key={r} variant="outline">{r}: {cfa(n)}</Badge>):<span className="text-sm text-muted-foreground">Sem pendências neste filtro.</span>}
 </CardContent></Card><Card><CardHeader><CardTitle>A conferir pela equipa de Finanças</CardTitle></CardHeader><ActivityTable rows={unchecked} finance/></Card><Card><CardHeader><CardTitle>Verificados, por regularizar</CardTitle></CardHeader><ActivityTable rows={pending} finance/></Card></TabsContent>}
 <TabsContent value="report" className="space-y-4">
 <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
 {([["Entregas",String(rows.length)],["Taxas de entrega",cfa(sum("delivery_fee"))],["Esperado na conta",cfa(sum("expected"))],["Recebido",cfa(sum("received"))],["A conferir",String(unchecked.length)],["Por regularizar",cfa(sum("missing"))]]).map(([k,v])=><Card key={k}><CardContent className="px-4 py-4"><p className="text-xs font-medium text-muted-foreground">{k}</p><p className="mt-1 text-lg font-bold tabular-nums">{v}</p></CardContent></Card>)}
 </div>
 <Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><CardTitle>Relatório de entregas e depósitos</CardTitle>
 <Button asChild variant="outline"><a href={"/depositos/export?"+query}><Download className="mr-2 h-4 w-4"/> CSV para Excel</a></Button></div>
 <p className="text-sm text-muted-foreground">O histórico sem prova de depósito conta para entregas, mas não gera dívidas. Excedentes: {cfa(sum("excess"))}.</p></CardHeader><ActivityTable rows={rows}/></Card>
 </TabsContent>
 <TabsContent value="tarifas"><Card><CardHeader><CardTitle>Orange Money · escalões de levantamento</CardTitle>
 <p className="text-sm text-muted-foreground">A INUNDE soma a cobertura de levantamento à base. A previsão de 50 FCFA de envio só se aplica a transferências nacionais entre 500 e 1.500.000 FCFA e não é valor em falta na conta INUNDE.</p></CardHeader>
 <Table><TableHeader><TableRow><TableHead>Mínimo</TableHead><TableHead>Máximo</TableHead><TableHead>Tarifa</TableHead></TableRow></TableHeader><TableBody>{rates.map(([min,max,fee])=><TableRow key={min}><TableCell>{cfa(min)}</TableCell><TableCell>{cfa(max)}</TableCell><TableCell>{cfa(fee)}</TableCell></TableRow>)}</TableBody></Table>
 </Card></TabsContent>
 </Tabs></div>;
}