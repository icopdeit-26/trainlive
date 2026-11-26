import {NextResponse} from 'next/server';
import {z} from 'zod';
import {guardClass,privateError} from '@/lib/api';
import {transaction} from '@/lib/db';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req:Request,{params}:{params:Promise<{classId:string}>}){
 const {classId}=await params;const auth=await guardClass(classId,'staff');
 if(auth.response)return auth.response;
 if(auth.session?.kind!=='staff')return NextResponse.json({error:'forbidden'},{status:403});
 const raw=new URL(req.url).searchParams.get('passingGrade')??'75';
 const grade=z.string().regex(/^\d{1,3}$/).transform(Number).pipe(z.number().int().min(0).max(100)).safeParse(raw);
 if(!grade.success)return NextResponse.json({error:'Passing grade tidak valid'},{status:400});
 const staffId=auth.session.staffId;
 try{const result=await transaction({classId,staffId},async db=>(await db.query('SELECT trainlive.assessment_overview($1,$2) AS result',[classId,grade.data])).rows[0].result);return NextResponse.json(result,{headers:{'Cache-Control':'private, no-store'}})}catch(e){return privateError(e)}
}
