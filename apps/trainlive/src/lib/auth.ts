import { cookies, headers } from 'next/headers';
import {
  allowSyntheticStaffFixture,
  sessionCookie,
  signParticipant,
  signParticipantCertificateSession,
  signStaff,
  verifySessionToken,
  type ParticipantScope,
  type Session
} from './session-token';

export {
  allowSyntheticStaffFixture,
  sessionCookie,
  signParticipant,
  signParticipantCertificateSession,
  signStaff,
  verifySessionToken,
  type ParticipantScope,
  type Session
};

export async function readSession(requestedClassId:string):Promise<Session|null> {
 const bearer=(await headers()).get('authorization');
 const bearerToken=bearer?.startsWith('Bearer ')?bearer.slice(7):null;
 const token=bearerToken
  ??(await cookies()).get(sessionCookie(requestedClassId))?.value;
 if(!token) return null;
 return verifySessionToken(token,requestedClassId,Boolean(bearerToken));
}
