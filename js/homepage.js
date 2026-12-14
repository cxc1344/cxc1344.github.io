/* Bix teardown: user-controlled 3D parts, no autonomous animation. */
(() => {
  'use strict';
  const canvas = document.getElementById('bee');
  const button = document.getElementById('bix-pulse');
  const status = document.getElementById('bix-status');
  const travel = document.getElementById('bix-travel');
  const readout = document.getElementById('bix-percent');
  const action = document.getElementById('bix-action-text');
  const scan = document.getElementById('bix-scan');
  const view = canvas?.closest('.bix-view');
  const context = canvas?.getContext('2d');
  if (!context || !view || !button || !status || !travel || !readout || !action || !scan) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const palette = {
    a:[249,172,66], h:[255,204,113], d:[56,35,29], s:[94,52,32], w:[181,221,220],
    k:[112,161,161]
  };
  // The real silhouette is redrawn from the repository's BotHive mascot.
  // Each visible square is a separate beveled solid, including the wing and antenna pixels.
  const motif = [
    '....d...d....',
    '....hh.hh....',
    '.....hsd.....',
    '.kww.hhd.wwk.',
    '.wwwhaashwww.',
    '..kkdaaasdk..',
    '...aaadaaa...',
    '...hhsssaa...',
    '....aaaaa....',
    '.....sad.....',
    '......h......'
  ];
  const cells = motif.flatMap((row, yi) => Array.from(row).flatMap((type,xi) => {
    if (type === '.') return [];
    const wing = type === 'w' || type === 'k';
    const x = xi-6, y = yi-5;
    return [{x,y,z:wing?-.84:.17*Math.cos(x*.43)-y*.035, base:palette[type],
      wing, part:wing?'wing':(type==='d'||type==='s'?'frame':'shell'), width:.945, height:.945, depth:wing?.54:.92,
      seed:Math.sin(x*12.9898+y*78.233)*.5+.5,
      orientation:wing ? Math.sign(x)*.14 : 0}];
  }));
  const corner = [
    [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
    [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]
  ];
  const faces = [
    {corners:[0,3,2,1],normal:[0,0,-1]},
    {corners:[4,5,6,7],normal:[0,0,1]},
    {corners:[0,1,5,4],normal:[0,-1,0]},
    {corners:[3,7,6,2],normal:[0,1,0]},
    {corners:[0,4,7,3],normal:[-1,0,0]},
    {corners:[1,2,6,5],normal:[1,0,0]}
  ];
  const point = { current: [-3,-2], next: [-3,-2], power:0 };
  const angle = {x:0,y:0,tx:0,ty:0};
  const peaks=[];
  const tear={target:0,current:0,velocity:0,immediate:false};
  let lastFrame=0,wire=false,drag=null,suppressClick=false;
  let W=0,H=0,pixel=1,raf=0,open=true,scale=1,near=0,ticks=0,reducedTimer=0;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const color = (base,light,added=0) => 'rgb('+base.map((c,i)=>Math.round(clamp(c*light+added*(1-.13*i),0,255))).join(',')+')';
  const wave = (x) => x<0||x>1?0:Math.sin(Math.PI*x)**1.28;
  function transform(x,y,z,ax,ay,az){
    let [c,s]=[Math.cos(ax),Math.sin(ax)];
    [y,z]=[y*c-z*s,y*s+z*c];
    [c,s]=[Math.cos(ay),Math.sin(ay)];
    [x,z]=[x*c+z*s,-x*s+z*c];
    [c,s]=[Math.cos(az),Math.sin(az)];
    return [x*c-y*s,x*s+y*c,z];
  }
  function project(p,cx,cy){
    const depth=scale*28/(28-p[2]);
    return [cx+p[0]*depth,cy+p[1]*depth,p[2]];
  }
  function polygon(pts){
    context.beginPath();context.moveTo(pts[0][0],pts[0][1]);
    for(let k=1;k<pts.length;k++)context.lineTo(pts[k][0],pts[k][1]);
    context.closePath();
  }
  function meter(x,y,r,opacity){
    if(opacity<=0)return;
    context.strokeStyle='rgba(255,185,91,'+opacity+')';context.lineWidth=1;
    context.beginPath();context.ellipse(x,y,r,r*.49,-.18,0,Math.PI*2);context.stroke();
  }


  function marker(line,accent,intensity){
    context.beginPath();context.moveTo(line[0][0],line[0][1]);
    for(let i=1;i<line.length;i++)context.lineTo(line[i][0],line[i][1]);
    context.lineWidth=1;context.globalAlpha=intensity;context.strokeStyle=accent;context.stroke();
    context.beginPath();const tip=line[line.length-1];context.arc(tip[0],tip[1],2.15,0,Math.PI*2);
    context.fillStyle=accent;context.fill();context.globalAlpha=1;
  }
  function separate(cell,t,burst){
    const {x,y,z,seed,part}=cell;
    if(part==='wing'){
      return [x+Math.sign(x)*(2.0+seed*.21)*t,y-.9*t,z-2.34*t,Math.sign(x)*t*.34];
    }
    if(part==='frame'){
      return [x-(2.8+seed*.39)*t,y+(.95+(seed-.5)*.38)*t,z-1.8*t,-.27*t];
    }
    return [x+(2.74+seed*.27)*t,y-(1.17+seed*.34)*t,z+2.14*t,.31*t+burst*.24];
  }
  function frame(now){
    raf=0;
    if(!W||!H||!open||document.hidden)return;
    if(!reduce.matches){
      const dec=.22;
      angle.x+=(angle.tx-angle.x)*dec;angle.y+=(angle.ty-angle.y)*dec;
      near+=(point.power-near)*.28;
      point.current[0]+=(point.next[0]-point.current[0])*.46;
      point.current[1]+=(point.next[1]-point.current[1])*.46;
    }
    while(peaks.length&&now-peaks[0].when>=1150)peaks.shift();
    const dt=Math.min(1.75,(now-(lastFrame||now-16.7))/16.7);lastFrame=now;
    if(reduce.matches || tear.immediate) {tear.current=tear.target;tear.velocity=0;tear.immediate=false}
    else {
      const hops=Math.max(1,Math.ceil(dt));
      for(let i=0;i<hops;i++){
        const h=dt/hops;
        tear.velocity=(tear.velocity+(tear.target-tear.current)*.132*h)*Math.pow(.71,h);
        tear.current+=tear.velocity*h;
      }
      if(Math.abs(tear.target-tear.current)<.0014 && Math.abs(tear.velocity)<.002) {tear.current=tear.target;tear.velocity=0}
    }
    const split=clamp(tear.current,0,1.085);
    const deformation=Math.sin(split*Math.PI)*.38+Math.min(.19,Math.abs(tear.velocity));
    view.style.setProperty('--tear',String(Math.min(1,split)));
    const active=peaks.length>0;
    const mechanical = active&&!reduce.matches;
    const cx=W*.511,cy=H*(.498+.047*split);
    scale=Math.min(W/(15.1+4.18*split),H/(13.3+2.27*split));
    context.setTransform(pixel,0,0,pixel,0,0);
    context.clearRect(0,0,W,H);
    // Framed optical stage, rather than another huge animation behind the headline.
    const halo=context.createRadialGradient(cx,cy+H*.184,0,cx,cy+H*.184,W*.43);
    halo.addColorStop(0,wire?'#83ffdd2a':'#f9af4b48');halo.addColorStop(.42,wire?'#83ffdd0f':'#f9af4b16');halo.addColorStop(1,'#f9af4b00');
    context.fillStyle=halo;context.fillRect(0,0,W,H);
    meter(cx,cy+scale*3.25,scale*5.2,.21);
    meter(cx,cy+scale*3.25,scale*6.45,.085);
    if(wire){
      context.lineWidth=.7;
      for(let n=1;n<5;n++){
        const k=.13+n*.136,x=W*k;
        context.strokeStyle='rgba(178,241,223,.24)';
        context.beginPath();context.moveTo(x,H*.087);context.lineTo(x,H*.10);context.stroke();
        context.beginPath();context.moveTo(x,H*.90);context.lineTo(x,H*.913);context.stroke();
      }
    }
    if(mechanical){
      for(const peak of peaks){
        const t=(now-peak.when)/1050;
        meter(cx,cy+scale*3.25,(4.4+3.9*t)*scale,Math.max(0,.44*(1-t)**2)*peak.depth);
      }
    }
    const qs=[];
        const ax=reduce.matches?-.21:-.21+angle.y*.22;
    const ay=reduce.matches?-.38:-.38+angle.x*.28;
    const az=-.117-split*.045;
    const annotations={wing:[],frame:[],shell:[]};
    const skeleton=split*.34;
    if(split>.18){
      context.setLineDash([4,5]);
      const outline=Array.from({length:6},(_,i)=>{
        const a=i/6*Math.PI*2;
        return project(transform(Math.cos(a)*5.15,Math.sin(a)*5.9,0,ax,ay,az),cx,cy);
      });
      context.strokeStyle='rgba(229,173,104,'+skeleton+')';
      polygon(outline);context.lineWidth=1;context.stroke();
      context.setLineDash([]);
    }
    for (const cell of cells) {
      let pushX=0,pushY=0,pushZ=0,glow=0;
      const {x,y,z,seed}=cell;
      if(!reduce.matches){
        const hdx=x-point.current[0],hdy=y-point.current[1],ds=Math.hypot(hdx,hdy);
        const e=ds>0 ? .83*Math.exp(-ds*ds/12)*near/ds:0;
        pushX+=hdx*e;pushY+=hdy*e;pushZ+=e*.77;
        for(const peak of peaks){
          const dx=x-peak.x,dy=y-peak.y,d=Math.hypot(dx,dy)+.35;
          const u=(now-peak.when-24*d)/760;
          const p=wave(u)*Math.exp(-1.4*clamp(u,0,1))*peak.depth;
          const s=Math.sin(u*7.2)*p/(d*.56+.6);
          pushX+=(dx*.25 + (seed-.5)*.57)*s;
          pushY+=(dy*.24 - .3)*s;
          pushZ+=(2.1+seed*.85)*p;
          glow+=p;
        }
      }
      const [px,py,pz,partY]=separate(cell,split,deformation);
      const tileR=cell.orientation+pushZ*.097*(seed-.5)+partY+split*(seed-.45)*.1;
      const tileX=split*(seed-.48)*.23;
      if(split>.32){
        const origin=project(transform(x,y,z,ax,ay,az),cx,cy);
        const moved=project(transform(px,py,pz,ax,ay,az),cx,cy);
        annotations[cell.part].push(moved);
        if(seed>.76){
          context.beginPath();context.moveTo(origin[0],origin[1]);context.lineTo(moved[0],moved[1]);
          context.strokeStyle=cell.part==='wing'?'rgba(153,226,220,'+skeleton+')':'rgba(230,165,100,'+skeleton+')';
          context.lineWidth=.52;context.stroke();
        }
      }
      const pts = corner.map(([a,b,d]) => {
        const [u,v,w]=transform(a*cell.width*.5,b*cell.height*.5,d*cell.depth*.5,tileX,tileR,0);
        return project(transform(px+u+pushX,py+v+pushY,pz+w+pushZ,ax,ay,az),cx,cy);
      });
      for(const face of faces){
        const [nx,ny,nz]=transform(...transform(...face.normal,tileX,tileR,0),ax,ay,az);
        if(!wire&&nz<.025)continue;
        const pp=face.corners.map(i=>pts[i]);
        const depth=pp.reduce((s,p)=>s+p[2],0)/4;
        const directed=clamp(nx*-.46+ny*-.73+nz*.49,0,1);
        const lit=.62+.58*directed+seed*.09;
        qs.push({pp,depth,lit,glow,base:cell.base,nz,part:cell.part});
      }
    }
    qs.sort((a,b)=>a.depth-b.depth);
    for(const {pp,lit,glow,base,nz,part} of qs){
      if(wire){
        const scanTone=part==='shell'?'157,235,210':part==='frame'?'253,198,159':'168,229,248';
        polygon(pp);
        if(nz>0){context.fillStyle='rgba('+scanTone+',.07)';context.fill();}
        context.lineWidth=Math.max(.64,scale*.035);
        context.strokeStyle='rgba('+scanTone+','+(nz>0?.63:.15)+')';context.stroke();
        continue;
      }
      const [p,q,r,s]=pp;
      const maxY=Math.max(...pp.map(x=>x[1])),minY=Math.min(...pp.map(x=>x[1]));
      const maxX=Math.max(...pp.map(x=>x[0])),minX=Math.min(...pp.map(x=>x[0]));
      const g=context.createLinearGradient(minX,minY,maxX+.01,maxY+.01);
      const warm=7+17*Math.min(glow,1)+4*split;
      g.addColorStop(0,color(base,lit+.30,warm+16));
      g.addColorStop(.35,color(base,lit+.09,warm));
      g.addColorStop(.62,color(base,lit-.09,warm-5));
      g.addColorStop(1,color(base,lit-.27,warm-14));
      polygon(pp);context.fillStyle=g;context.fill();
      context.lineWidth=Math.max(.65,scale*.048);
      context.strokeStyle=color(base,lit*.73+.19,warm-11);context.stroke();
      if (nz>.5) {
        context.beginPath();context.moveTo(p[0]+.4,p[1]+.55);context.lineTo(q[0]-.3,q[1]+.35);context.lineTo(r[0]-.45,r[1]-.25);
        context.lineWidth=Math.max(.55,scale*.030);context.strokeStyle=color(base,1.23+lit*.14,warm+28);context.stroke();
      }
    }
    if(split>.56){
      const a=clamp((split-.57)*2.4,0,.68);
      const mid=(list,which)=>list.reduce((best,k)=>which(k)<which(best)?k:best,list[0]);
      const w=mid(annotations.wing,k=>k[0]);
      const f=mid(annotations.frame,k=>-k[1]+k[0]*.22);
      const sh=mid(annotations.shell,k=>-k[0]+k[1]*.23);
      if(w)marker([[W*.143,H*.235],[W*.19,H*.235],[w[0],w[1]]],'#bdecdf',a);
      if(f)marker([[W*.219,H*.81],[W*.258,H*.81],[f[0],f[1]]],'#d29987',a);
      if(sh)marker([[W*.884,H*.286],[W*.833,H*.286],[sh[0],sh[1]]],'#ffc980',a);
    }
    if(!reduce.matches&&active) {
      // Brief glints travel away from the cell surface, then settle. No persistent particles.
      for(let i=0;i<33;i++){
        const peak=peaks[peaks.length-1],t=clamp((now-peak.when-i%8*15)/860,0,1);
        if(t===0||t===1)continue;
        const a=i*2.399963,r=scale*((2.9+(i%5)*.72)+(2.2+(i%7)*.30)*t);
        const k=wave(t)*(.66+(i%3)*.11);
        context.fillStyle='rgba(255,204,125,'+(k*.82)+')';
        context.fillRect(Math.round(cx+Math.cos(a)*r),Math.round(cy+Math.sin(a)*r*.76),1+scale*.065,1+scale*.065);
      }
    }
    if(!active&&!reduce.matches)view.classList.remove('is-pulsing');
    view.classList.add('is-drawn');
    const moved=Math.abs(angle.tx-angle.x)+Math.abs(angle.ty-angle.y)+Math.abs(point.power-near);
    if(!reduce.matches&&(active||moved>.003||Math.abs(tear.target-tear.current)>.0013||Math.abs(tear.velocity)>.002))kick();
  }

  function kick(){if(!raf&&open&&!document.hidden&&W&&H)raf=requestAnimationFrame(frame)}
  function fit(){
    const rect=view.getBoundingClientRect();
    W=rect.width;H=rect.height;pixel=Math.min(1.75,window.devicePixelRatio||1);
    canvas.width=Math.max(1,Math.round(W*pixel));canvas.height=Math.max(1,Math.round(H*pixel));
    kick();
  }
  function toggleTravel(x=0,y=0){
    const to=tear.target>.52?0:100;
    travel.value=String(to);
    setTravel(to,true);
    ticks+=1;view.dataset.pulseCount=String(ticks);
    view.classList.add('is-pulsing');
    document.dispatchEvent(new Event('studio:bix-pulse'));
    if(reduce.matches){
      clearTimeout(reducedTimer);
      reducedTimer=setTimeout(()=>view.classList.remove('is-pulsing'),550);
    }else{
      if(peaks.length>=3)peaks.shift();
      peaks.push({x,y,when:performance.now(),depth:to>0?.8:.55});
    }
    kick();
  }
  function localize(isCommit=false){
    const zh=document.documentElement.lang.startsWith('zh');
    const pct=Math.round(tear.target*100);
    const name=zh?(pct>=95?'完全拆解':pct>=48?'分开结构':pct>0?'滑出像素':'完整'):(pct>=95?'fully opened':pct>=48?'parts separated':pct>0?'moving parts':'assembled');
    travel.setAttribute('aria-valuetext',pct+'% / '+name);
    action.dataset.zh=tear.target>.52?'装回 Bix':'拆开 Bix';
    action.dataset.en=tear.target>.52?'Close Bix':'Open Bix';
    action.textContent=zh?action.dataset.zh:action.dataset.en;
    canvas.setAttribute('aria-label',zh?
      (pct>45?'Bix 拆解对照：银翼、蜜金外壳、石墨骨架':'完整的立体像素蜂 Bix'):
      (pct>45?'Bix exploded view: wings, gold shell, graphite core':'Assembled 3D pixel bee Bix'));
    if(isCommit)status.textContent=(zh?'Bix：':'Bix: ')+name+' '+pct+'%';
  }
  function setTravel(raw,isCommit=false,immediate=false){
    const value=clamp(Math.round(raw),0,100);
    tear.target=value/100;
    tear.immediate=immediate;
    travel.style.setProperty('--pct',value+'%');
    readout.textContent=value+'%';
    view.dataset.teardown=String(value);
    localize(isCommit);
    kick();
  }
  travel.addEventListener('input',()=>setTravel(Number(travel.value),false,true));
  travel.addEventListener('change',()=>localize(true));
  new MutationObserver(()=>localize()).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  setTravel(Number(travel.value),false,true);
  view.addEventListener('pointermove',e=>{
    if(drag?.active||reduce.matches||e.pointerType==='touch')return;
    const r=view.getBoundingClientRect();
    const x=e.clientX-r.left,y=e.clientY-r.top;
    angle.tx=clamp((x/W-.5)*1.7,-1,1);angle.ty=clamp((y/H-.5)*1.6,-1,1);
    point.next=[(x-W*.511)/scale,(y-H*.498)/scale];point.power=1;kick();
  },{passive:true});
  view.addEventListener('pointerleave',()=>{angle.tx=angle.ty=point.power=0;kick()},{passive:true});
  view.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    suppressClick=false;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,value:Number(travel.value),active:false};
  });
  view.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.active){
      if(Math.abs(dx)<8||Math.abs(dy)>Math.abs(dx)*.83)return;
      drag.active=true;suppressClick=true;
      angle.tx=angle.ty=point.power=0;
      view.setPointerCapture(e.pointerId);
      view.classList.add('is-scrubbing');
    }
    const value=clamp(Math.round(drag.value+dx/Math.min(275,W*.62)*100),0,100);
    travel.value=String(value);setTravel(value,false,true);
  });
  function endDrag(e){
    if(!drag||e.pointerId!==drag.id)return;
    if(drag.active){
      suppressClick=true;
      localize(true);
      if(view.hasPointerCapture(e.pointerId))view.releasePointerCapture(e.pointerId);
    }
    drag=null;view.classList.remove('is-scrubbing');
  }
  view.addEventListener('pointerup',endDrag);
  view.addEventListener('pointercancel',endDrag);
  view.addEventListener('lostpointercapture',endDrag);
  view.addEventListener('click',e=>{
    if(suppressClick){suppressClick=false;return;}
    const r=view.getBoundingClientRect();
    toggleTravel((e.clientX-r.left-W*.511)/scale,(e.clientY-r.top-H*.498)/scale);
  });
  scan.addEventListener('click',()=>{
    wire=!wire;
    scan.setAttribute('aria-pressed',String(wire));
    view.dataset.mode=wire?'wireframe':'solid';
    const zh=document.documentElement.lang.startsWith('zh');
    status.textContent=zh?(wire?'Bix 已切换为线框视图':'Bix 已切换为材质视图'):(wire?'Bix is now in wireframe view':'Bix is now in material view');
    kick();
  });
  button.addEventListener('click',()=>toggleTravel());
  new ResizeObserver(fit).observe(view);
  new IntersectionObserver(([entry])=>{
    open=entry.isIntersecting;
    if(open)kick();
    else if(raf){cancelAnimationFrame(raf);raf=0}
  }).observe(view);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&raf){cancelAnimationFrame(raf);raf=0}else kick()});
  reduce.addEventListener('change',()=>{peaks.length=0;angle.x=angle.y=angle.tx=angle.ty=point.power=near=0;view.classList.remove('is-pulsing');kick()});
  fit();
})();
