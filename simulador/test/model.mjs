import { Traffic } from '../src/traffic.js';
import { taperLength, WORK_START } from '../src/config.js';

function run(cfg, secs=240){
  const tl = cfg.taper!==false ? taperLength(cfg.vlimit,cfg.closed):30;
  const geo={taperStart:WORK_START-tl,taperEnd:WORK_START,workEnd:WORK_START+cfg.workLen,
    closed:cfg.side==='right'?Array.from({length:cfg.closed},(_,i)=>cfg.lanes-cfg.closed+i):Array.from({length:cfg.closed},(_,i)=>i),
    open:[], tLen:tl};
  geo.open=Array.from({length:cfg.lanes},(_,i)=>i).filter(i=>!geo.closed.includes(i));
  geo.mergeToLane=cfg.side==='right'?Math.max(...geo.open):Math.min(...geo.open);
  const t=new Traffic(cfg,geo);
  const dt=0.1; let spawned=0;
  const origAdd=t._add.bind(t); t._add=(l)=>{spawned++;origAdd(l);};
  for(let i=0;i<secs/dt;i++) t.step(dt);
  return {...t.metrics, spawned, simTime:Math.round(t.simTime)};
}
const base={lanes:3,vlimit:110,closed:1,side:'right',workLen:200,vwork:40,demand:0,heavy:15,signs:true,taper:true,arrow:true,barrier:true,night:false,noSign:false};
for(const d of [1200,1800,2400,3000,4000]){
  const r=run({...base,demand:d});
  console.log(`demanda=${d}: spawned=${r.spawned} (${Math.round(r.spawned/r.simTime*3600)}/h) flow=${r.flow} fila=${r.queue}m vel=${r.avgSpeed} LOS=${r.los} count=${r.count} cap=${r.capacity}`);
}
