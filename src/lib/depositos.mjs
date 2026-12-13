export const rates = Object.freeze([
  [1,2500,125],[2501,5000,250],[5001,10000,350],[10001,15000,450],
  [15001,25000,550],[25001,50000,1050],[50001,100000,1600],
  [100001,250000,1900],[250001,500000,3200],[500001,1000000,6400],
  [1000001,1500000,9600],[1500001,2000000,11200],
].map(Object.freeze));
export function quote(base) {
  if (!Number.isInteger(base)) return null;
  const rate = rates.find(([min,max]) => base>=min && base<=max);
  if (!rate) return null;
  const total=base+rate[2];
  const transferFee=total>=500&&total<=1500000?50:null;
  return {fee:rate[2],total,transferFee,senderCost:transferFee===null?null:total+transferFee};
}
export function periodBounds(date, period) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Data inválida");
  const start = new Date(date+"T00:00:00Z");
  const fmt = d=>d.toISOString().slice(0,10);
  if (!Number.isFinite(+start)||fmt(start)!==date) throw new Error("Data inválida");
  if (period==="week") start.setUTCDate(start.getUTCDate()-((start.getUTCDay()+6)%7));
  if (period==="month"||period==="year") start.setUTCDate(1);
  if (period==="year") start.setUTCMonth(0);
  const end = new Date(start);
  if (period==="year") end.setUTCFullYear(end.getUTCFullYear()+1);
  else if (period==="month") end.setUTCMonth(end.getUTCMonth()+1);
  else end.setUTCDate(end.getUTCDate()+(period==="week"?7:1));
  return {start:fmt(start), end:fmt(end)};
}
export function csvCell(value) {
  const s = String(value ?? "");
  return '"'+((typeof value === "string" && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s))?"'":"")+s.replaceAll('"','""')+'"';
}