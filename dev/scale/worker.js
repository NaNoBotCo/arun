import { benchmarkStencil } from '../../src/kernels/e19.js';
import { compare } from '../../src/kernels/scale.js';
self.onmessage=({data})=>{try{
 if(data.type==='compare') self.postMessage({type:'compare',id:data.id,result:compare(data.cities,data.nodes)});
 if(data.type==='bench') {const start=performance.now();const result=benchmarkStencil(256,400);self.postMessage({type:'bench',id:data.id,result:{...result,elapsed_ms:performance.now()-start,execution:'this browser worker',evidence:'Calculated',scope:'numeric stencil, not city simulation'}});}
}catch(e){self.postMessage({type:'error',id:data.id,error:String(e.message)});}};
