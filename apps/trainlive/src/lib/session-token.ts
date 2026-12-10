import { SignJWT, jwtVerify } from 'jose';

export type ParticipantScope = 'full' | 'certificate_only';

export type Session =
 | { kind:'participant'; classId:string; participantId:string; scope:ParticipantScope }
 | { kind:'staff'; classId:string; staffId:string };

// The only production-build bearer-token exception is the synthetic GitHub CI
// environment on a reserved, non-routable example.invalid origin. Hostinger
// production domains always require cookie-based SSO/MFA.
export function allowSyntheticStaffFixture():boolean {
 return process.env.CI==='true' &&
  process.env.TRAINLIVE_APP_ORIGIN==='https://trainlive.example.invalid' &&
  !['caddy','hostinger'].includes(process.env.TRAINLIVE_TRUST_PROXY||'');
}

function key():Uint8Array {
 const secret=process.env.TRAINLIVE_JWT_SECRET;
 if (!secret || new TextEncoder().encode(secret).length<32)
  throw new Error('TRAINLIVE_JWT_SECRET must be configured (at least 32 bytes)');
 return new TextEncoder().encode(secret);
}

export function sessionCookie(classId:string):string {
 return 'tl_'+classId.replace(/-/g,'').toLowerCase();
}

export async function signStaff(classId:string,staffId:string) {
 return new SignJWT({kind:'staff',classId,staffId})
  .setProtectedHeader({alg:'HS256'}).setIssuer('trainlive')
  .setAudience('trainlive-web').setIssuedAt().setExpirationTime('8h').sign(key());
}

export async function signParticipant(classId:string,participantId:string) {
 return new SignJWT({kind:'participant',classId,participantId,scope:'full'})
  .setProtectedHeader({alg:'HS256'}).setIssuer('trainlive')
  .setAudience('trainlive-web').setIssuedAt().setExpirationTime('72h').sign(key());
}

// Short-lived, least-privilege session for post-expiry certificate retrieval only.
// Never extends the 72h classroom JWT and is rejected on all classroom endpoints.
export async function signParticipantCertificateSession(classId:string,participantId:string) {
 return new SignJWT({kind:'participant',classId,participantId,scope:'certificate_only'})
  .setProtectedHeader({alg:'HS256'}).setIssuer('trainlive')
  .setAudience('trainlive-web').setIssuedAt().setExpirationTime('15m').sign(key());
}

export async function verifySessionToken(token:string,requestedClassId:string,fromBearer=false):Promise<Session|null> {
 try {
  const {payload}=await jwtVerify(token,key(),{issuer:'trainlive',audience:'trainlive-web',algorithms:['HS256']});
  if(payload.classId!==requestedClassId) return null;
  if(payload.kind==='participant' && typeof payload.participantId==='string') {
   const scope:ParticipantScope = payload.scope==='certificate_only' ? 'certificate_only' : 'full';
   return {kind:'participant',classId:requestedClassId,participantId:payload.participantId,scope};
  }
  if(payload.kind==='staff' && typeof payload.staffId==='string') {
   // Production staff must use verified MFA-backed SSO cookies, never pasted bearer tokens.
   if(fromBearer && process.env.NODE_ENV==='production' && !allowSyntheticStaffFixture())return null;
   return {kind:'staff',classId:requestedClassId,staffId:payload.staffId};
  }
 }catch {}
 return null;
}
