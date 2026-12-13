export const rates: ReadonlyArray<readonly number[]>;
export function quote(base:number): {fee:number,total:number,transferFee:number,senderCost:number}|null;
export function periodBounds(date:string,period:string):{start:string,end:string};
export function csvCell(value:unknown):string;