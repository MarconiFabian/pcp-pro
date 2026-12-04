import {stockKey,saveStock} from './stock-model.js';
// Quantities transcribed from the user's fluid/area survey. Zero cells have no scope.
const locals=['EL. 0,00','2º Piso HT','Reator HT','Condensador HT','Filtragem 12"','Tancagem'];
const rows=[['AID',30,85,100,0,0,110.45],['APO',35,0,65,50,5,150],['GEX',0,75,100,45,25,0],['DRE',25,45,88,55,0,0],['ARE',25,35,35,0,0,64.37],['ACI',5,0,0,30,0,160],['VAP',0,0,75,0,0,38.25],['XSS',8,7,0,0,0,65.92],['ARI',0,0,0,21.77,0,51.61],['ARP',5,15,10,0,5,23.31],['BSC',0,0,0,0,0,57.61],['XSL',30.63,2.5,2.5,0,0,0],['AQT',0,0,0,0,0,22.75],['CCO',0,7,11.35,0,0,0],['ATO',0,0,0,13.73,0,0],['ARC',0,0,0,0,0,6.67]];
export const tubingSurvey=rows.flatMap(([fluid,...quantities])=>quantities.flatMap((qty,i)=>qty>0?[{type:'Tubulação',fluid,front:i===5?'Tancagem':'HT',local:locals[i],tag:'',unit:'m',qty,weight:1,start:'',end:''}]:[]));
export function importTubingSurvey(sheet){const keys=new Set((sheet.planningStocks||[]).map(stockKey));let added=0;for(const a of tubingSurvey)if(!keys.has(stockKey(a))){saveStock(sheet,a);keys.add(stockKey(a));added++;}return added;}
