// Only fixed service labels may leave the server. Never send request or error objects.
const {randomUUID} = require("node:crypto");
module.exports = async function report(service) {
  if (!process.env.SENTRY_DSN || !["accounts","checkout","fulfilment"].includes(service)) return;
  try {
    const dsn = new URL(process.env.SENTRY_DSN);
    if(dsn.protocol!=="https:" || !/^\/\d+$/.test(dsn.pathname)) return;
    const id = randomUUID().replaceAll("-","");
    const event = {event_id:id,level:"error",platform:"node",message:"WillCrafty service unavailable: "+service};
    await fetch(dsn.origin+"/api"+dsn.pathname+"/envelope/",{
      method:"POST",headers:{"Content-Type":"application/x-sentry-envelope"},
      body:[{event_id:id,dsn:dsn.href},{type:"event"},event].map(v=>JSON.stringify(v)).join("\n")+"\n",
      signal:AbortSignal.timeout(900)
    });
  } catch { /* Reporting cannot prevent the application's error response. */ }
};
