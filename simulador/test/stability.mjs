import { Traffic } from '../src/traffic.js';
import { taperLength, WORK_START } from '../src/config.js';
function run(cfg, secs=300){
  const tl=taperLength(cfg.vlimit,cfg.closed);
  const geo={taperStart:WORK_START-tl,taperEnd:WORK_START,workEnd:WORK_START+cfg.workLen,
    closed:Array.from({length:cfg.closed},(_,i)=>cfg.lanes-cfg.closed+i),open:[],tLen:tl};
  geo.open=Array.from({length:cfg.lanes},(_,i)=>i).filter(i=>!geo.closed.includes(i));
  geo.mergeToLane=Math.max(...geo.open);
  const t=new Traffic(cfg,geo);
  for(let i=0;i<secs/0.1;i++) t.step(0.1);
  return t.metrics;
}
const base={lanes:3,vlimit:110,closed:1,side:'right',workLen:200,vwork:40,demand:0,heavy:15,signs:true,taper:true,arrow:true,barrier:true,night:false,noSign:false};
for(const d of [1500,2200,2800,3500,4500]){
  const runs=[0,1,2].map(()=>run({...base,demand:d}));
  const f=runs.map(r=>r.flow), q=runs.map(r=>Math.round(r.queue)), s=runs.map(r=>r.avgSpeed), l=runs.map(r=>r.los);
  console.log(`d=${d}: flow=[${f}] fila=[${q}]m vel=[${s}] LOS=[${l}]`);
}
