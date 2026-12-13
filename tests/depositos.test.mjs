import {test} from "node:test";
import assert from "node:assert/strict";
import {rates,quote,periodBounds,csvCell} from "../src/lib/depositos.mjs";
test("tarifa somada e limites inclusivos dos 12 escalões",()=>{
  assert.equal(rates.length,12);
  for(const [min,max,fee] of rates) for(const n of [min,max]) {
    const total=n+fee; const estimate=total>=500&&total<=1500000;
    assert.deepEqual(quote(n),{fee,total,transferFee:estimate?50:null,senderCost:estimate?total+50:null});
  }
  assert.equal(quote(374).transferFee,null);
  assert.equal(quote(375).transferFee,50);
  assert.equal(quote(1490400).transferFee,50);
  assert.equal(quote(1490401).transferFee,null);
  assert.deepEqual(quote(1750),{fee:125,total:1875,transferFee:50,senderCost:1925});
  for(const n of [0,-1,2500.5,NaN,2000001]) assert.equal(quote(n),null);
});
test("períodos em Bissau, incluindo viragem de ano e semana",()=>{
  assert.deepEqual(periodBounds("2027-01-01","week"),{start:"2026-12-28",end:"2027-01-04"});
  assert.deepEqual(periodBounds("2026-12-13","year"),{start:"2026-01-01",end:"2027-01-01"});
  assert.deepEqual(periodBounds("2028-02-29","month"),{start:"2028-02-01",end:"2028-03-01"});
  assert.deepEqual(periodBounds("2028-02-29","day"),{start:"2028-02-29",end:"2028-03-01"});
  assert.throws(()=>periodBounds("2026-02-30","day"));
});
test("exportação não executa texto como fórmula",()=>{
  assert.equal(csvCell(' =1+1'),'"\' =1+1"');
  assert.equal(csvCell('A"B'),'"A""B"');
  assert.equal(csvCell(-12),'"-12"');
});