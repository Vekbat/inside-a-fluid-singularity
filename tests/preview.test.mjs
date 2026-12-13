import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { serve,localAddress } from '../tools/preview.mjs'

test('standalone HTML includes the project license and all bundled notices',async()=>{
  const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8')
  const html=await read('index.html')
  const {dependencies}=JSON.parse(await read('package.json'))
  const paths=['LICENSE',...Object.keys(dependencies).map(name=>'node_modules/'+name+'/LICENSE')]
  for(const path of paths){
    const notice=await read(path)
    assert(notice.trim() && html.includes(notice.replaceAll('-->','→')), 'Missing notice for '+path)
  }
})

test('the optional phone preview selects a private interface and avoids wildcard and tunnel addresses',()=>{
  const ip = address=>({address,internal:false,family:'IPv4'})
  const exclusions={
    en0:[ip('0.0.0.0'),ip('192.0.2.123'),ip('172.32.1.21'),ip('169.254.100.1')],
    utun0:[ip('10.0.0.7')],
    lo0:[ip('127.0.0.1')]
  }
  assert.equal(localAddress(exclusions),undefined)
  for(const address of ['192.168.11.5','10.20.30.40','172.16.154.7','172.31.254.30']){
    assert.equal(localAddress({...exclusions,en1:[ip(address)]}),address)
  }
})

test('preview serves only the standalone page and defaults to loopback',async()=>{
  const server=serve(0)
  try {
    if(!server.listening)await once(server,'listening')
    const {address,port}=server.address()
    assert.equal(address,'127.0.0.1')
    const root='http://'+address+':'+port
    const expected=await readFile(new URL('../index.html',import.meta.url),'utf8')
    const response=await fetch(root+'/')
    assert.equal(response.status,200)
    assert.match(response.headers.get('content-type'),/text\/html/)
    assert((await response.text())===expected)
    const head=await fetch(root+'/index.html?preview',{method:'HEAD'})
    assert.equal(head.status,200)
    assert.equal(await head.text(),'')
    assert.equal((await fetch(root+'/src/shell.html')).status,404)
    assert.equal((await fetch(root+'/package.json')).status,404)
    assert.equal((await fetch(root+'/',{method:'POST'})).status,405)
  } finally {
    server.close()
  }
})
