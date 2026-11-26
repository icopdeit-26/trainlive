// Process-local invalidation only; PostgreSQL remains authoritative.
// No participant data, answer keys, or tokens are sent over this channel.
type Listener=()=>void;
const g=globalThis as unknown as {trainliveLiveListeners?:Map<string,Set<Listener>>};
const channels=g.trainliveLiveListeners??(g.trainliveLiveListeners=new Map());
export function subscribeClass(id:string,fn:Listener):(()=>void)|null{
 let set=channels.get(id);
 if(!set){if(channels.size>=200)return null;set=new Set();channels.set(id,set)}
 if(set.size>=1000)return null;
 set.add(fn);
 return ()=>{set.delete(fn);if(!set.size&&channels.get(id)===set)channels.delete(id)};
}
export function invalidateClass(id:string){for(const fn of channels.get(id)??[]){try{fn()}catch{/* subscriber failure never invalidates committed action */}}}
