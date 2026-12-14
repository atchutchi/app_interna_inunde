export const rates: ReadonlyArray<readonly number[]>;
export function quote(base:number): {fee:number,total:number,transferFee:number|null,senderCost:number|null}|null;
export function periodBounds(date:string,period:string):{start:string,end:string};
export function csvCell(value:unknown):string;