// One clock for the glass, wing strokes, burn front and wordmark handoff.
(() => {
  const root = document.documentElement;
  const body = document.body;
  if (body.hasAttribute("data-phoenix")) return;
  body.setAttribute("data-phoenix", "");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const dashboard = document.getElementById("dashboard");
  const login = document.getElementById("login-submit");
  const failure = document.getElementById("error");
  const word = document.querySelector(".brand span+span");
  const art = new Image();
  art.src = "assets/phoenix-512.png?v=2";
  const clamp = t => Math.max(0, Math.min(1, t));
  const smooth = t => (t = clamp(t), t*t*(3-2*t));
  const mix = (a,b,t) => a+(b-a)*t;
  const tau = Math.PI*2;
  const fract = n => n-Math.floor(n);
  const seed = n => fract(Math.sin(n*93.31+1.71)*8925.16);

  // Masks in the supplied 512px artwork's coordinates. Shoulder and wrist
  // move out of phase, and the long tail follows the change of heading.
  const masks = {
    left: "M281 228 Q249 214 246 171 Q244 158 232 138 L219 120 Q218 135 226 156 Q198 110 203 82 Q193 101 196 130 Q179 95 184 68 Q166 93 174 127 Q156 106 159 90 Q144 116 159 151 L144 129 Q137 153 164 183 L125 151 Q131 182 154 202 L134 194 Q138 212 166 223 L149 220 Q164 236 193 241 L167 244 Q180 253 202 251 L192 258 Q193 265 213 260 L207 267 Q223 272 234 264 L225 272 Q254 282 275 249Z",
    right: "M309 234 Q332 227 343 202 Q351 184 377 174 L367 195 Q397 185 432 131 Q430 172 409 192 L446 162 Q441 193 413 212 L446 196 Q432 222 408 230 L428 230 Q410 245 391 246 L411 246 Q398 258 373 259 L386 264 Q376 273 356 268 L371 278 Q359 284 342 276 L355 285 Q340 292 326 280 L336 291 Q322 295 302 277 L302 252Z",
    head: "M271 233 Q283 223 279 215 L270 214 Q285 202 280 186 L272 187 L282 178 Q268 179 260 162 Q270 168 283 164 Q265 162 265 139 Q275 161 300 154 Q287 153 281 146 Q286 156 303 153 Q313 152 321 161 Q334 160 335 173 Q329 164 310 181 Q304 193 321 221 L315 218 L324 236 L311 273 L286 282 Z",
    breast: "M232 265 Q252 252 265 222 L280 225 L292 206 L310 211 Q337 257 294 285 L270 298 L262 316 L259 310 L252 319 L247 311 L230 321 L235 306 L218 319 Q216 293 232 265Z",
    tail: "M262 253 Q229 300 192 298 L215 302 Q173 316 148 305 L158 315 Q188 326 202 318 Q179 332 152 333 L178 335 Q129 360 120 407 Q146 366 164 365 Q136 382 142 427 Q154 391 173 391 Q145 423 153 449 Q167 420 183 406 Q172 475 115 496 Q224 477 199 387 Q205 405 205 428 Q230 391 195 365 Q219 348 224 319 L238 304 L233 326 L247 304 L270 268Z",
    feet: "M238 310 L254 333 Q258 334 267 347 L268 354 L262 347 L254 345 Q269 370 253 374 Q260 360 248 351 Q236 353 242 367 Q225 356 243 342 L251 339 L232 317Z M266 283 L281 318 L299 329 L303 344 L297 335 L296 348 L290 334 L285 339 L286 332 L278 338 L281 328 L276 323 L264 302 L257 316Z"
  };
  const parts = {};
  function prepareArt() {
    for (const [name,path] of Object.entries(masks)) {
      const part = document.createElement("canvas");
      part.width = part.height = 512;
      const p = part.getContext("2d");
      p.clip(new Path2D(path));
      p.drawImage(art,0,0,512,512);
      // Remove white matte fringing inside the moving feather outlines.
      if (name!=="head") {
        const pixels=p.getImageData(0,0,512,512);
        const data=pixels.data;
        for(let i=0;i<data.length;i+=4){
          data[i+3]*=clamp((data[i]-data[i+2])/62);
        }
        p.putImageData(pixels,0,0);
      }
      parts[name] = part;
    }
  }
  function bird(c, x, y, size, phase, heading, tilt, free) {
    const stroke = Math.sin(phase), wrist = Math.sin(phase-.68);
    c.save();
    c.translate(x,y - size*.033*stroke);
    c.rotate(tilt);
    c.scale(size/320,size/320);
    c.scale(.81+.19*free,.92+.08*free);
    c.translate(-284,-246);
    function part(key, px, py, angle, sx=1, sy=1) {
      c.save();
      c.translate(px,py);
      c.rotate(angle);
      c.scale(sx,sy);
      c.drawImage(parts[key],-px,-py);
      c.restore();
    }
    const facing = Math.max(.15,Math.abs(heading));
    part("tail",244,271,.11*Math.sin(phase-1.25)-free*(1-heading)*.29,1,.98+.05*wrist);
    part("feet",257,301,.15*free,1,.95-free*.33);
    for (const side of [-1,1]) {
      const px = side<0?273:307;
      c.save();
      c.translate(px,239);
      c.rotate(side*(.24 - stroke*(.40+free*.26)));
      c.scale((1-.12*Math.abs(stroke))*(1+side*.12*heading*free),1);
      c.transform(1,-side*.14*wrist,side*.09*wrist,1,0,0);
      c.drawImage(parts[side<0?"left":"right"],-px,-239);
      c.restore();
    }
    part("breast",284,247,0);
    part("head",293,225,-.08*wrist,heading<0?-facing:facing);
    c.restore();
  }

  function glow(c,x,y,r,color) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color); g.addColorStop(1,"rgba(255,64,0,0)");
    c.fillStyle=g; c.fillRect(x-r,y-r,2*r,2*r);
  }
  // Faceted reflections and an inner rim keep the glass translucent.
  const shell = new Path2D("M-76 -80 A76 76 0 0 1 76 -80 L76 80 A76 76 0 0 1 -76 80Z");
  function glass(c,front,heat) {
    c.save();
    c.rotate(.665);
    const g=c.createLinearGradient(-76,0,76,0);
    const stops=front ? [[0,"#fff9"],[.045,"#fc925d55"],[.12,"#fff2"],[.19,"#fff0"],[.77,"#fff0"],[.92,"#fc9b5c26"],[.985,"#ffdd94ae"],[1,"#fff5"]]
      : [[0,"#75839d"],[.07,"#222332"],[.3,"#451a25"],[.7,"#230e17"],[1,"#64738c"]];
    for (const [s,color] of stops) g.addColorStop(s,color);
    c.fillStyle=g;c.fill(shell);
    if (front) {
      c.strokeStyle="#fffbd6af"; c.lineWidth=1.2; c.stroke(shell);
      c.scale(.955,.976);
      c.strokeStyle="#f9be9860"; c.stroke(shell);
      c.clip(shell);
      glow(c,0,88,85,"rgba(255,73,8,"+(.1+.42*heat)+")");
      c.fillStyle="#ffffff65";
      c.fill(new Path2D("M-63 60 L-64 -76 Q-62 -126 -15 -141 L-1 -127 Q-49 -116 -51 -67 Z"));
      c.fillStyle="#ffffffb0";
      c.fill(new Path2D("M70 19 L69 81 Q64 122 29 139 Q58 117 62 78Z"));
    }
    c.restore();
  }

  // Fracture into adjoining wedges, then let each shard tumble under gravity.
  function debris(c,dt) {
    const t=clamp(dt/.85);
    c.save();c.rotate(.665);c.globalAlpha=1-smooth(t);
    for(let i=0;i<28;i++) {
      const a=tau*i/28, b=tau*(i+1)/28;
      const vx=Math.cos(a), vy=Math.sin(a);
      const radius=70+seed(i)*190;
      c.save();
      c.translate(vx*t*radius,vy*t*radius+125*t*t);
      c.scale(1-t*.55,1-t*.45);
      c.rotate((seed(i+73)-.5)*t*3);
      c.clip(shell);
      c.beginPath();
      c.moveTo(vx*12,vy*12);c.lineTo(vx*175,vy*175);
      c.lineTo(Math.cos(b)*175,Math.sin(b)*175);
      c.lineTo(Math.cos(b)*39,Math.sin(b)*46);c.closePath();
      c.fillStyle=i%3 ? "#ffe7ba30":"#b2def952"; c.fill();
      c.strokeStyle="#fff8e4ad"; c.lineWidth=.8;c.stroke();
       c.clip(); c.lineWidth=5;c.stroke(shell);
      c.restore();
    }
    c.restore();
  }

  function fire(c,x,y,spread,reach,time,n) {
    c.save();c.translate(x,y);
    c.globalCompositeOperation="lighter";
    for(let i=0;i<n;i++){
      const f=fract(time*1.75+seed(30+i)), side=seed(i+78)*2-1;
      const dx=spread*side+Math.sin(f*6+i)*reach*.06;
      const dy=-f*reach*(.42+seed(i)*.58);
      c.globalAlpha=(1-f)*.76;
      if(i%4===0) {
        c.fillStyle="#ffbd54"; c.fillRect(dx,dy,1.25,3);
      } else {
        const r=reach*(1-f)*(.015+.041*seed(i+27));
        c.beginPath(); c.moveTo(dx-r,dy);
        c.bezierCurveTo(dx-r,dy+r*1.7,dx+r,dy+r*1.7,dx+r,dy);
        c.bezierCurveTo(dx+r*1.5,dy-r,dx-r,dy-r*1.7,dx+side*r*1.7,dy-r*5);
        c.quadraticCurveTo(dx-r,dy-r,dx-r,dy);
        const flame=c.createLinearGradient(dx,dy+r,dx,dy-5*r);
        flame.addColorStop(0,"#ff510000");
        flame.addColorStop(.3,i%3?"#f4370899":"#ff9213df");
        flame.addColorStop(1,"#ff3b0500");
        c.fillStyle=flame;c.fill();
      }
    }
    c.restore();
  }

  // The name is drawn with the navbar's actual font. Both halves meet at
  // the bird's x coordinate, so the new word follows the flame on any screen.
  function lettering(c,layout,x,elapsed,opacity) {
    const {w,h,brand,face,fontSize,span,ty} = layout;
    const dock=smooth((elapsed-2.22)/.56);
    const size=mix(fontSize,face.size,dock);
    const target=brand.width ? brand.left+brand.width/2 : layout.mark;
    const cx=mix(w/2,target,dock), cy=mix(ty,brand.width ? brand.top+brand.height/2 : layout.iconY,dock);
    c.save();
    c.globalAlpha=opacity*(brand.width?1:1-dock);
    c.textBaseline="middle";c.textAlign="center";
    c.font=face.weight+" "+size+"px "+face.family;
    if ("letterSpacing" in c) c.letterSpacing=(-.06*size)+"px";
    const split=elapsed<1.03 ? 0 : elapsed>1.86 ? w : x;
    function text(label,left,right,color) {
      c.save(); c.beginPath();c.rect(left,0,right-left,h);c.clip();
      c.fillStyle=color;c.fillText(label,cx,cy+size*.045);
      c.restore();
    }
    text("eitfira",split,w,"#fff5e4");
    const ink=c.createLinearGradient(cx-span*.5,0,cx+span*.5,0);
    ink.addColorStop(0,"#fff6df");ink.addColorStop(.49,"#ffbc5e");ink.addColorStop(1,"#ff5727");
    text("eitWeb",0,split,dock>.72 ? face.color:ink);
    if(split>0 && split<w) {
      glow(c,split,ty,size*.93,"#ff5300da");
      fire(c,split,ty+size*.32,size*.13,size*1.35,elapsed,56);
    }
    c.restore();
  }

  function layout(stage,c) {
    const w=stage.clientWidth,h=stage.clientHeight;
    const ratio=Math.min(devicePixelRatio||1,2,1800/Math.max(w,h));
    c.canvas.width=Math.round(w*ratio); c.canvas.height=Math.round(h*ratio);
    c.setTransform(ratio,0,0,ratio,0,0);
    const brand=word.getBoundingClientRect(),icon=document.querySelector(".brand-mark").getBoundingClientRect();
    const style=getComputedStyle(word);
    const face={weight:style.fontWeight,size:parseFloat(style.fontSize),family:style.fontFamily,color:style.color};
    const fontSize=Math.min(128,w*.203,h*.19);
    c.font=face.weight+" "+fontSize+"px "+face.family;
    const span=c.measureText("eitWeb").width;
    return {w,h,brand,face,fontSize,span,mark:icon.x+icon.width/2,iconY:icon.y+icon.height/2,ty:h*.37,
      unit:Math.min(1.22,w/390,h/490),scale:ratio};
  }

  function flightPath(l,t,intro) {
    const {w,h,ty,span,unit}=l;
    const x=w/2,y=h/2,side=Math.min(w*.405,span*.58);
    if (!intro) {
      const p=clamp(t/2.09);
      const d=.32*(1-(1-p)**4)+.68*p**3;
      return [x+(x+110*unit)*d, y-(y+140*unit)*d,1];
    }
    // A forward surge, a bank to the left, then a rising pass across the title.
    const k=clamp(t/.4);
    if(t<.4) return [x+side*(1-(1-k)**3),y-(y-ty)*.48*smooth(k),1-2*smooth((k-.72)/.28)];
    if(t<1.03) {
      const p=(t-.4)/.63;
      return [x+side*(1-2*smooth(p)),mix(y-(y-ty)*.48,ty,smooth(p))+.044*h*Math.sin(p*Math.PI),-1+2*smooth((p-.72)/.28)];
    }
    if(t<1.86) {
      const p=(t-1.03)/.83;
      return [x+side*(2*p*p*(2-p)-1),ty-Math.sin(p*Math.PI)*l.fontSize*.14,1];
    }
    const p=clamp((t-1.86)/.41);
    return [x+side+(x-side+160*unit)*p,ty-(ty+160*unit)*p*p,1];
  }

  function draw(scene,time,t) {
    const {c,l,intro,stage}=scene;
    const {w,h,unit}=l;
    c.clearRect(0,0,w,h);
    const finish=intro?2.8:2.28;
    stage.style.setProperty("--veil",1-smooth((t-finish+.48)/.48));
    const pulse=(1-Math.cos(time*tau))*.5;
    const phase=t<0 ? time*tau : t*tau*2.2;
    const [x,y,heading]=flightPath(l,Math.max(0,t),intro);
    const scale=unit*mix(137,intro?103:141,smooth(t/.4));
    if(t<.9) {
      c.save();c.translate(w/2,h/2);c.scale(unit,unit);
      glow(c,0,0,214,t<0?"rgba(247,58,9,"+(.19+.3*pulse)+")":"rgba(255,135,21,"+(.86*(1-smooth(t/.85)))+")");
      if(t<0) {
        glass(c,false,pulse);
        c.save();c.rotate(.665);c.clip(shell);c.rotate(-.665);
        glow(c,0,14,126,"#fc3906d0");
        fire(c,0,65,65,100+125*pulse,time,94);
        c.restore();
      } else debris(c,t);
      c.restore();
    }
    if(intro && t>.34) lettering(c,l,x,t,smooth((t-.34)/.18));
    if(t>=0 && t<2.29) {
      c.save();
      c.globalCompositeOperation="lighter";
      for(let i=1;i<=34;i++){
        const f=i/34;
        const [tx,ty]=flightPath(l,Math.max(0,t-.28*f),intro);
        const r=scale*(1-f)*.097;
        c.fillStyle="rgba(254,72,4,"+((1-f)*.30)+")";
        c.beginPath();c.arc(tx,ty+scale*.19,r,0,tau);c.fill();
        c.fillStyle="rgba(255,164,33,"+(1-f)+")";
        c.fillRect(tx+(seed(i)-.5)*scale*f,ty+scale*f*.45,1.65,2.7);
      }
      c.restore();
      glow(c,x,y,scale*.84,"#ff5b044f");
    }
    if(t<0) {
      c.save();c.translate(w/2,h/2);c.rotate(.665);c.scale(unit,unit);c.clip(shell);
      c.scale(1/unit,1/unit);c.rotate(-.665);c.translate(-w/2,-h/2);
    }
    if(t<2.29) bird(c,x,y,scale,phase,heading,t<0?-.1:.15*heading+.08*Math.sin(t*9),smooth(t/.32));
    if(t<0) c.restore();
    if(t<0) {
      c.save();c.translate(w/2,h/2);c.scale(unit,unit);
      glass(c,true,pulse);
      c.restore();
    }
    return t>=finish;
  }

  let active, displayed=false;
  function commit(scene) {
    const paint=scene.paint;
    scene.paint=null;
    if(paint) {
      displayed=scene.next;
      paint();
    }
  }
  function stop() {
    const scene=active;
    active=null;
    root.classList.remove("igniting","flying","docking","leaving");
    if (!scene) return;
    cancelAnimationFrame(scene.frame);
    clearTimeout(scene.limit);
    scene.stage.remove();
    for(const el of scene.locked) el.inert=false;
    commit(scene);
    if(scene.next && !document.hidden) document.getElementById("home-toggle")?.focus({preventScroll:true});
  }

  function start(intro,ready=false,paint=null,next=false) {
    if (active) stop();
    if (reduced.matches || document.hidden) { stop(); return false; }
    const stage=document.createElement("div");
    stage.setAttribute("aria-hidden","true");
    stage.className="flight-stage"+(intro?"":" crossing");
    const canvas=document.createElement("canvas");
    const c=canvas.getContext("2d");
    if(!c) { stop();return false; }
    stage.append(canvas);body.append(stage);
    const locked=[...document.querySelectorAll("header:not([inert]), main:not([inert])")];
    for(const el of locked) el.inert=true;
    root.classList.add("flying");
    if(intro) root.classList.add("docking");
    root.classList.remove("igniting","leaving");
    const scene=active={stage,c,intro,ready,paint,next,locked,limit:setTimeout(stop,18500)};
    function tick(now) {
      if(active!==scene) return;
      try {
        if (!parts.head) {
          if (art.complete && !art.naturalWidth) return stop();
          if (art.naturalWidth) prepareArt();
        }
        if(parts.head) {
          scene.start ??= now;
          if(!scene.l || (scene.ready && !scene.measured)) {
            scene.l=layout(stage,c);scene.measured=scene.ready;
          }
          const time=(now-scene.start)/1000;
          if(scene.ready && scene.breakAt==null) scene.breakAt=Math.max(1,Math.ceil(time));
          const t=time-(scene.breakAt??Infinity);
          if(time>=.64) commit(scene);
          if(draw(scene,time,t)) return stop();
        }
        scene.frame=requestAnimationFrame(tick);
      } catch (error) {
        stop();
        console.error("Phoenix animation unavailable",error);
      }
    }
    scene.frame=requestAnimationFrame(tick);
    return true;
  }

  // Hold the previous screen under the frosted layer until the first stroke.
  // New snapshots replace pending data without restarting the animation.
  window.eitFlight={
    switchView(next,paint) {
      if(document.hidden || reduced.matches || document.querySelector("dialog[open]")) {
        if(active) { active.paint=null; stop(); }
        displayed=next;
        return false;
      }
      if(active?.paint && active.next===next) { active.paint=paint;return true; }
      if(displayed===next) {
        if(active?.paint) { active.paint=null;stop(); }
        return false;
      }
      if(start(false,true,paint,next)) return true;
      displayed=next;
      return false;
    }
  };
  const onReady=()=>{
    if(failure && !failure.hidden) return stop();
    // Older cached dashboard modules may still update the DOM directly.
    if (dashboard && !dashboard.hidden && !active && !document.hidden) {
      const showing=!document.getElementById("home-toggle").hidden;
      if (displayed!==showing) { displayed=showing; start(false,true); }
    }
    if(active && ((dashboard && !dashboard.hidden) || (login && !login.disabled))) active.ready=true;
  };
  const observer=new MutationObserver(onReady);
  for(const el of [dashboard,failure,login,document.getElementById("home-toggle")]) if(el) observer.observe(el,{attributeFilter:["hidden","disabled"]});
  window.addEventListener("resize",()=>{if(active) active.l=null;});
  window.addEventListener("pagehide",stop);
  document.addEventListener("visibilitychange",()=>{ if(document.hidden) stop(); });
  reduced.addEventListener?.("change",stop);
  document.addEventListener("keydown",e=>{if(e.key==="Escape" && active) stop();});

  // Carry only the kind of navigation across sign-in/sign-out redirects.
  // No account identifiers, form contents or screen snapshots are persisted.
  let crossing=false, submitted=false, leaving=false;
  try {
    const key="eitWeb:crossing";
    const stamp=Number(sessionStorage.getItem(key));
    crossing=Date.now()-stamp<10000;
    sessionStorage.removeItem(key);
    window.addEventListener("pagehide",()=>{
      if(!reduced.matches && (leaving || login?.disabled && submitted))
        sessionStorage.setItem(key,String(Date.now()));
    });
  } catch { /* Storage is optional. */ }

  document.getElementById("login-form")?.addEventListener("submit",()=>{
    submitted=true;
    if(!reduced.matches) root.classList.add("leaving");
  });
  if(login) new MutationObserver(()=>{
    if(!login.disabled) {
      submitted=false;
      root.classList.remove("leaving");
    }
  }).observe(login,{attributeFilter:["disabled"]});
  for(const el of [document.getElementById("sign-out"),document.querySelector(".brand")]) {
    el?.addEventListener("click",()=>{
      if(!reduced.matches) {
        leaving=true;
        root.classList.add("leaving");
        setTimeout(()=>{root.classList.remove("leaving");if(!el.disabled) leaving=false;},700);
      }
    });
  }
  start(!crossing);
  onReady();
})();
