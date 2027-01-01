import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../dist/server/index.js';
export function kitchen(){
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync('drizzle/0000_service.sql','utf8'));
  const env={FORNO_MANAGER:'chef@example.com',DB:{
    prepare(sql) {
      const query=db.prepare(sql);
      return {bind(...args){return {
        async run(){return {meta:query.run(...args)}},
        async first(){return query.get(...args)},
        async all(){return {results:query.all(...args)}}
      }}};
    }
  }};
  function send(path,data,user='guest'){
    const headers={'content-type':'application/json'};
    if(user){
      headers['oai-authenticated-user-id']=user;
      headers['oai-authenticated-user-email']=user+'@example.com';
    }
    return worker.fetch(new Request(new URL(path,'https://forno.example'),{
      method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined
    }),env);
  }
  return {send,db};
}
