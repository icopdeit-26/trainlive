'use client';
import {useEffect,useState} from 'react';
export function useEnterprisePermissions(classId:string){
 const [state,setState]=useState<{classId:string;permissions:string[];ready:boolean}>({classId:'',permissions:[],ready:false});
 useEffect(()=>{let active=true;fetch('/api/class/'+encodeURIComponent(classId)+'/permissions',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error('permission unavailable');const d=await r.json();if(!Array.isArray(d.permissions))throw Error('invalid permissions');if(active)setState({classId,permissions:d.permissions,ready:true})}).catch(()=>{if(active)setState({classId,permissions:[],ready:true})});return()=>{active=false}},[classId]);
 return {ready:state.classId===classId&&state.ready,has:(p:string)=>state.classId===classId&&state.ready&&state.permissions.includes(p)};
}
export function EnterpriseNavigation({classId}:{classId:string}){
 const {has}=useEnterprisePermissions(classId);
 const links=[['dashboard.read','executive','Executive Dashboard'],['tenant.read','tenant','Tenant Management'],['organization.read','organization','Organization Management'],['employee.read','employees','User Management'],['role.read','enterprise','Enterprise Workspace'],['permission.read','permission-matrix','Permission Matrix'],['program.read','programs','Program Management'],['calendar.read','training-calendar','Training Calendar'],['tna.read','tna','Training Need Analysis'],['learning.overview.read','learning-overview','Learning Overview'],['content.read','content-builder','Content Builder'],['reporting.read','enterprise-reporting','Enterprise Reporting'],['governance.read','enterprise-governance','Governance Control Center'],['operations.read','system-operations','System Operations'],['privacy.read','privacy','Privacy Control Center'],['privacy.request.read','privacy/requests','Data Subject Requests']];
 return <nav aria-label="Enterprise modules" className="flex flex-wrap gap-2">{links.filter(([p])=>has(p)).map(([p,path,label])=><a key={p} className="rounded border px-3 py-2 text-sm font-medium" href={'/host/'+encodeURIComponent(classId)+'/'+path}>{label}</a>)}</nav>
}
