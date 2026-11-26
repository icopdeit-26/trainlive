import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const [base,id,other,tokenFile]=process.argv.slice(2);
assert.match(base||'',/^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
assert.equal(process.env.CI,'true');
const token=readFileSync(tokenFile,'utf8').trim();
const api=async (path,options={})=>fetch(base+'/api/class/'+id+'/'+path,{...options,headers:{authorization:'Bearer '+token,'content-type':'application/json',origin:base,...options.headers}});
const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
try {
 const ctx=await browser.newContext();
 await ctx.addCookies([{name:'tl_'+id.replace(/-/g,'').toLowerCase(),value:token,url:base,httpOnly:true,sameSite:'Lax'}]);
 const page=await ctx.newPage();
 const open=async (path,heading,ready)=>{await page.goto(base+'/host/'+id+'/'+path);await page.getByRole('heading',{name:heading,exact:true}).waitFor();await page.getByText(ready,{exact:true}).first().waitFor();};
 await open('executive','Executive Dashboard','Total Kelas');
 await page.getByRole('button',{name:'Terapkan',exact:true}).click();
 await page.getByText('Total Kelas',{exact:true}).first().waitFor();
 await open('tenant','Profil Institusi & Branding Tenant','Pengaturan Profil Tenant');
 const original=await (await api('tenant')).json();
 const tagline='Synthetic enterprise CI acceptance';
 await page.getByLabel('Tagline',{exact:true}).fill(tagline);
 await page.getByRole('button',{name:'Simpan Profil'}).click();
 await page.getByText('Profil institusi berhasil disimpan.',{exact:true}).waitFor();
 assert.equal((await (await api('tenant')).json()).brand.tagline,tagline);
 await open('organization','Struktur & Hierarki Organisasi','Tambah Unit Organisasi');
 await page.getByLabel('Kode unit',{exact:true}).fill('CIUNIT01');
 await page.getByLabel('Nama unit',{exact:true}).fill('Synthetic CI unit');
 await page.getByRole('button',{name:'Simpan Unit'}).click();
 await page.getByRole('row').filter({hasText:'CIUNIT01'}).waitFor();
 await open('employees','Direktori Pegawai Institusi','Tambah Pegawai');
 await page.getByLabel('Kode pegawai / NIP',{exact:true}).fill('CIEMP01');
 await page.getByLabel('Nama pegawai',{exact:true}).fill('Synthetic CI employee');
 await page.getByRole('button',{name:'Simpan Pegawai'}).click();
 await page.getByRole('row').filter({hasText:'CIEMP01'}).waitFor();
 await open('permission-matrix','Permission Matrix (Database-Enforced)','Hak Akses Efektif Sesi Ini');
 const matrix=await (await api('permission-matrix')).json();
 assert.ok(matrix.effective.includes('role.assign'));
 for(const path of ['executive?from=2026-01-01&to=2026-12-31','tenant','organization','employees','permission-matrix']){
  const denied=await fetch(base+'/api/class/'+other+'/'+path,{headers:{authorization:'Bearer '+token}});
  assert.equal(denied.status,403,path+' cross-class');
 }
 assert.equal((await api('tenant',{method:'PUT',headers:{origin:'https://attacker.invalid'},body:JSON.stringify({name:original.name,primaryColor:'#137F74',tagline})})).status,403);
 const restored=await api('tenant',{method:'PUT',body:JSON.stringify({name:original.name,primaryColor:original.brand?.primaryColor||'#137F74',tagline:original.brand?.tagline||''})});
 assert.equal(restored.status,200);
 console.log('PASS M01-M05 browser core flows, persisted writes, cross-class and CSRF rejection');
} finally {await browser.close();}
