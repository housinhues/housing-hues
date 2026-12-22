const { randomUUID, sign, createPrivateKey, createHash } = require('node:crypto');

const SERVICES = new Set(['General quote','Digital','Social media','Talent','Photography','Events','Branding','Collaborations','Proposal or documentation support','Not sure yet']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const rates = new Map();
const completed = new Map();
const MAX_BODY = 24000;

function text(value, limit, name, required = false) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw new Error(name+' must be text.');
  const result = value.trim();
  if (required && !result) throw new Error('Please enter '+name+'.');
  if (result.length > limit) throw new Error(name+' is too long.');
  return result;
}

function validate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid enquiry.');
  const name = text(data.name,80,'your name',true);
  const email = text(data.email,254,'your email address',true);
  if (!EMAIL.test(email) || /[\r\n]/.test(email)) throw new Error('Please enter a valid email address.');
  let service = text(data.service,80,'a service',true);
  if (service === 'Other' || service === 'Collaboration') service='Collaborations';
  if (!SERVICES.has(service)) throw new Error('Please choose one of the listed services.');
  if (![true,'1','true','on'].includes(data.consent)) throw new Error('Please acknowledge how we use your enquiry details.');
  const message = text(data.message,4000,'a project description',true);
  const organisation = text(data.organisation,120,'organisation');
  const phone = text(data.phone,50,'phone number');
  const timeline = text(data.timeline,80,'timeline');
  const budget = text(data.budget,60,'budget');
  if(Array.isArray(data.links) && data.links.length>20) throw new Error('Please share no more than 20 supporting links.');
  const linkInput=Array.isArray(data.links)?data.links.map(link=>text(link,1500,'supporting link')).filter(Boolean).join('\n'):data.links;
  const links = text(linkInput,1500,'supporting links');
  if (links) for (const link of links.split(/[\n,]+/).map(v=>v.trim()).filter(Boolean)) {
    let parsed;try {parsed=new URL(link);} catch {throw new Error('Supporting links must be full http or https URLs.');}
    if (!['http:','https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error('Supporting links must be public http or https URLs.');
  }
  let projectDetails = '';
  if (data.projectDetails && typeof data.projectDetails === 'object' && !Array.isArray(data.projectDetails)) {
    projectDetails=Object.entries(data.projectDetails).slice(0,12).map(([k,v])=>text(k,60,'project field')+': '+text(v,400,'project detail')).join('\n');
    if (projectDetails.length>3000) throw new Error('Project details are too long.');
  } else projectDetails=text(data.projectDetails,3000,'project details');
  const source = text(data.source,1000,'source page');
  let sourcePage = '/request.html';
  if (source) {
    try {const u=new URL(source,'https://www.housinghues.co.za');sourcePage=u.pathname.slice(0,200);} catch {sourcePage='/request.html';}
  }
  const enquiryType=text(data.enquiryType,100,'enquiry type') || service;
  const submissionId=text(data.submissionId,36,'submission reference');
  if (submissionId && !UUID.test(submissionId)) throw new Error('Invalid submission reference. Reload the form and try again.');
  return {id:submissionId || randomUUID(),name,email,service,message,organisation,phone,timeline,budget,links,projectDetails,source:sourcePage,enquiryType,consent:true};
}

function legacyRow(data) {
  const metadata=[`Reference: ${data.id}`,`Source page: ${data.source}`,`Enquiry type: ${data.enquiryType}`,`Privacy acknowledged: yes`,data.organisation?`Organisation: ${data.organisation}`:'',data.links?`Supporting links:\n${data.links}`:'',data.projectDetails?`Project details:\n${data.projectDetails}`:''].filter(Boolean).join('\n');
  const accepted=['Digital','Social media','Talent','Photography','Events','Branding'];
  return {id:data.id,name:data.name,contact:data.email+(data.phone?' | '+data.phone:''),service:accepted.includes(data.service)?data.service:'Other',timeline:data.timeline||null,budget:data.budget||null,message:data.message+'\n\n--- Enquiry context ---\n'+metadata};
}

async function readBody(req) {
  if (req.body !== undefined) {
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8'));
    if (typeof req.body === 'string') {if(Buffer.byteLength(req.body)>MAX_BODY) throw new Error('Enquiry is too large.');return JSON.parse(req.body);}
    if (Buffer.byteLength(JSON.stringify(req.body))>MAX_BODY) throw new Error('Enquiry is too large.');
    return req.body;
  }
  let body='';for await (const chunk of req) {body+=chunk;if(Buffer.byteLength(body)>MAX_BODY) throw new Error('Enquiry is too large.');}
  return JSON.parse(body);
}

function respond(res,status,data) {
  res.statusCode=status;
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.end(JSON.stringify(data));
}

function rateLimit(req) {
  const key=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
  const now=Date.now();
  for (const [k,v] of rates) if(now-v.start>600000) rates.delete(k);
  const item=rates.get(key)||{start:now,count:0};item.count++;rates.set(key,item);
  return item.count<=10;
}

async function store(data,env,fetcher) {
  if(env.HH_RECORD_ENDPOINT && env.HH_RECORD_SIGNING_KEY) {
    const endpoint=new URL(env.HH_RECORD_ENDPOINT);
    if(endpoint.protocol!=='https:' || !endpoint.hostname.endsWith('.supabase.co') || endpoint.pathname!=='/functions/v1/housing-hues-records') throw new Error('invalid_private_storage_configuration');
    const body=JSON.stringify(data);
    const timestamp=String(Date.now());
    const key=createPrivateKey(Buffer.from(env.HH_RECORD_SIGNING_KEY,'base64').toString('utf8'));
    const signature=sign(null,Buffer.from(timestamp+'.'+body),key).toString('base64');
    const response=await fetcher(endpoint.href,{method:'POST',headers:{'Content-Type':'application/json','x-hh-timestamp':timestamp,'x-hh-signature':signature},body,signal:AbortSignal.timeout(18000)});
    const result=await response.json().catch(()=>({}));
    if(!response.ok || result.ok!==true || result.reference!==data.id) {
      const error=new Error(response.status===409?'reference_conflict':'private_storage_failed');error.code=String(response.status);throw error;
    }
    return;
  }
  if(!env.HH_SUPABASE_URL || !env.HH_SUPABASE_PUBLISHABLE_KEY) throw new Error('storage_not_configured');
  const base=new URL(env.HH_SUPABASE_URL);
  if(base.protocol!=='https:' || !base.hostname.endsWith('.supabase.co')) throw new Error('invalid_storage_configuration');
  const table=env.HH_ENQUIRY_SCHEMA==='extended'?'hh_enquiries':'enquiries';
  const row=table==='enquiries'?legacyRow(data):{id:data.id,name:data.name,email:data.email,phone:data.phone||null,organisation:data.organisation||null,service:data.service,message:data.message,timeline:data.timeline||null,budget:data.budget||null,supporting_links:data.links||null,project_details:data.projectDetails||null,source_page:data.source,enquiry_type:data.enquiryType,privacy_acknowledged:true};
  if(table==='enquiries' && (row.message.length>800 || row.contact.length>120)) throw new Error('legacy_limits');
  const response=await fetcher(base.origin+'/rest/v1/'+table,{method:'POST',headers:{apikey:env.HH_SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+env.HH_SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(row),signal:AbortSignal.timeout(12000)});
  if(!response.ok) {
    const result=await response.json().catch(()=>({}));
    const error=new Error(result.code==='23505'?'reference_conflict':'storage_failed');error.code=String(result.code||response.status);throw error;
  }
}

async function notify(data,env,fetcher) {
  if(!env.RESEND_API_KEY || !env.HH_NOTIFICATION_FROM) return 'unavailable';
  const content=['New Housing Hues website enquiry',`Reference: ${data.id}`,`Name: ${data.name}`,`Email: ${data.email}`,data.phone?`Phone: ${data.phone}`:'',data.organisation?`Organisation: ${data.organisation}`:'',`Service: ${data.service}`,`Source page: ${data.source}`,`Enquiry type: ${data.enquiryType}`,`Timeline: ${data.timeline||'Not specified'}`,`Budget: ${data.budget||'Not specified'}`,'',data.message,'',data.projectDetails,data.links].filter(Boolean).join('\n');
  try {
    const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'hh-enquiry-'+data.id},body:JSON.stringify({from:env.HH_NOTIFICATION_FROM,to:[env.HH_NOTIFICATION_TO||'housinghues@gmail.com'],reply_to:data.email,subject:'Housing Hues enquiry — '+data.service+' — '+data.id.slice(0,8),text:content}),signal:AbortSignal.timeout(10000)});
    if(!response.ok){console.error('HH_NOTIFICATION_PENDING',{reference:data.id,status:response.status});return 'pending';}
    const result=await response.json();return result.id?'sent':'pending';
  } catch {console.error('HH_NOTIFICATION_PENDING',{reference:data.id,category:'network'});return 'pending';}
}

function createHandler({env=process.env,fetcher=fetch}={}) {
  return async function handler(req,res) {
    if(req.method!=='POST'){res.setHeader('Allow','POST');return respond(res,405,{ok:false,error:'Please submit this enquiry from the project form.'});}
    if(!String(req.headers['content-type']||'').startsWith('application/json')) return respond(res,415,{ok:false,error:'Please submit the project form as JSON.'});
    const origin=req.headers.origin;
    const allowed=['https://www.housinghues.co.za','https://housinghues.co.za',env.HH_PREVIEW_ORIGIN,env.VERCEL_URL?'https://'+env.VERCEL_URL:null,'http://localhost:3000','http://127.0.0.1:3000'].filter(Boolean);
    if(origin && !allowed.includes(origin)) return respond(res,403,{ok:false,error:'Please use the form on the Housing Hues website.'});
    if(!rateLimit(req)){res.setHeader('Retry-After','600');return respond(res,429,{ok:false,error:'Too many attempts. Please try later, or contact us by email or WhatsApp.'});}
    let data;
    try {
      const raw=await readBody(req);
      if(raw.website) return respond(res,400,{ok:false,error:'Unable to accept this enquiry.'});
      data=validate(raw);
    } catch(error){return respond(res,400,{ok:false,error:error instanceof SyntaxError?'Invalid enquiry data. Please try again.':error.message});}
    const now=Date.now();for(const [id,r]of completed)if(now-r.at>3600000)completed.delete(id);
    const fingerprint=createHash('sha256').update(JSON.stringify(data)).digest('hex');
    const previous=completed.get(data.id);
    if(previous && previous.fingerprint!==fingerprint)return respond(res,409,{ok:false,error:'This reference is already in use. Start a new enquiry to send changed details.'});
    if(previous)return respond(res,200,previous.result);
    try {await store(data,env,fetcher);} catch(error){
      console.error('HH_ENQUIRY_STORAGE_ERROR',{reference:data.id,category:error.code||error.message});
      if(error.message==='reference_conflict')return respond(res,409,{ok:false,error:'This reference is already in use. Start a new enquiry to send changed details.'});
      if(error.message==='legacy_limits')return respond(res,400,{ok:false,error:'The current storage connection accepts only a short brief. Please email your full details or use WhatsApp; nothing has been discarded.'});
      return respond(res,503,{ok:false,error:'Your enquiry could not be saved. Your details are still here—please retry, email us or use WhatsApp.'});
    }
    const notification=await notify(data,env,fetcher);
    const result={ok:true,reference:data.id,notification};
    if(notification==='sent') completed.set(data.id,{at:now,result,fingerprint});
    return respond(res,200,result);
  };
}

module.exports=createHandler();
module.exports.createHandler=createHandler;
module.exports.validate=validate;
module.exports.legacyRow=legacyRow;
