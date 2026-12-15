import { locale, t } from "../../i18n";
import type { WorkspaceRefresh } from "../../model";
import { useRef, useState } from "react";
import { Button, Drawer } from "@mantine/core";
import { type Editor, type Row, type Workspace, done, percent } from "../../model";
import { Meter } from "../../Dashboard";
import { Empty } from "../../Common";
import { RecordEditor } from "../../RecordEditor";
import { TicketSummary } from "../tickets/TicketSummary";
import { ticketsForMilestone } from "../tickets/milestone";
import "./directory.css";
import { RoleBars, type RoleLoad } from "../charts/RoleBars";
import { MeterBar } from "../charts/MeterBar";
import { ChartCard, DataTable } from "../charts/BI";
import { MilestoneTimeline, LeadBeads, type MilestoneSpan } from "../charts/MilestoneCharts";
import { beadGroups, medianOf } from "../charts/chart-math";
import { StatusBar } from "../charts/primitives";
export function Directory({kind,db,rows,edit,milestone,refresh}:{kind:"roles"|"milestones";db:Workspace;rows:Row[];edit:(editor:Editor)=>void;milestone:(id:string)=>void;refresh?:WorkspaceRefresh}) {
 const [selected,setSelected]=useState<Row|null>(null),[linked,showLinked]=useState(false);
 const opener=useRef<HTMLButtonElement|null>(null);
 const projectTickets=(row:Row)=>db.tickets.filter(ticket=>ticket.project===row.project);
 const related=(row:Row)=>kind==="milestones"?ticketsForMilestone(db.tickets,row):db.tickets.filter(ticket=>ticket.project===row.project&&ticket.role===row.id);
 function select(row:Row,button:HTMLButtonElement) {if(!window.dispatchEvent(new Event("agentboard:before-navigate",{cancelable:true})))return;opener.current=button;setSelected(row);showLinked(false);}
 function close(){setSelected(null);showLinked(false);requestAnimationFrame(()=>opener.current?.focus());}
 if(!rows.length)return <Empty>{t("No matching records.")}</Empty>;
 const loads:RoleLoad[]=kind==="roles"?rows.map(row=>{const t=related(row);return {role:row.name,build:t.filter(x=>x.work_type==="BUILD").length,bug:t.filter(x=>x.work_type==="BUG").length,other:t.filter(x=>x.work_type!=="BUILD"&&x.work_type!=="BUG").length};}):[];
 const linkedTotal=loads.reduce((n,r)=>n+r.build+r.bug+r.other,0),top=[...loads].sort((a,b)=>(b.build+b.bug+b.other)-(a.build+a.bug+a.other))[0],idle=loads.filter(r=>!(r.build+r.bug+r.other)).length;
 const leadHours=(t:Row)=>(Date.parse(t.updated_at||"")-Date.parse(t.created_at||""))/3600000;
 const spans:MilestoneSpan[]=kind==="milestones"?rows.map(row=>{const t=related(row);const d=t.filter(x=>x.status==="Done");return {id:row.id,name:row.name,start:Math.min(...t.map(x=>Date.parse(x.created_at||""))),end:Math.max(...t.map(x=>Date.parse(x.updated_at||x.created_at||""))),done:d.length,total:t.length,median:medianOf(d.map(leadHours))};}).sort((a,b)=>a.start-b.start):[];
 const allDone=spans.flatMap(sp=>related(rows.find(r=>r.id===sp.id)!).filter(x=>x.status==="Done").map(leadHours)).filter(Number.isFinite);
 const overallMedian=medianOf(allDone),biggestBatch=spans.map(sp=>({sp,b:[...beadGroups(related(rows.find(r=>r.id===sp.id)!).filter(x=>x.status==="Done").map(leadHours))].sort((a,b)=>b.count-a.count)[0]})).filter(x=>x.b).sort((a,b)=>b.b.count-a.b.count)[0];
 const fmtH=(h:number)=>h<1?t("{n} min", { n: Math.round(h*60) }):t("{n} h", { n: h.toFixed(h<10?1:0) });
 return <>{kind==="milestones"&&spans.some(sp=>sp.total)&&<details className="report-fold"><summary>{t("Milestone analysis")}</summary><div className="milestone-charts">
   <ChartCard title={t("Timeline")} insight={t("Each bar runs from the first ticket filed to the last update; the fill shows how much is done.")}
     table={<DataTable head={["Milestone","First ticket","Last update","Done"].map(key => t(key))} rows={spans.filter(sp=>sp.total).map(sp=>[sp.name,new Date(sp.start).toLocaleString(locale()),new Date(sp.end).toLocaleString(locale()),`${sp.done}/${sp.total}`])}/>}>
     <MilestoneTimeline spans={spans} onOpen={id=>milestone(id)}/>
   </ChartCard>
   <ChartCard title={t("Time from filing to last update")} insight={overallMedian===null?t("No done tickets yet."):t("Half of done tickets reached their last update within {time}.", { time: fmtH(overallMedian) }) + (biggestBatch && biggestBatch.b.count > 1 ? t(" The largest batch: {count} {name} tickets at {time}.", { count: biggestBatch.b.count, name: biggestBatch.sp.name, time: fmtH(biggestBatch.b.value) }) : "")}
     table={<DataTable head={["Milestone","Done tickets","Median","Longest"].map(key => t(key))} rows={spans.filter(sp=>sp.done).map(sp=>{const h=related(rows.find(r=>r.id===sp.id)!).filter(x=>x.status==="Done").map(leadHours).filter(Number.isFinite);return [sp.name,h.length,sp.median===null?"–":fmtH(sp.median),h.length?fmtH(Math.max(...h)):"–"];})}/>}>
     <LeadBeads rows={spans.map(sp=>({name:sp.name,hours:related(rows.find(r=>r.id===sp.id)!).filter(x=>x.status==="Done").map(leadHours).filter(Number.isFinite)}))}/>
     <p className="cv-note">{t("Each bead is one or more tickets that reached their last update after the same time; the number is how many. The dark tick is the median. Log scale. Tickets have no completion time, so this is time to last update.")}</p>
   </ChartCard>
 </div></details>}{kind==="roles"&&linkedTotal>0&&top&&<details className="report-fold"><summary>{t("Role workload")}</summary><div className="role-chart"><RoleBars rows={loads} title={t("Who carries the work")} insight={t("{role} carries {count} of {total} linked tickets.", { role: top.role, count: top.build+top.bug+top.other, total: linkedTotal }) + (idle ? t(" {count} {unit} none.", { count: idle, unit: idle === 1 ? "role has" : "roles have" }) : "")}/></div></details>}
 <div className={"directory-layout"+(selected?" is-expanded":"")}><div className="directory-cards">{rows.map(row=>{const tickets=related(row);return <article className="directory-card" key={row.id} data-selected={selected?.id===row.id||undefined}>
   <h2><button className="plain" aria-pressed={selected?.id===row.id} onClick={event=>kind==="roles"?select(row,event.currentTarget):edit({kind,row})}>{row.name}</button></h2>
   {kind==="roles"?<><p className="role-charter">{row.instructions?.trim()||t("No instructions recorded")}</p>
     {projectTickets(row).length > 0 && <div className="role-share"><MeterBar value={tickets.length} total={projectTickets(row).length} label={t("{name} share of project tickets", { name: row.name })}/><span><b>{tickets.length}</b> {t("linked {unit}", { unit: tickets.length === 1 ? "ticket" : "tickets" })} · {projectTickets(row).length?Math.round(100*tickets.length/projectTickets(row).length):0}%</span></div>}</>:<><p>{tickets.length?t("{count} of {total} tickets done · {percent}%", { count: done(tickets), total: tickets.length, percent: percent(tickets) }):t("Progress pending")}</p><StatusBar counts={Object.fromEntries(["Done","In progress","Blocked","Planned"].map(st=>[st,tickets.filter(t=>t.status===st).length]))} label={t("{name} ticket status", { name: row.name })}/>
   {done(tickets)>0&&<small className="milestone-median">{(()=>{const m=medianOf(tickets.filter(t=>t.status==="Done").map(leadHours));return m===null?t("No done tickets yet"):t("Median time to last update {time}", { time: fmtH(m) });})()}</small>}<button className="link" onClick={()=>milestone(row.id)}>{t("View {count} tickets →", { count: tickets.length })}</button></>}
 </article>;})}</div>
 {selected&&<section className="directory-detail"><header><h2>{selected.name}</h2><button className="link" onClick={()=>showLinked(true)}>{t("View linked tickets ({count})", { count: related(selected).length })}</button><Button variant="default" size="xs" onClick={()=>{if(window.dispatchEvent(new Event("agentboard:before-navigate",{cancelable:true})))close();}}>{t("Close details")}</Button></header>
 <RecordEditor key={selected.id} inline db={db} editor={{kind:"roles",row:selected}} scope={selected.project||""} close={close} open={edit} refresh={refresh||(async()=>{})}/>
 <Drawer opened={linked} onClose={()=>showLinked(false)} title={t("Linked tickets · {name}", { name: selected.name })} position="right" size="min(520px,95vw)" closeButtonProps={{"aria-label":t("Close linked tickets")}}>
 {related(selected).map(ticket=><div className="log" key={ticket.id}><TicketSummary db={db} ticket={ticket} open={row=>edit({kind:"tickets",row})} metadata="none" status/></div>)}{!related(selected).length&&<Empty>{t("No linked tickets.")}</Empty>}
 </Drawer></section>}
 </div></>;
}
