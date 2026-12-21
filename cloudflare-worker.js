// Cloudflare Worker: polls both Rscripts filters once per minute.
// Bind KV namespace RSCRIPTS_STATE. Add secrets:
// RSCRIPTS_API_KEY, DISCORD_WEBHOOK_URL, DISCORD_WEBHOOK_URL_ALL.
const API="https://api.rscripts.net/v1/scripts", LIMIT=48, MAX=5000;
const BASE={verified:["6b1aa107d95722b78aea6aa7","6b2174329c562c72097288a0","6b21bb3134cdf728c36ec928","6b21e8ed9c562c72097312f5","6b21e96f87d0bdb2487a1936","6b21e9a139a53d99c62fd1ef","6b21ea3f43bac07259d7a361","6b21ead69c562c72097314d2","6b21eb439c562c720973156c","6b21ebdd9c562c7209731648","6b21ec199c562c72097316d2","6b21ec4b9c562c7209731719","6b21ed3534cdf728c36eff5f","6b21ee5b34cdf728c36f0062","6b2213d539a53d99c62ffed8","6b22a05c34cdf728c36fd008","6b22e3169c562c7209743b5e","6b22f07834cdf728c3704aa2","6b22f18e34cdf728c3704d01","6b23095939a53d99c6313a99","6b231dfb9c562c7209748587","6b2404ad9c562c7209759674","6b24176534cdf728c371c0e1","6b24277739a53d99c632a609","6b2436d843bac07259daa39b","6b243ab539a53d99c632bf59","6b24a4d439a53d99c6333aec","6b253fe8b2861dd44bd53ffd","6b2561025830e3bb51a0969d","6b258426918be27f3b37a611","6b25878bb2861dd44bd5b448","6b2596b0b2861dd44bd5ca80","6b25c65a1b224361848fcb79","6b25c69bb2861dd44bd60ea0","6b25e6f9b2861dd44bd63a14","6b26106c1b22436184903489","6b2653bc918be27f3b38c4dd","6b26be92adb0c270b749051d","6b26c8c5918be27f3b399d36","6b26d0c9918be27f3b39adbb","6b274652adb0c270b749f331","6b2826aa0c56560cca128b42","6b2835e2e8e4ae1069629ed8","6b2837bf0c56560cca12af99","6b2847190c56560cca12cf99","6b2857bbe8e4ae106962e083","6b285a75e8e4ae106962e4d8","6b28773f0c56560cca131c5e","6b289c5e90a9e5e4ba22967a","6b2947c9e8e4ae10696463e7","6b2949b40c56560cca147b16","6b294b282844977b1ccb9b82"],all:["6b2609b61b224361849028a7","6b26972e1b224361849109aa","6b26a501918be27f3b3953db","6b26b5b2b2861dd44bd7741b","6b26c17f918be27f3b398f2c","6b26c210918be27f3b3990aa","6b26caa9918be27f3b39a08e","6b26d2d1adb0c270b7492f1a","6b26e861adb0c270b7495566","6b26eb8a5830e3bb51a3158f","6b26f0f6918be27f3b39e6cb","6b271c131b224361849201cb","6b2722335830e3bb51a3684c","6b2740c55830e3bb51a39528","6b2783eab2861dd44bd8b791","6b27bff7b2861dd44bd9165f","6b27c17290a9e5e4ba20f727","6b27d43c918be27f3b3b41d7","6b27e0f3b2861dd44bd95a66","6b27e93be8e4ae106961f3b5","6b27ec6d90a9e5e4ba214455","6b27f465e8e4ae1069620bae","6b27f5c6b2861dd44bd9984f","6b28244be8e4ae10696278d5","6b28246ee8e4ae106962794d","6b2825a4e8e4ae1069627bbb","6b2826aa0c56560cca128b42","6b2828fc2844977b1cc9ad79","6b2832b0452e620126afdabb","6b2835e2e8e4ae1069629ed8","6b2837bf0c56560cca12af99","6b2838600c56560cca12b11d","6b283caa90a9e5e4ba21f61c","6b2847190c56560cca12cf99","6b2847ec452e620126b00362","6b2857bbe8e4ae106962e083","6b285a75e8e4ae106962e4d8","6b285ccf452e620126b026ba","6b285edc452e620126b02bc7","6b28773f0c56560cca131c5e","6b2882360c56560cca132e1d","6b289c5e90a9e5e4ba22967a","6b28a5ae90a9e5e4ba22a5f4","6b28c2e890a9e5e4ba22d166","6b28d0592844977b1ccac8bb","6b28d1682844977b1ccaca61","6b28d1e890a9e5e4ba22e94a","6b28dfeb452e620126b0f06f","6b28e9732844977b1ccaed9b","6b28ecb12844977b1ccaf1fc","6b28ee452844977b1ccaf4c1","6b28f1d42844977b1ccafaef","6b28f577452e620126b10f63","6b28fb85452e620126b11992","6b28ff63452e620126b120a1","6b28ff8d0c56560cca13f32a","6b291e042844977b1ccb4211","6b292c8590a9e5e4ba237fa8","6b293a2690a9e5e4ba239d3e","6b293a86452e620126b189d0","6b2947c9e8e4ae10696463e7","6b2949b40c56560cca147b16","6b294b282844977b1ccb9b82"]};
export default {
 async scheduled(_c,env,ctx){ctx.waitUntil(runBoth(env));},
 async fetch(req,env){
  const u=new URL(req.url);
  if(u.pathname==="/health") return Response.json({ok:true,service:"rscripts-discord-alerts"});
  return new Response("Rscripts Discord alerts worker",{status:200});
 }
};
async function runBoth(env){
 const results=await Promise.allSettled([
  monitor(env,"verified",env.DISCORD_WEBHOOK_URL,true),
  monitor(env,"all",env.DISCORD_WEBHOOK_URL_ALL,false)
 ]);
 results.forEach((r,i)=>{if(r.status==="rejected")console.error(i?"all-creators":"verified-only",String(r.reason));else console.log(i?"all-creators":"verified-only",JSON.stringify(r.value));});
 if(results.every(r=>r.status==="rejected"))throw new Error("Both monitors failed");
}
async function monitor(env,name,webhook,verifiedOnly){
 if(!env.RSCRIPTS_API_KEY||!webhook||!env.RSCRIPTS_STATE)throw new Error("Missing API key, webhook, or KV binding");
 const key="seen:"+name;
 let state=await env.RSCRIPTS_STATE.get(key,"json");
 if(!state){state={initialized:true,ids:BASE[name]};await env.RSCRIPTS_STATE.put(key,JSON.stringify(state));}
 const seen=new Set((state.ids||[]).map(String));
 const p=new URLSearchParams({sort:"newest",noKeySystem:"true",limit:String(LIMIT),page:"1"});
 if(verifiedOnly)p.set("verifiedOnly","true");
 const r=await fetch(API+"?"+p,{headers:{Authorization:"Bearer "+env.RSCRIPTS_API_KEY,Accept:"application/json"}});
 if(!r.ok)throw new Error("Rscripts API HTTP "+r.status);
 const body=await r.json();
 if(body?.success!==true||!Array.isArray(body.data))throw new Error("Unexpected Rscripts API response");
 const scripts=body.data.filter(s=>s&&(s.id||s.slug));
 const fresh=scripts.filter(s=>!seen.has(String(s.id||s.slug))).reverse();
 for(const s of fresh){
  const sent=await fetch(webhook,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({username:name==="verified"?"Rscripts Launch Alerts":"Rscripts Keyless Alerts",embeds:[embed(s,name)],allowed_mentions:{parse:[]}})});
  if(sent.status===429)throw new Error("Discord rate limit; will retry on next scheduled check");
  if(!sent.ok)throw new Error("Discord webhook HTTP "+sent.status);
  seen.add(String(s.id||s.slug));
  await env.RSCRIPTS_STATE.put(key,JSON.stringify({initialized:true,ids:Array.from(seen).slice(-MAX),updated_at:new Date().toISOString()}));
 }
 return {checked:scripts.length,sent:fresh.length};
}
function embed(s,name){
 const g=s.game||{},c=s.creator||{},fields=[
  {name:"Creator",value:String(c.username||"Unknown").slice(0,1024),inline:true},
  {name:"Game",value:String(g.title||"Unknown").slice(0,1024),inline:true},
  {name:"Verified creator",value:c.isVerified?"Yes":"No",inline:true},
  {name:"Key system",value:"No",inline:true}
 ];
 if(s.risk?.level)fields.push({name:"Rscripts risk screening",value:String(s.risk.level).slice(0,1024),inline:true});
 const e={title:String(s.title||"New Rscripts listing").slice(0,256),url:s.slug?"https://rscripts.net/script/"+encodeURIComponent(String(s.slug)):"https://rscripts.net/scripts",description:String(s.description||"A new keyless script was published on Rscripts.").slice(0,4000),color:name==="verified"?0x5865F2:0x2ECC71,fields,footer:{text:name==="verified"?"Rscripts • New verified, keyless listing":"Rscripts • New keyless listing (verified + unverified creators)"}};
 if(s.createdAt&&!Number.isNaN(new Date(s.createdAt).getTime()))e.timestamp=new Date(s.createdAt).toISOString();
 const image=s.imageUrl||g.thumbnailUrl;if(typeof image==="string"&&image.startsWith("https://"))e.thumbnail={url:image};
 return e;
}
