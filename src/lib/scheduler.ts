import type { Member, Service, Assignment } from './junta-types';
export interface Slot {service_id:string; date:string; function_id:string; member_id:string|null; warning:string|null}
interface Options {month:string; members:Member[]; services:Service[]; unavailable:{user_id:string;date:string}[]; history:Pick<Assignment,'member_id'|'date'>[]}
export function generateSchedule({month,members,services,unavailable,history}:Options):Slot[] {
 const active=members.filter(m=>m.active), slots:Slot[]=[];
 const counts=new Map<string,number>(), last=new Map<string,string>(), today=new Map<string,Set<string>>();
 for(const a of history) if(a.member_id){last.set(a.member_id, [last.get(a.member_id)??'',a.date].sort().at(-1)??''); if(a.date.startsWith(month)) counts.set(a.member_id,(counts.get(a.member_id)??0)+1);}
 const [year,mon]=month.split('-').map(Number); if(!year||!mon) throw new Error('Mês inválido');
 for(let day=1;day<=new Date(year,mon,0).getDate();day++) {
 const dt=new Date(year,mon-1,day,12), date=`${month}-${String(day).padStart(2,'0')}`;
 const events=services.filter(s=>s.active&&(s.event_date?s.event_date===date:s.weekday===dt.getDay())).sort((a,b)=>a.time.localeCompare(b.time));
 for(const s of events) {
 const demands=s.demands as Record<string,number>; const used=new Set<string>();
 const eligible=(m:Member,f:string,allowDouble:boolean)=>m.function_ids.includes(f)&&!used.has(m.id)&&!unavailable.some(u=>u.user_id===m.user_id&&u.date===date)&&(m.monthly_limit===null||(counts.get(m.id)??0)<m.monthly_limit)&&(allowDouble||!today.get(date)?.has(m.id))&&!(m.link_rule==='apart'&&m.linked_member_id&&today.get(date)?.has(m.linked_member_id))&&!active.some(o=>o.link_rule==='apart'&&o.linked_member_id===m.id&&today.get(date)?.has(o.id));
 const assign=(m:Member,f:string,warning:string|null)=>{slots.push({service_id:s.id,date,function_id:f,member_id:m.id,warning});used.add(m.id);counts.set(m.id,(counts.get(m.id)??0)+1);last.set(m.id,date); const set=today.get(date)??new Set<string>();set.add(m.id);today.set(date,set);};
 for(const [fn,quantity] of Object.entries(demands)) for(let i=0;i<quantity;i++) {
 if(slots.filter(x=>x.date===date&&x.service_id===s.id&&x.function_id===fn).length>=quantity) break;
 let chosen:Member|undefined, pair:Member|undefined, pairFn:string|undefined, double=false;
 for(const allow of [false,true]) {
 const candidates=active.filter(m=>eligible(m,fn,allow)).sort((a,b)=>(counts.get(a.id)??0)-(counts.get(b.id)??0)||(last.get(a.id)??'').localeCompare(last.get(b.id)??'')||a.id.localeCompare(b.id));
 for(const m of candidates){
 const linked=m.link_rule==='together'?active.find(o=>o.id===m.linked_member_id):active.find(o=>o.link_rule==='together'&&o.linked_member_id===m.id);
 if(linked&&!used.has(linked.id)) {
 const target=Object.entries(demands).find(([f,q])=>eligible(linked,f,allow)&&slots.filter(x=>x.date===date&&x.service_id===s.id&&x.function_id===f).length+(f===fn?1:0)<q);
 if(!target) continue; pair=linked; pairFn=target[0];
 } else {pair=undefined;pairFn=undefined;}
 chosen=m;double=allow;break;
 } if(chosen) break;
 }
 if(chosen){assign(chosen,fn,double?'Dois cultos no mesmo dia: não havia alternativa.':null); if(pair&&pairFn) assign(pair,pairFn,double?'Vínculo mantido em segundo culto.':null);}
 else slots.push({service_id:s.id,date,function_id:fn,member_id:null,warning:'Vaga não preenchida: nenhum membro atende às regras.'});
 }
 }
 }
 return slots;
}
export function assignmentWarnings(member:Member,date:string,functionId:string,data:{assignments:Assignment[];availability:{user_id:string;date:string}[];assignmentId?:string}) {
 const others=data.assignments.filter(a=>a.id!==data.assignmentId), warnings:string[]=[];
 if(!member.active) warnings.push('Membro inativo');
 if(!member.function_ids.includes(functionId)) warnings.push('Função não habilitada');
 if(data.availability.some(a=>a.user_id===member.user_id&&a.date===date)) warnings.push('Membro indisponível nesta data');
 if(others.some(a=>a.date===date&&a.member_id===member.id)) warnings.push('Já escalado no mesmo dia');
 if(member.monthly_limit!==null&&others.filter(a=>a.member_id===member.id&&a.date.slice(0,7)===date.slice(0,7)).length>=member.monthly_limit) warnings.push('Limite mensal atingido');
 if(member.link_rule==='apart'&&others.some(a=>a.date===date&&a.member_id===member.linked_member_id)) warnings.push('Vínculo impede servir no mesmo dia');
 if(member.link_rule==='together'&&!others.some(a=>a.date===date&&a.member_id===member.linked_member_id)) warnings.push('Pessoa vinculada não está escalada nesta data');
 return warnings;
}
