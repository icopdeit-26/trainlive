import {NextResponse} from 'next/server';
import {guardClass,privateError} from '@/lib/api';
import {transaction} from '@/lib/db';
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import QRCode from 'qrcode';
import {z} from 'zod';
import {readFile,stat} from 'node:fs/promises';
import {createRequire} from 'node:module';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Certificate={number:string;name:string;title:string;issuedAt:string};
export async function GET(_req:Request,{params}:{params:Promise<{classId:string;certificateId:string}>}){
 const {classId,certificateId}=await params;
 if(!z.string().uuid().safeParse(certificateId).success)return NextResponse.json({error:'invalid certificate'},{status:400});
 const auth=await guardClass(classId);if(auth.response)return auth.response;
 const s=auth.session;if(!s)return NextResponse.json({error:'forbidden'},{status:403});
 try{
 const c:Certificate=await transaction(s.kind==='staff'?{classId,staffId:s.staffId}:{classId,participantId:s.participantId},async db=>(await db.query('SELECT trainlive.certificate_document($1,$2) AS result',[classId,certificateId])).rows[0].result);
 const configured=process.env.TRAINLIVE_APP_ORIGIN;
 if(!configured)return NextResponse.json({error:'certificate origin not configured'},{status:503});
 let origin:URL;try{origin=new URL(configured)}catch{return NextResponse.json({error:'certificate origin not configured'},{status:503})}
 if(origin.protocol!=='https:'||origin.username||origin.password)return NextResponse.json({error:'certificate origin not configured'},{status:503});
 const url=new URL('/verify-certificate',origin.origin);url.searchParams.set('number',c.number);
 const pdf=await PDFDocument.create(),page=pdf.addPage([842,595]);
 let regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const fontPath=process.env.TRAINLIVE_CERTIFICATE_FONT_PATH;
 if(fontPath){
  try{
   const info=await stat(fontPath);if(!info.isFile()||info.size>20*1024*1024)throw Error('invalid font');
   const require=createRequire(process.cwd()+'/package.json');
   const fontkit=require('@pdf-lib/fontkit');
   pdf.registerFontkit(fontkit.default??fontkit);
   regular=await pdf.embedFont(await readFile(fontPath),{subset:true});bold=regular;
   const supported=new Set(regular.getCharacterSet());
   if([...c.name,...c.title].some(ch=>!supported.has(ch.codePointAt(0)!)))return NextResponse.json({error:'certificate font does not cover all characters'},{status:422});
  }catch{return NextResponse.json({error:'certificate font configuration unavailable'},{status:503})}
 }
 // Standard PDF fonts cannot encode every Unicode name. Fail safely rather than alter legal names.
 try{bold.encodeText(c.name);bold.encodeText(c.title)}catch{return NextResponse.json({error:'certificate requires a Unicode font template'},{status:422})}
 const navy=rgb(.07,.16,.22),teal=rgb(.05,.44,.41);
 page.drawRectangle({x:25,y:25,width:792,height:545,borderWidth:2,borderColor:teal});
 function centered(t:string,y:number,size:number,font=regular){while(font.widthOfTextAtSize(t,size)>730&&size>12)size--;if(font.widthOfTextAtSize(t,size)>730)throw Error('certificate text too long');page.drawText(t,{x:(842-font.widthOfTextAtSize(t,size))/2,y,size,font,color:navy})}
 centered('TRAINLIVE',510,24,bold);centered('CERTIFICATE OF COMPLETION',450,30,bold);centered('This certificate is awarded to',395,16);centered(c.name,340,32,bold);centered('For completing the training program',290,16);centered(c.title,245,24,bold);centered('Issued: '+new Date(c.issuedAt).toISOString().slice(0,10),195,14);centered(c.number,170,12);
 const qr=await pdf.embedPng(await QRCode.toBuffer(url.toString(),{errorCorrectionLevel:'M',margin:2,width:240}));
 page.drawImage(qr,{x:371,y:60,width:100,height:100});
 const bytes=await pdf.save();
 return new NextResponse(new Uint8Array(bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="'+c.number+'.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch(e){return privateError(e)}
}
