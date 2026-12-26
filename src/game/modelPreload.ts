import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Keep only immutable GLB bytes, not parsed Three.js scenes. The latter are
// recolored, moved and disposed independently by the entrance and battle.
const MAX_BYTES=16*1024*1024;
const MAX_ENTRIES=8;

async function requestBytes(url:string):Promise<ArrayBuffer>{
  const response=await fetch(url);
  if(!response.ok) throw new Error(`Model request failed: ${response.status}`);
  const bytes=await response.arrayBuffer();
  const header=new DataView(bytes);
  // An offline/error page can be served with HTTP 200. Do not retain it.
  if(bytes.byteLength<12 || header.getUint32(0,true)!==0x46546c67
      || header.getUint32(4,true)!==2 || header.getUint32(8,true)!==bytes.byteLength)
    throw new Error('Invalid GLB header');
  return bytes;
}

export class ModelByteCache{
  private ready=new Map<string,ArrayBuffer>();
  private pending=new Map<string,Promise<ArrayBuffer>>();
  private size=0;
  constructor(private maxBytes=MAX_BYTES,private maxEntries=MAX_ENTRIES,
    private request:(url:string)=>Promise<ArrayBuffer>=requestBytes){}

  get(url:string):Promise<ArrayBuffer>{
    const cached=this.ready.get(url);
    if(cached){
      this.ready.delete(url);
      this.ready.set(url,cached);
      return Promise.resolve(cached);
    }
    const active=this.pending.get(url);
    if(active)return active;
    // Await the complete body. A prefetch that only waits for HTTP response
    // headers does not ensure that its bytes can be reused by the loader.
    const promise=Promise.resolve().then(()=>this.request(url)).then(bytes=>{
      if(bytes.byteLength<=this.maxBytes && this.maxEntries>0){
        this.ready.set(url,bytes);
        this.size+=bytes.byteLength;
        while(this.size>this.maxBytes || this.ready.size>this.maxEntries){
          this.forget(this.ready.keys().next().value!);
        }
      }
      return bytes;
    }).finally(()=>this.pending.delete(url));
    this.pending.set(url,promise);
    return promise;
  }

  // On a parse failure the next attempt must be allowed to fetch afresh.
  // Do not evict a different, newer version of the same entry.
  forget(url:string,expected?:ArrayBuffer):void{
    const bytes=this.ready.get(url);
    if(bytes && (!expected || bytes===expected)){
      this.ready.delete(url);
      this.size-=bytes.byteLength;
    }
  }
}

const modelBytes=new ModelByteCache();
function absolute(url:string):string{
  return new URL(url,document.baseURI).href;
}

export function preloadModel(url:string):void{
  void modelBytes.get(absolute(url)).catch(()=>{ /* a real load can retry */ });
}

/** Parse a fresh scene for every owner, reusing only the fully fetched bytes. */
export function loadModel(url:string,onLoad:(gltf:GLTF)=>void,onError?:(error:unknown)=>void):void{
  const target=absolute(url);
  void modelBytes.get(target).then(async bytes=>{
    try{
      return await new GLTFLoader().parseAsync(bytes,new URL('.',target).href);
    }catch(error){
      modelBytes.forget(target,bytes);
      throw error;
    }
  }).then(onLoad).catch(error=>onError?.(error));
}
