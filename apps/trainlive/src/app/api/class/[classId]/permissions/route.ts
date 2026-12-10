import {NextResponse} from 'next/server';
import {guardClass,privateError} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(_req:Request,{params}:{params:Promise<{classId:string}>}){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const staffId=auth.session.staffId;
 try{const permissions=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.enterprise_capabilities($1) AS result',[classId])).rows[0].result);return NextResponse.json({permissions},{headers:{'Cache-Control':'private, no-store'}})}catch(e){return privateError(e)}
}
