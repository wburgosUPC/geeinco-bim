export const sum=(rows,key)=>rows.reduce((a,r)=>a+(Number(r[key])||0),0);
export const divide=(a,b)=>a==null||!b?null:a/b;
export const moneyRound=n=>Math.round((n+Number.EPSILON)*100)/100;
export const unique=xs=>[...new Set(xs.filter(x=>x!=null))].sort();
export function plannedValuation(data,f={},month=data.cutoff){
 if(data.key==='cachicadan'&&data.scheduleControl?.length&&!f.specialty?.length){
  const rows=data.scheduleControl.filter(r=>r.Fecha.slice(0,7)===month);
  return rows.length?moneyRound(sum(rows,'PlanConIGV')):null;
 }
 const parts=selectedParts(data,f),groups=unique(parts.map(r=>r.Componente));let found=false,total=0;
 for(const component of groups){
  const codes=new Set(parts.filter(r=>r.Componente===component).map(r=>r.Codigo));
  const rows=data.schedule.filter(r=>codes.has(r.Codigo)&&r.Fecha.slice(0,7)===month);
  if(!rows.length)continue;found=true;
  const budget=data.budget.filter(r=>r.Componente===component&&match({specialty:r.Especialidad},f,['specialty']));
  const direct=sum(budget,'Directo'),plan=sum(rows,'PlanMes');
  const sub=plan+moneyRound(plan*(divide(sum(budget,'GG'),direct)||0))+moneyRound(plan*(divide(sum(budget,'Utilidad'),direct)||0));
  total+=sub+moneyRound(sub*.18);
 }
 return found?moneyRound(total):null;
}
export function monthlyMaterials(data,f={}){
 const plan=data.resources.filter(r=>r.type==='Materiales'&&(data.key!=='simon'||data.costsByComponent||r.component==='II · Plan de contingencia')&&match(r,f,['component']));
 const costs=data.costs.filter(r=>(!data.costsByComponent||match({component:r.Componente},f,['component']))&&['Gasto en Compras (OC/OP/OS)','Costo de Materiales de Almacén'].includes(r.Concepto));
 const months=unique([...plan.map(r=>r.month),...costs.map(r=>r.Fecha.slice(0,7))]);
 const last=data.costCutoff||unique(costs.map(r=>r.Fecha.slice(0,7))).at(-1);
 return months.map(month=>{const c=costs.filter(r=>r.Fecha.slice(0,7)===month);const purchases=c.filter(r=>r.Concepto==='Gasto en Compras (OC/OP/OS)');const warehouse=c.filter(r=>r.Concepto==='Costo de Materiales de Almacén');const planned=sum(plan.filter(r=>r.month===month),'cost'),purchased=purchases.length?sum(purchases,'Base'):null,bought=c.length?sum(c,'Base'):null;return {month,planned,bought,purchased,warehouse:warehouse.length?sum(warehouse,'Base'):null,difference:bought==null?null:bought-planned,planAccum:sum(plan.filter(r=>r.month<=month),'cost'),buyAccum:month<=last?sum(costs.filter(r=>r.Fecha.slice(0,7)<=month),'Base'):null};}).filter(r=>!f.month?.length||f.month.includes(r.month));
}
export function match(row,f,keys=['month','component','category','specialty','resource','unit']){return keys.every(k=>!f[k]?.length||f[k].includes(row[k]));}
export function monthlyEquipment(data,f={}){
 const plan=data.resources.filter(r=>r.type==='Equipos'&&(data.key!=='simon'||data.costsByComponent||r.component==='II · Plan de contingencia')&&match(r,f,['component']));
 const costs=data.costs.filter(r=>r.Area==='EQUIPOS Y MAQUINARIA'&&(!data.costsByComponent||match({component:r.Componente},f,['component']))),last=data.costCutoff||unique(costs.map(r=>r.Fecha.slice(0,7))).at(-1);
 return unique([...plan.map(r=>r.month),...costs.map(r=>r.Fecha.slice(0,7))]).map(month=>{
  const c=costs.filter(r=>r.Fecha.slice(0,7)===month),planned=sum(plan.filter(r=>r.month===month),'cost'),bought=c.length?sum(c,'Base'):null;
  return {month,planned,bought,purchased:c.length?sum(c.filter(r=>r.Concepto==='Compras de Equipos'),'Base'):null,fuel:c.length?sum(c.filter(r=>r.Concepto==='Combustible'),'Base'):null,other:c.length?sum(c.filter(r=>!['Compras de Equipos','Combustible'].includes(r.Concepto)),'Base'):null,difference:bought==null?null:bought-planned,planAccum:sum(plan.filter(r=>r.month<=month),'cost'),buyAccum:month<=last?sum(costs.filter(r=>r.Fecha.slice(0,7)<=month),'Base'):null};
 }).filter(r=>!f.month?.length||f.month.includes(r.month));
}
export function laborData(data,f={}){
 const plan=data.resources.filter(r=>r.type==='Mano de Obra'&&match(r,f));
 const real=data.labor.filter(r=>match(r,f,['month','component','category']));
 // Payroll has no specialty, resource or unit detail. Never manufacture that allocation.
 const actual=Object.keys(f).some(k=>['specialty','resource','unit'].includes(k)&&f[k]?.length)?[]:real;
 const result={planCost:sum(plan,'cost'),planHH:sum(plan.filter(r=>r.unit.toUpperCase()==='HH'),'qty'),realCost:actual.length?sum(actual,'cost'):null,realHH:actual.length?sum(actual,'hh'):null};
 return {...result,planRate:divide(sum(plan.filter(r=>r.unit.toUpperCase()==='HH'),'cost'),result.planHH),realRate:divide(result.realCost,result.realHH),plan,real:actual};
}
export function monthlyLabor(data,f={}){return unique([...data.resources.filter(r=>r.type==='Mano de Obra'&&match(r,{...f,month:[]})).map(r=>r.month),...data.labor.filter(r=>match(r,{...f,month:[]},['component','category'])).map(r=>r.month)]).filter(m=>!f.month?.length||f.month.includes(m)).map(month=>({month,...laborData(data,{...f,month:[month]})}));}
export function selectedParts(data,f){return data.parts.filter(r=>match({component:r.Componente,specialty:r.Especialidad},f,['component','specialty']));}
export function finance(data,f,cut){
 const parts=selectedParts(data,f),codes=new Set(parts.map(r=>r.Codigo));
 const budget=data.budget.filter(r=>match({component:r.Componente,specialty:r.Especialidad},f,['component','specialty']));
 const closures=data.closures.filter(r=>codes.has(r.code)&&r.month===cut);
 const plan=data.schedule.filter(r=>codes.has(r.Codigo)&&r.Fecha.slice(0,7)<=cut);
 const ev=closures.length?sum(closures,'accum'):null,pv=data.key==='cachicadan'&&data.scheduleControl?.length&&!f.specialty?.length?sum(data.scheduleControl.filter(r=>r.Fecha.slice(0,7)<=cut),'PlanMes'):(plan.length?sum(plan,'PlanMes'):null);
 const groups=unique(parts.map(r=>r.Componente));let gross=0,periodGross=0;
 for(const c of groups){const cc=new Set(parts.filter(r=>r.Componente===c).map(r=>r.Codigo));const b=budget.filter(r=>r.Componente===c);const close=closures.filter(r=>cc.has(r.code));const direct=sum(b,'Directo');const gg=divide(sum(b,'GG'),direct)||0,util=divide(sum(b,'Utilidad'),direct)||0;
  const convert=x=>{const sub=x+moneyRound(x*gg)+moneyRound(x*util);return sub+moneyRound(sub*.18)};
  gross+=convert(sum(close,'accum'));periodGross+=convert(sum(close,'period'));
 }
 const approved=!f.component?.length&&!f.specialty?.length?data.approvedGross?.find(r=>r.month===cut):null;
 return {parts,budget,ev,pv,gross:approved?.accum??(closures.length?moneyRound(gross):null),periodGross:approved?.period??(closures.length?moneyRound(periodGross):null),bac:sum(parts,'Presupuesto'),total:sum(budget,'Total'),spi:divide(ev,pv),sv:ev!=null&&pv!=null?ev-pv:null};
}

export function forecast(data,f={},cut=data.cutoff){
 const component='II · Plan de contingencia';
 const comparable=!f.specialty?.length && (data.costsByComponent ? true : data.key==='simon' ? (!f.component?.length || f.component.length===1&&f.component[0]===component) : data.key==='cachicadan' ? (!f.component?.length || f.component.length===1&&f.component[0]==='Pavimentación Cachicadán') : !f.component?.length);
 const scope=data.costsByComponent?(f.component?.length?f.component.join(' + '):'Total de obra'):data.key==='simon'?'Plan de contingencia':'Total de obra';
 const scoped=data.key==='simon'&&!data.costsByComponent?{...f,component:[component]}:f;
 const fin=finance(data,scoped,cut);
 const records=data.costs.filter(r=>(!data.costsByComponent||match({component:r.Componente},f,['component']))&&(data.acIncludesIndirect||r.Tipo==='Operativo')&&r.Fecha.slice(0,7)<=cut);
 const lastCost=data.costCutoff||unique(data.costs.filter(r=>(data.acIncludesIndirect||r.Tipo==='Operativo')).map(r=>r.Fecha.slice(0,7))).at(-1);
 const ac=comparable&&cut<=data.cutoff&&cut<=lastCost&&records.length?sum(records,'Base'):null;
 const bac=comparable?fin.bac:null,ev=comparable?fin.ev:null;
 const cpi=ac>0&&ev>0?ev/ac:null;
 const eac=bac>0&&ev>0&&ev<=bac&&cpi>0?ac+(bac-ev)/cpi:null;
 return {scope,bac,ev,ac,cpi,eac,variance:eac==null?null:eac-bac};
}
