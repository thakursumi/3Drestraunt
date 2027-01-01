// Local-only service, backed by an isolated in-memory database and mock identity.
import {createServer} from 'node:http';
import {kitchen} from '../tests/fixture.mjs';
const {send}=kitchen();
createServer(async (request,response)=>{
  try {
    const path=new URL(request.url,'http://localhost');
    let body='';
    for await(const chunk of request)body+=chunk;
    const result=await send(path.pathname+path.search,body?JSON.parse(body):null,'chef');
    response.writeHead(result.status,Object.fromEntries(result.headers));
    response.end(Buffer.from(await result.arrayBuffer()));
  }catch{response.writeHead(400);response.end('Invalid request')}
}).listen(Number(process.env.PORT||4173),'0.0.0.0');
