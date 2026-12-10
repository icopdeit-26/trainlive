// Pure, server-side validation for a session-scoped LISTEN connection.
// PgBouncer transaction pools cannot retain LISTEN subscriptions.
export function notifyConnectionString(runtime: string|undefined, direct: string|undefined, enabled: string|undefined): string|null {
 if(enabled==='false')return null;
 if(!runtime)throw Error('Runtime connection is not configured');
 const app=new URL(runtime);
 const notify=new URL(direct||runtime);
 if(!['postgres:','postgresql:'].includes(app.protocol)||!['postgres:','postgresql:'].includes(notify.protocol))
  throw Error('PostgreSQL connection required');
 if(notify.hostname.includes('-pooler.'))throw Error('LISTEN requires a direct endpoint');
 if(notify.username!==app.username||notify.pathname!==app.pathname)
  throw Error('Notification identity must match restricted runtime identity');
 if(notify.hostname!==app.hostname.replace('-pooler.','.')||notify.port!==app.port)
  throw Error('Notification endpoint must match runtime compute');
 return direct||runtime;
}
