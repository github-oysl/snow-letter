import { memoryUniforms, starlight } from "./starlight.js";
import { modelPoints, parcelPoints, plate, kneesY, anklesY } from "./delivery.js";
import { createRider } from "./rider.js";
import * as T from "three";
import { random } from "./art.js";
import { snowHeight } from "./winter.js";
const joints = `
mat2 spin(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
attribute vec4 skin;
uniform mat4 bones[13], riderRoot;
// The additive star layers need a shared foreground silhouette at the handoff.
float behindBox(vec2 pos,vec3 box) {
  vec2 q=(pos-box.xy)/max(.01,box.z);
  float side=abs(q.x);
  float edge=max(side-174.,max(-q.y-185.+.27*side,q.y-134.+.20*side));
  return mix(.045,1.,smoothstep(-9.,19.,edge));
}
vec2 riderPosition(vec4 courier,vec3 ride) {
  vec4 base=vec4(courier.xyz,1.);
  vec4 body;
  vec2 bind=vec2(${plate.cx},${plate.cy})+base.xy*vec2(1.,-1.)/(${plate.unit}*(1.-base.z/1150.));
  vec4 deer=bones[12]*base;
  if(courier.w>=1.){
    int leg=int(courier.w)-1;
    float y=bind.y;
    float start=vec4(${kneesY.join(",")})[leg];
    float ankle=vec4(${anklesY.join(",")})[leg];
    vec4 upper=bones[4+leg]*base;
    vec4 lower=bones[8+leg]*base;
    body=mix(deer,mix(upper,lower,smoothstep(ankle-32.,ankle+32.,y)),smoothstep(start,start+52.,y));
  } else {
    body=mix(base,deer,smoothstep(815.,mix(1012.,890.,smoothstep(670.,730.,bind.y)),bind.x));
    body=mix(body,bones[0]*base,skin.x);
    body=mix(body,bones[1]*base,skin.z);
    body=mix(body,bones[2]*base,skin.y);
    body=mix(body,bones[3]*base,skin.w);
  }
  body=riderRoot*body;
  return ride.xy+ride.z*body.xy*1150./(1150.-ride.z*body.z);
}
`;
const vertexShader = `
attribute vec3 ink, paper, glyph, branch, orbit;
attribute vec4 seed, snowfall;
uniform vec2 viewSize;
attribute vec4 courier;
attribute vec3 present;
attribute vec3 courierColor,presentColor;
uniform vec3 ride, gift, hooves[4];

${memoryUniforms}
uniform float scene,clockTime,density,angle,zoom,aspect,photoAngle;
uniform vec2 hand;
varying vec3 tint;
varying float lum,glint;
${joints}
float delay(float t,float by){return smoothstep(by*.34, .64+by*.34, t);}
void main(){
  float a=seed.x,b=seed.y,c=seed.z,k=seed.w;
  glint=0.;
  float time=clockTime;
  float flicker=.79+.21*sin(time*(1.2+c*3.)+a*75.);
  vec3 warm=mix(vec3(.99,.44,.10),vec3(1.,.94,.72),b);
  vec3 ice=mix(vec3(.39,.66,.99),vec3(1.,.98,.87),b);
  float write=delay((scene-.11)/.89,clamp(.48-glyph.y/650.+(glyph.x/2600.)+.13*a,0.,1.));
  vec3 p=mix(paper,glyph,write);
  float arc=sin(write*3.14159);
  p.xy+=arc*vec2(145.*sin(4.*write+a*6.28)+65.*(k-.5),100.+110.*cos(6.*write+b*5.));
  p.z+=arc*(k-.5)*250.;
  float flash=1.-smoothstep(.0,.045,abs(length(paper.xy-vec2(-3.,-19.))/360.-(scene-.065)*5.));
  tint=mix(ink,warm,write)+vec3(1.,.52,.09)*flash*3.;
  float size=mix(4.2,2.1,write)*(1.+c*.45);
  lum=smoothstep(.0,.19,scene)*(.56+.36*c)*flicker;
  if(scene>1.){
    float fall=clamp((scene-1.)/.60,0.,1.);
    float melt=delay(fall/.19,clamp(.44-glyph.x/1050.+a*.45,0.,1.));
    float height=clamp((branch.y+335.)/680.,0.,1.);
    float launch=.53*height+.13*a;
    float form=smoothstep(launch,launch+.335,(scene-1.6)/.4);
    // As the letter dissolves, only the flakes in focus catch moonlight.
    // The rest keep travelling to their own landing spots under the snow.
    float x=snowfall.x, stop=snowfall.y, bank=snowfall.z, depth=snowfall.w;
    float remaining=max(stop-fall,0.);
    float arrived=1.-smoothstep(0.,.035,remaining);
    float landing=(-1.+bank*(stop-.10)/.84)*viewSize.y;
    float descent=remaining*(2.32+1.8*depth)*viewSize.y;
    float breeze=36.*sin(time*.78+x*3.)+19.*sin(time*(.8+.56*a)+k*36.);
    vec3 snow=vec3(x*viewSize.x+breeze*smoothstep(0.,.14,remaining),landing+descent,0.);
    vec3 flying=mix(glyph,snow,melt);
    flying.x+=sin(melt*3.14159)*120.*sin(b*5.+time);
    vec3 tree=branch;
    tree.xz=spin(angle)*tree.xz;
    tree*=zoom;
    float spread=smoothstep(2.,3.,scene);

    vec3 ring=orbit;
    ring.xz=spin(time*.07+photoAngle)*ring.xz;
    ring.x*=aspect;
    ring.y+=.28*ring.z+sin(time*.55+2.*b)*27.;
    ring.y+=120.*sin(ring.x*.0028+time*.1);
    vec2 q=position.xy;
    float pictureRadius=length(q);
    float rim=smoothstep(.53,1.09,pictureRadius);
    float wake=sin(q.y*12.+q.x*4.+time*.5)*.12;
    float trace=scene>4.&&scene<4.4?1.:appearance;
    float develop=smoothstep(-.21,.13,revealLine(q,trace)+wake*.36);
    develop*=smoothstep(.0,.16,trace)*step(.20,a);
    float glitter=sin(develop*3.14159);
    vec2 drift=vec2(sin(b*28.+time*.35),cos(k*73.+time*.41));
    vec2 memoryPos=q*frame+vec2(0.,frameY);
    if(skyPhoto>.5){
      vec2 source=vec2(0.,viewSize.y*.8);
      float pull=1.-smoothstep(0.,.80,trace);
      ring.xy=mix(ring.xy,source+(ring.xy-source)*.17,pull*smoothstep(2.22,2.84,scene)*step(.2,a));
      memoryPos.y+=glitter*frame.y*.08;
    }
    memoryPos+=rim*rim*(drift*61.+q*(k*k*165.+wake*93.));
    vec3 light=vec3(0.);
    float contour=0.;
    if(develop>0.){
      vec2 uv=pictureUV(q);
      light=texture2D(memory,uv).rgb;
      vec3 across=texture2D(memory,uv+vec2(.005,0.)).rgb;
      vec3 up=texture2D(memory,uv+vec2(0.,.005)).rgb;
      contour=smoothstep(.065,.52,length(light-across)+length(light-up));
    }
    ring.xy=mix(ring.xy,memoryPos,develop)+glitter*drift*112.;
    vec3 target=mix(tree,ring,spread);
    target.xz=spin(sin(spread*3.14159)*(1.+.7*a))*target.xz;
    p=mix(flying,target,form);
    float spiral=sin(form*3.14159);
    p.x+=spiral*(72.+65.*b)*sin(8.*form+6.28*k);
    p.y+=spiral*(30.+64.*b);
    p.z+=spiral*95.*cos(8.*form+6.28*k);
    float perspective=930./max(580.,930.-p.z);
    p.xy*=mix(1.,perspective,form*(1.-spread));
    vec3 treeColor=mix(vec3(.002,.112,.056),vec3(.076,.68,.37),b*b);
    if(k>.73) treeColor=warm*1.1;
    if(k>.93) treeColor=mix(vec3(1.,.10,.04),vec3(1.,.83,.36),step(.33,b))*1.55;
    if(k>.978)treeColor=vec3(1.,.69,.21);
    tint=mix(mix(warm,ice,melt),mix(treeColor,mix(ice,warm,step(.48,b)),spread),form);
    float treeSize=k>.978?3.+c*2.:(k>.93?4.+6.*c:(k>.73?2.6+1.8*c:2.+2.6*c));
    size=mix(mix(size,3.1+3.7*depth,melt),mix(treeSize*zoom*perspective,2.+c*4.,spread),form);
    float snowLight=step(.978,a)*(.24+.65*depth);
    lum*=mix(1.,mix(snowLight,.003+.14*step(.995,a),arrived),melt*(1.-form));
    lum+=.42*spiral*pow(c,4.);
    tint=mix(tint,warm,spiral*.81);
    lum*=mix(1.,mix(.50+.55*flicker,.25+.59*step(.88,c),spread),form);
    float depthLight=.44+.56*smoothstep(-90.,80.,tree.z);
    float decor=(k>.978?.54:(k>.93?.88:(k>.73?.79:1.)))*depthLight;
    lum*=mix(1.,decor*(.47+.53*clamp((300.-branch.y)/320.,0.,1.)),form*(1.-spread));
    lum*=mix(1.,.14,spread);
    vec3 starColor=mix(vec3(.42,.68,1.),vec3(1.,.79,.41),step(.63,b));
    tint=mix(tint,starColor,spread);
    if(scene>2.16){
      float shining=smoothstep(.91,1.,c)*(.5+.5*sin(time*2.+k*14.));
      float edge=mix(.045,.53,rim)+.49*contour+.39*shining;
      float brightness=mix(.15+.12*k,edge,develop)+.56*glitter;
      lum=mix(lum,brightness*(.24+c*.52)*flicker,develop);
      tint=mix(tint,mix(light*1.4,starColor,.48),develop);
      size=mix(size,1.5+2.8*c+glitter*2.,develop);
      glint=develop*step(.998,b)*(.5+.5*sin(time*2.6+19.*a));
    }
    if(scene>4.){
      float stage=scene-4.;
      float collect=delay(stage/.232,a);
      // One group carries the actual parcel for the entire trip.
      float carried=step(.28,a)*(1.-step(.495,a));
      float deliver=max(carried,smoothstep(.835+.074*b,.926+.073*b,stage));
      float open=smoothstep(1.,1.46,stage);
      float lift=delay((stage-1.38)/.62,b);
      vec2 man=riderPosition(courier,ride);
      vec2 bow=present.xy;
      if(present.z>.5){
        vec2 hinge=vec2(0.,64.);
        bow=hinge+spin(-open*.48)*(bow-hinge)+open*vec2(53.,240.);
      }
      vec2 box=gift.xy+gift.z*bow+vec2(0.,-open*99.);
      float curve=sin(collect*3.14159);
      float stream=sin(deliver*3.14159);
      vec2 mount=mix(man,box,deliver)+stream*vec2(184.*(a-.5),220.*c);
      p.xy=mix(p.xy,mount,collect)+curve*vec2(207.*sin(6.283185*b+collect*4.),234.*(c-.18));
      float flare=sin(lift*3.14159);
      p.xy=mix(p.xy,ring.xy,lift)+flare*spin(b*6.283185)*vec2(k*465.,0.);
      vec3 paint=mix(courierColor,presentColor,deliver);
      float intensity=max(paint.r,max(paint.b,paint.g));
      float aura=pow(k,39.);
      float spark=pow(c,8.);
      float formLight=collect*(1.-lift);
      float scatter=aura*(34.+27.*sin(3.*a+time));
      p.xy+=formLight*(drift*scatter+vec2(-aura*97.*(1.-deliver),0.));
      vec3 energy=mix(paint*paint,paint,.65)+spark*vec3(.32,.29,.22);
      tint=mix(tint,mix(energy,warm,max(stream,flare)*.83),formLight);
      float shine=.8+.2*sin(67.*c+time*3.);
      float weight=(.26+1.01*spark)*intensity*shine;
      weight*=mix(1.24,.87,smoothstep(.68,1.,intensity));
      weight*=mix(1.14,1.,smoothstep(1.,1.5,density));
      weight*=mix(.57,1.,smoothstep(.35,.85,mix(ride.z,gift.z,deliver)));
      float volume=mix(ride.z,gift.z,deliver);
      float pointScale=mix(.35,1.,smoothstep(.1,.91,volume));
      float highlight=smoothstep(.71,1.,intensity);
      float riderLight=(.052+.112*c+.43*spark)*shine*(.7+.3*highlight);
      riderLight*=smoothstep(.13,.52,ride.z)*behindBox(man,gift);
      riderLight*=1.-.78*smoothstep(.65,.799,stage)*(1.-smoothstep(.83,.98,stage));
      weight=mix(riderLight,weight,deliver);
      weight*=mix(.25,1.,smoothstep(.08,.44,volume));
      float held=carried*(1.-smoothstep(.88,1.,stage));
      tint=mix(tint,vec3(1.32,.93,.35)*paint*1.5,held*collect*.65);
      weight=mix(weight,(.9+1.88*spark)*intensity*shine*clamp(2.7*volume,.18,1.),held);
      pointScale=mix(pointScale,.48+.57*volume,held);
      size=mix(size,(3.2+c*2.8+flare*2.)*pointScale,formLight);
      lum=mix(lum,weight+(.28*stream+.27*flare+.20*curve)*flicker,formLight);
      glint=mix(glint,step(.996,a)*shine*intensity,formLight);
      // A comet tail follows the gallop, winds around the parcel and lifts out of the box.
      if(k<.077) {
        float u=fract(b+time*.24);
        float strand=step(.42,c);
        float width=pow(c,4.)*95.+10.;
        vec2 tail=ride.xy+vec2((-150.-u*514.)*ride.z+(52.+strand*47.)*sin(u*6.+time*.64),
          (136.+u*459.)*(1.-.5*ride.z)+width*(b-.5));
        float theta=u*8.4+time*.56+strand*3.14;
        vec2 ribbon=gift.xy+gift.z*vec2(cos(theta)*(265.+(b-.5)*width),
          -258.+505.*u+sin(theta)*51.+(b-.5)*width);
        vec2 fountain=vec2((b-.5)*(42.+u*192.)+21.*sin(theta),-63.+u*334.);
        vec2 dust=mix(tail,mix(ribbon,fountain,open),deliver)+drift*pow(c,3.)*35.;
        float power=sin(3.14159*u)*mix(.8+.2*sin(31.*c),1.,deliver);
        // Brief showers of gold follow the lift of each individual hoof.
        if(k<.022 && carried<.5 && stage<.82){
          vec3 hoof=hooves[int(floor(c*3.999))];
          float age=fract(b+time*1.38);
          vec2 spray=hoof.xy+ride.z*vec2((a-.63)*(12.+84.*age),-age*(48.+96.*age));
          float glow=hoof.z*pow(1.-age,2.)*(1.-smoothstep(.65,.78,stage));
          dust=mix(dust,spray,1.-smoothstep(.65,.78,stage));
          power=mix(power,3.6*glow,1.-smoothstep(.65,.78,stage));
        }
        p.xy=mix(p.xy,dust,formLight);
        tint=mix(tint,mix(ice,warm,.48+.51*strand),formLight);
        lum=mix(lum,(.16+.42*spark)*power*flicker,formLight);
        size=mix(size,2.+2.2*c,formLight);
        glint=mix(glint,step(.984,a)*shine,formLight);
      }
    }
  }
  if(scene>0.64 && scene<1.4){
    float letter=1.-smoothstep(.0,.36,abs(scene-1.));
    tint=mix(tint,vec3(1.,.56+.28*b,.18+.28*b),letter*.9);
    size+=.48*letter;
  }
  float dist=distance(hand,p.xy);
  float influence=1.-smoothstep(.5,92.,dist);
  p.xy+=influence*normalize(p.xy-hand+vec2(.001))*23.;
  tint+=influence*vec3(.9,.57,.15);
  float quietSnow=smoothstep(1.,1.1,scene)*(1.-smoothstep(1.6,1.8,scene));
  p.xy+=vec2(sin(time+a*32.),cos(time*.75+c*15.))*(.24+1.8*step(.94,b))*(1.-quietSnow);
  if(c>.985){size*=2.65;lum*=.38;}
  size*=1.+glint*5.;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p.xy,0.,1.);
  gl_PointSize=clamp(size*density,1.35,58.);
}
`;
const fragmentShader = `
uniform bool onPhoto;
varying vec3 tint; varying float lum,glint;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float d=dot(q,q);
  if(d>1.) discard;
  float mask=exp(-d*6.)+.1*exp(-d*2.);
  if(glint>.01) {
    float crossLight=exp(-min(abs(q.x),abs(q.y))*48.)*exp(-d*4.);
    mask=mix(mask,exp(-d*78.)+crossLight*2.+.094*exp(-d*4.),glint);
  }
  vec3 rgb=tint*lum*mask;
  // Transparent black is used with screen blending outside the photograph.
  // Within it the framebuffer is premultiplied, so RGB must never exceed alpha.
  float alpha=onPhoto?max(rgb.r,max(rgb.g,rgb.b)):1.;
  gl_FragColor=vec4(rgb,alpha);
}`;
export function letterPixels(layer) {
  const can = document.createElement("canvas");
  can.width = 1440;
  can.height = 1800;
  const c = can.getContext("2d");
  c.drawImage(layer, 0, 0);
  const raw = c.getImageData(0, 0, 1440, 1800).data,
    pts = [];
  for (let i = 3; i < raw.length; i += 4)
    if (raw[i] > 90) {
      const j = i >> 2;
      pts.push(((j % 1440) - 720) / 2, (900 - Math.floor(j / 1440)) / 2);
    }
  return pts.length ? pts : [0, 0];
}
export function particles(canvas, art, lines, model, viewportWidth = innerWidth) {
  const r = random(1224),
    N = viewportWidth < 620 ? 50000 : 84000,
    tau = 2 * Math.PI;
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    powerPreference: "high-performance",
    antialias: false,
  });
  const camera = new T.OrthographicCamera(-500, 500, 500, -500, 0.1, 20);
  camera.position.z = 5;
  const scene = new T.Scene(),
    g = new T.BufferGeometry();
  const attrs = {};
  for (const key of ["position", "ink", "paper", "glyph", "branch", "seed", "orbit"]) {
    const a = new T.BufferAttribute(
      new Float32Array(N * (key === "seed" ? 4 : 3)),
      key === "seed" ? 4 : 3,
    );
    g.setAttribute(key, a);
    attrs[key] = a;
  }
  const { dust, detail } = modelPoints(model, N, random(44));
  for (const [shape, colour, data] of [
    ["courier", "courierColor", dust],
    ["present", "presentColor", parcelPoints(N, random(88))],
  ]) {
    g.setAttribute(shape, new T.BufferAttribute(data.xyz, data.xyz.length / N));
    g.setAttribute(colour, new T.BufferAttribute(data.rgb, 3));
  }
  g.setAttribute("skin", new T.BufferAttribute(dust.weights, 4));
  const snow = new T.BufferAttribute(new Float32Array(N * 4), 4);
  g.setAttribute("snowfall", snow);
  const weather = random(518);
  const glyphSamples = new Float32Array(N);
  const paperIndices = new Uint32Array(N);
  for (let i = 0; i < N; i++) {
    const a = r(),
      b = r(),
      c = r(),
      k = r();
    attrs.seed.setXYZW(i, a, b, c, k);
    const x = r(),
      y = r(),
      u = 4 * (Math.floor(y * 680) * 1080 + Math.floor(x * 1080));
    attrs.paper.setXYZ(i, (x - 0.5) * 580, (0.5 - y) * 365 - 16, 0);
    paperIndices[i] = u;
    glyphSamples[i] = r();
    const driftX = weather() * 2 - 1;
    snow.setXYZW(i, driftX, 0.1 + weather() * 0.84, snowHeight(driftX), weather() ** 2);
    let t = r(),
      angle = tau * r(),
      rad;
    if (k > 0.978) {
      const z = Math.floor(r() * 10),
        ang = (z * tau) / 10,
        next = ang + tau / 10;
      const d = z % 2 ? 15 : 33,
        e = 48 - d,
        l = r(),
        q = Math.sqrt(r());
      attrs.branch.setXYZ(
        i,
        q * ((1 - l) * d * Math.sin(ang) + l * e * Math.sin(next)),
        314 + q * ((1 - l) * d * Math.cos(ang) + l * e * Math.cos(next)),
        0,
      );
    } else {
      // Drooping tiers of boughs and a spiralling strand of bulbs.
      let height = 287 - 580 * t;
      if (k < 0.73) {
        const tier = Math.floor(t * 12),
          z = r() ** 0.55;
        t = (tier + 0.55) / 12;
        const row = Math.floor(r() * (12 + t * 25));
        angle = (row * tau) / (12 + t * 25) + tier * 1.88 + (r() - 0.5) * 0.18;
        rad = (19 + 194 * t) * z * (0.95 + 0.082 * Math.sin(row * 12.3));
        height = 286 - 560 * t - 59 * z * z + 23 * (r() - 0.5);
      } else if (k < 0.93) {
        angle = t * 7.3 * tau + 1.4 + (r() - 0.5) * 0.12;
        rad = 15 + t * 207 + (r() - 0.5) * 7;
        height += Math.sin(angle * 2.1) * 9 + (r() - 0.5) * 9 - 19;
      } else {
        rad = 9 + 211 * t;
        height -= 18;
      }
      attrs.branch.setXYZ(i, rad * Math.sin(angle), height, rad * Math.cos(angle));
    }
    const v = r() * tau,
      D = 210 + (r() + r()) * 252;
    attrs.orbit.setXYZ(
      i,
      Math.cos(v) * D,
      Math.sin(v * 3) * 49 + (r() - 0.5) ** 3 * 940 - 22,
      Math.sin(v) * D,
    );
    // Keep the original three draws per particle. Changing this stride
    // reshuffles the envelope, letter and boughs for every subsequent point.
    const uPhoto = 2 * r() - 1,
      vPhoto = 2 * r() - 1;
    const swap = r() < 0.5;
    attrs.position.setXYZ(i, swap ? uPhoto : vPhoto, swap ? vPhoto : uPhoto, 0);
  }
  const rider = createRider();
  const uni = {
    onPhoto: { value: false },
    riderRoot: { value: rider.root },
    bones: { value: rider.bones },
    hooves: { value: rider.hooves },
  };
  for (const name of [
    "scene",
    "clockTime",
    "angle",
    "zoom",
    "density",
    "photoAngle",
    "aspect",
    "frameY",
  ])
    uni[name] = { value: 0 };
  for (const name of ["hand", "frame"]) uni[name] = { value: new T.Vector2() };
  for (const name of ["ride", "gift"]) uni[name] = { value: new T.Vector3() };
  const paintMemory = starlight(scene, uni);
  const mat = new T.ShaderMaterial({
    premultipliedAlpha: true,
    uniforms: uni,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: T.AdditiveBlending,
  });
  const points = new T.Points(g, mat);
  points.frustumCulled = false;
  scene.add(points);
  const fine = new T.BufferGeometry();
  fine.setAttribute("position", new T.BufferAttribute(detail.xyz, 4));
  fine.setAttribute("jointPoint", fine.attributes.position);
  fine.setAttribute("skin", new T.BufferAttribute(detail.weights, 4));
  fine.setAttribute("ink", new T.BufferAttribute(detail.rgb, 3));
  const mist = new T.Points(
    fine,
    new T.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      transparent: true,
      blending: T.AdditiveBlending,
      uniforms: uni,
      vertexShader: `
      uniform float scene,clockTime,density;
      uniform vec3 ride,gift;
      attribute vec4 jointPoint;
      attribute vec3 ink;
      varying vec3 light;
      ${joints}
      void main(){
        float stage=scene-4.;
        vec2 pos=riderPosition(jointPoint,ride);
        float pitch=density*ride.z;
        float size=max(1.72,pitch*2.65);
        float fade=smoothstep(.159,.286,stage)*(1.-smoothstep(.821,.932,stage));
        float lower=1.-smoothstep(.70,.804,stage)*.84*smoothstep(72.,185.,-pos.y);
        float sparkle=.93+.07*sin(19.*jointPoint.x+clockTime*2.);
        light=ink*fade*lower*sparkle*behindBox(pos,gift)*(4.28*pitch*pitch/(size*size));
        // Compensate for the lower point density when he leans toward us.
        light*=1.+.39*skin.z*smoothstep(.05,.34,bones[1][1].z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,0.,1.);
        gl_PointSize=size;
      }`,
      fragmentShader: `
      varying vec3 light;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        gl_FragColor=vec4(light*exp(-dot(q,q)*6.7),1.);
      }`,
    }),
  );
  mist.frustumCulled = false;
  scene.add(mist);
  function updateText(layer, paper) {
    const points = layer && letterPixels(layer);
    const rgba = paper?.getContext("2d").getImageData(60, 65, 1080, 680).data;
    for (let i = 0; i < N; i++) {
      if (points) {
        const j = 2 * Math.floor((glyphSamples[i] * points.length) / 2);
        attrs.glyph.setXYZ(i, points[j], points[j + 1], 0);
      }
      if (rgba) {
        const u = paperIndices[i];
        attrs.ink.setXYZ(i, rgba[u] / 255, rgba[u + 1] / 255, rgba[u + 2] / 255);
      }
    }
    if (points) attrs.glyph.needsUpdate = true;
    if (rgba) attrs.ink.needsUpdate = true;
  }
  updateText(lines, art);
  return {
    updateText,
    resize(w, h, unit) {
      const ratio = Math.min(devicePixelRatio || 1, 2, 2400 / Math.max(w, h));
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      const X = w / unit / 2,
        Y = h / unit / 2;
      Object.assign(camera, { left: -X, right: X, top: Y, bottom: -Y });
      camera.updateProjectionMatrix();
      uni.viewSize.value.set(X, Y);
      uni.frameY.value = 0.127 * Y;
      uni.aspect.value = X / 530;
      uni.density.value = unit * ratio;
    },
    paint(
      s,
      time,
      angle,
      zoom,
      scroll,
      hand,
      frame,
      image,
      giftVeil,
      riderSeconds = null,
      exposure = 1,
      skyY = 0,
    ) {
      uni.scene.value = s;
      uni.clockTime.value = time;
      uni.angle.value = angle;
      uni.zoom.value = zoom;
      uni.photoAngle.value = scroll * 0.25;
      uni.frameY.value = s > 5 ? 0.127 * uni.viewSize.value.y : skyY;
      if (s > 4) {
        const { ride, gift } = rider.pose(
          s,
          riderSeconds,
          uni.viewSize.value.x,
          uni.viewSize.value.y,
        );
        uni.ride.value.set(...ride);
        uni.gift.value.set(...gift);
      }
      uni.hand.value.set(hand.x, hand.y);
      uni.frame.value.set(...frame);
      paintMemory(image, s, exposure, giftVeil);
      const onPhoto = (s > 2.16 && s < 4.2) || s > 5.36;
      if (uni.onPhoto.value !== onPhoto) {
        uni.onPhoto.value = onPhoto;
        canvas.classList.toggle("on-photo", onPhoto);
      }
      mist.visible = s > 4.159 && s < 4.932;
      renderer.render(scene, camera);
    },
  };
}
