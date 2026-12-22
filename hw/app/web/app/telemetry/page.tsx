import {cookies} from "next/headers";import {redirect} from "next/navigation";import {Pool} from "pg";import {SESSION_COOKIE,hashSessionToken,toPrincipal} from "../../lib/auth";import {can} from "../../lib/access";
import AutoRefresh from "./AutoRefresh";
export const dynamic = "force-dynamic";
const g=globalThis as typeof globalThis&{__sitegatePgPool?:Pool};
// GPU group of an upstream address: ports 81xx = GPU 0, 82xx = GPU 1 (DESIGN.md). Comma lists (NGINX retries) count each address.
function group(addr:string){const m=/:(\d{2})\d{2}\b/.exec(addr);return m?.[1]==="81"?"GPU 0 (8101-8104)":m?.[1]==="82"?"GPU 1 (8201-8204)":"other";}
const UP_WINDOW_S=10;
export default async function Telemetry(){
  const t=(await cookies()).get(SESSION_COOKIE)?.value;if(!t)redirect("/login");
  const p=g.__sitegatePgPool??=new Pool({connectionString:process.env.DATABASE_URL});
  const {rows:u}=await p.query("SELECT u.id,u.username,u.role,u.unit_code FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now()",[hashSessionToken(t)]);
  if(!can(u[0]&&toPrincipal(u[0]),"view_telemetry"))redirect("/login");
  const {rows}=await p.query("SELECT count(*)::int pending FROM items WHERE status IN ('QUEUED','PROCESSING')");
  const {rows:s}=await p.query("SELECT upstream,response_count,extract(epoch from now()-last_ok_at)::float ok_age FROM upstream_stats ORDER BY upstream");
  const groups=new Map<string,{count:number;age:number|null}>();
  for(const x of s){for(const a of String(x.upstream).split(",").map((v:string)=>v.trim()).filter(Boolean)){const k=group(a);const cur=groups.get(k)??{count:0,age:null};cur.count+=Number(x.response_count);const age=x.ok_age==null?null:Number(x.ok_age);if(age!=null&&(cur.age==null||age<cur.age))cur.age=age;groups.set(k,cur);}}
  const mode=process.env.AI_MODE||"mock";const tag=process.env.STUDENT_TAG||"hw-9a-3j9y6x";const commit=(process.env.BUILD_COMMIT||process.env.GIT_COMMIT||"unknown").slice(0,7);const utc=new Date().toISOString().replace(/\.\d{3}Z$/,"Z");const inst=mode==="gpu"?(process.env.VAST_INSTANCE_ID||"unknown"):"";
  return <section><AutoRefresh/><h1>สถานะระบบ</h1><p>งานค้าง: <b data-testid="telemetry-pending">{rows[0].pending}</b></p>
  <h2>กลุ่ม GPU</h2><table data-testid="telemetry-groups"><thead><tr><th>กลุ่ม</th><th>สถานะ</th><th>คำตอบสะสม</th><th>ตอบสำเร็จล่าสุด (วินาทีก่อน)</th></tr></thead><tbody>
  {["GPU 0 (8101-8104)","GPU 1 (8201-8204)"].map(k=>{const v=groups.get(k);const up=v?.age!=null&&v.age<=UP_WINDOW_S;return <tr key={k} data-testid="telemetry-group" data-group={k} data-state={up?"up":"down"}><td>{k}</td><td><b style={{color:up?"#1a7f37":"#cf222e"}}>{up?"up":"down"}</b></td><td>{v?.count??0}</td><td>{v?.age==null?"—":v.age.toFixed(1)}</td></tr>})}
  </tbody></table><p style={{fontSize:12}}>up = กลุ่มตอบสำเร็จภายใน {UP_WINDOW_S} วินาทีล่าสุด</p>
  <h2>Upstream</h2><ul>{s.map(x=><li key={x.upstream}>{x.upstream}: {x.response_count} responses</li>)}</ul>
  <footer className="sg-stamp" data-testid="build-stamp" data-student-tag={tag} data-ai-mode={mode} data-commit={commit} data-utc={utc} data-instance-id={inst||undefined}><span>{tag}</span> · <span>AI_MODE={mode}</span> · <span>commit {commit}</span> · <span>{utc} UTC</span>{mode==="gpu"?<> · <span>vast instance {inst}</span></>:null}</footer></section>}
