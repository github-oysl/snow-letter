import * as T from 'three'
import { random } from './art.js'
import { progress } from './delivery.js'

// World coordinates for the dust and the underlying colour wash are shared.
// Only the outermost colour bleeds into the surrounding nebula.
export const memoryUniforms = `
uniform sampler2D memory;
uniform float appearance, frameY, skyPhoto;
uniform vec2 frame;
vec2 pictureUV(vec2 p) {
  vec2 a=abs(p);
  vec2 q=min(a,vec2(.86)) + .14*(1.-exp(-max(a-.86,vec2(0.))/.14));
  return .5+.5*sign(p)*q;
}
float brush(vec2 p);
float revealLine(vec2 p,float amount) {
  if(skyPhoto>.5){
    float arc=length((p-vec2(0.,.86))*vec2(.61,.46));
    return amount*1.39-.065-arc+.023*sin(11.*p.x-4.*p.y);
  }
  return amount*1.6-.28-brush(p);
}
float brush(vec2 p) {
  return .5+.24*p.x+.15*p.y+.05*sin(p.y*7.+p.x*3.)+.025*sin(p.x*13.-p.y*5.);
}
`
const fragmentShader =
  memoryUniforms +
  `
varying vec2 pos;
uniform vec2 viewSize;
uniform sampler2D mist;
uniform float clockTime;
float cloud(vec2 uv) {
  vec3 a=texture2D(mist,uv).rgb;
  vec3 b=texture2D(mist,uv*3.6).rgb;
  return a.r*.47+b.g*.29+texture2D(mist,uv*12.).b*.16+texture2D(mist,uv*39.).r*.08-.5;
}
void main(){
  vec2 xy=pos*viewSize-vec2(0.,frameY);
  vec2 local=xy/frame;
  vec2 uv=xy/vec2(490.)+.002*clockTime;
  float noise=cloud(uv*.029);
  float detail=texture2D(mist,uv*1.6).g-.5;
  float shape=length(pow(abs(local),vec2(2.8)));
  shape=pow(shape,1./2.8);
  float rim=smoothstep(.48,1.18,shape);
  float haze=noise*.94+detail*.11;
  float border=shape+rim*haze;
  float alpha=1.-smoothstep(.64,1.15,border);
  float halo=1.-smoothstep(.63,1.25,length(xy/max(frame*1.25,viewSize*vec2(.89,.71)))+haze*.84);
  vec2 coords=pictureUV(local+rim*rim*(noise+.09*detail)*.34);
  vec3 base=texture2D(memory,coords).rgb;
  vec3 colour=textureLod(memory,pictureUV(local*.84+noise*.24),5.).rgb;
  vec3 sky=vec3(.08,.15,.36)+colour*vec3(.7,.64,.65);
  float line=revealLine(clamp(local,-1.,1.),appearance)+haze*mix(.72,.26,skyPhoto);
  if(skyPhoto>.5){
    float dome=length(local*vec2(.90,1.));
    alpha*=1.-smoothstep(.85,1.22,dome+.45*haze);
    halo*=smoothstep(-.58,-.18,pos.y);
  }
  float develop=smoothstep(.015,.39,line);
  float front=1.-smoothstep(.0,.2,abs(line));
  vec3 tone=mix(sky,base*(1.+.10*detail),alpha);
  tone+=vec3(.35,.23,.1)*front+.08*rim*vec3(.65,.8,1.);
  float opacity=mix(.64*halo,.995,alpha)*(.86+.14*alpha);
  opacity*=develop+.26*front;
  if(skyPhoto>.5){
    opacity*=smoothstep(-.6,-.28,pos.y)*smoothstep(0.,.16,appearance);
    opacity*=1.-smoothstep(.62,.994,pos.y);
    tone+=front*vec3(.14,.22,.35);
  }
  gl_FragColor=vec4(tone,opacity);
}`
export function starlight(scene, uni) {
  const r = random(3526)
  const noise = new T.DataTexture(
    Uint8Array.from({ length: 256 * 256 * 4 }, () => r() * 256),
    256,
    256,
  )
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.minFilter = noise.magFilter = T.LinearFilter
  noise.needsUpdate = true
  uni.mist = { value: noise }
  uni.viewSize = { value: new T.Vector2() }
  uni.memory = { value: null }
  uni.appearance = { value: 0 }
  uni.skyPhoto = { value: 0 }
  const wash = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: uni,
      vertexShader: `varying vec2 pos;
      void main(){pos=position.xy;gl_Position=vec4(pos,0.,1.);}`,
      fragmentShader,
    }),
  )
  wash.renderOrder = -1
  wash.frustumCulled = false
  scene.add(wash)
  let source
  return (image, s, exposure, giftVeil = 0) => {
    uni.skyPhoto.value = s > 5 ? 0 : 1
    const power =
      s > 5 ? progress(s, 5.36, 5.97) * (1 - giftVeil) : exposure * (1 - progress(s, 4, 4.2))
    const ready = image?.complete && image.naturalWidth && image.naturalHeight
    wash.visible = !!ready && power > 0
    uni.appearance.value = wash.visible ? power : 0
    if (wash.visible && source !== image.src) {
      source = image.src
      uni.memory.value?.dispose()
      let bitmap = image
      const ratio = 1900 / Math.max(image.naturalWidth, image.naturalHeight)
      if (ratio < 1) {
        bitmap = document.createElement('canvas')
        bitmap.width = Math.max(1, Math.round(image.naturalWidth * ratio))
        bitmap.height = Math.max(1, Math.round(image.naturalHeight * ratio))
        bitmap.getContext('2d').drawImage(image, 0, 0, bitmap.width, bitmap.height)
      }
      const texture = new T.Texture(bitmap)
      texture.needsUpdate = true
      uni.memory.value = texture
    }
  }
}
