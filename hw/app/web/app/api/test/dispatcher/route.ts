import {Pool} from 'pg';import {testApiAllowed} from '../../../../lib/auth';
const g=globalThis as typeof globalThis&{__sitegatePgPool?:Pool};
export async function POST(req:Request){if(!testApiAllowed(req.headers.get('x-test-key')))return Response.json({error:'forbidden'},{status:403});const {paused}=await req.json();await (g.__sitegatePgPool??=new Pool({connectionString:process.env.DATABASE_URL})).query('UPDATE dispatcher_state SET paused=$1 WHERE id=1',[Boolean(paused)]);return Response.json({ok:true,paused:Boolean(paused)})}
