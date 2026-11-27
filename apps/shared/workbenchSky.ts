import * as T from 'three'

export function createSky(host: HTMLElement, control: HTMLElement, onReady: () => void) {
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
  host.append(renderer.domElement)
  renderer.domElement.addEventListener('webglcontextlost',onLost)
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-12,12,7,-7,.1,100)
  camera.position.z=30
  const color=new T.Color(), pointer=new T.Vector2()
  let seed=1259
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const stars=new T.BufferGeometry()
  const positions:number[]=[], sizes:number[]=[], phases:number[]=[]
  for(let i=0;i<1900;i++){
    const x=random()*94-47
    const y=i<1000?random()*40-20:x*.35+(random()-.5)*11
    positions.push(x,y,-random()*23)
    sizes.push(.5+Math.pow(random(),5)*4)
    phases.push(random()*6.3)
  }
  stars.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  stars.setAttribute('pointSize',new T.Float32BufferAttribute(sizes,1))
  stars.setAttribute('phase',new T.Float32BufferAttribute(phases,1))
  const starMaterial=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{time:{value:0},ratio:{value:renderer.getPixelRatio()}},
    vertexShader:`
      attribute float pointSize;
      attribute float phase;
      uniform float time;
      uniform float ratio;
      varying float glimmer;
      varying float hue;
      void main(){
        glimmer=.33+.52*pow(.5+.5*sin(time*(.6+phase*.13)+phase),2.);
        hue=sin(phase)*.5+.5;
        gl_PointSize=pointSize*ratio*(.65+glimmer*.55);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float glimmer;
      varying float hue;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(mix(vec3(.46,.77,1.),vec3(.98,.8,.72),hue),glimmer*(1.-smoothstep(.1,.5,r)));
      }`
  })
  const sky=new T.Points(stars,starMaterial)
  scene.add(sky)
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=256
  const paint=canvas.getContext('2d')!
  paint.fillStyle='#e3d7bd'
  paint.fillRect(0,0,512,256)
  for(let i=0;i<160;i++){
    const x=random()*512,y=random()*256,r=2+Math.pow(random(),2)*25
    const crater=paint.createRadialGradient(x-r*.18,y-r*.17,0,x,y,r)
    crater.addColorStop(0,'#7e7a8d66')
    crater.addColorStop(.72,'#9391a344')
    crater.addColorStop(.85,'#fff1ce64')
    crater.addColorStop(1,'#d7c9b000')
    paint.fillStyle=crater
    paint.fillRect(x-r,y-r,r*2,r*2)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const moonMaterial=new T.MeshStandardMaterial({map,roughness:.97,emissive:0x879cc9,emissiveIntensity:.16})
  const moon=new T.Mesh(new T.SphereGeometry(1,48,24),moonMaterial)
  const light=new T.DirectionalLight(0xffe8cc,3)
  light.position.set(-5,6,6)
  scene.add(moon,light,new T.AmbientLight(0xa8bdee,.62))
  const comet=new T.Group()
  const tail=new T.Mesh(new T.ConeGeometry(.085,4.4,14),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying float glow;void main(){glow=.5-position.y/4.4;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying float glow;void main(){gl_FragColor=vec4(.61,.82,1.,pow(glow,1.45)*.77);}`
  }))
  tail.rotation.z=Math.PI/2
  tail.position.x=-2.2
  const core=new T.Mesh(new T.SphereGeometry(.075,12,8),new T.MeshBasicMaterial({color:0xfff0d7}))
  comet.add(tail,core)
  comet.visible=false
  scene.add(comet)
  let frame=0, last=performance.now(), time=0, age=10, until=2.8, warm=false, lost=false, finished=false
  let glow=.16
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const origin=new T.Vector3()
  function resize(){
    const w=host.clientWidth,h=host.clientHeight
    if(!w || !h)return
    camera.left=-7*w/h;camera.right=7*w/h
    camera.updateProjectionMatrix()
    renderer.setSize(w,h,false)
    const to=control.getBoundingClientRect()
    moon.position.set(camera.left+(camera.right-camera.left)*(to.left+to.width/2)/w,
      7-14*(to.top+to.height/2)/h,0)
    moon.scale.setScalar(to.width/h*7*.86)
    if(!lost)renderer.render(scene,camera)
  }
  function fly(fromMoon=false){
    age=0
    origin.set(fromMoon?moon.position.x-1.3:camera.left*.87+(camera.right-camera.left)*(.18+random()*.24),
      fromMoon?moon.position.y+.4:2.9+random()*3.1,-2-random()*5)
    comet.rotation.set(.16,.2,-.47)
    until=time+6.5+random()*4
  }
  function tick(now:number){
    const dt=Math.min(.05,(now-last)/1000)
    last=now
    if(!document.hidden && !reduced.matches) {
      time+=dt
      age+=dt
      if(time>=until) fly()
      comet.visible=age<2.2
      comet.position.copy(origin).addScaledVector(new T.Vector3(7,-3.55,2.7),age)
      sky.position.x+=(pointer.x*.64-sky.position.x)*.045
      sky.position.y+=(pointer.y*.5-sky.position.y)*.045
      moon.rotation.y=time*.065+pointer.x*.17
      starMaterial.uniforms.time!.value=time
    } else comet.visible=false
    const target=warm?.41:.16
    glow=reduced.matches?target:glow+(target-glow)*.07
    moonMaterial.emissive.copy(color.setHex(warm?0xffc281:0x879cc9))
    moonMaterial.emissiveIntensity=glow
    if(!document.hidden)renderer.render(scene,camera)
    frame=requestAnimationFrame(tick)
  }
  function track(event:PointerEvent){pointer.set(event.clientX/innerWidth-.5,-event.clientY/innerHeight+.5)}
  function onLost(event:Event){event.preventDefault();lost=true;cancelAnimationFrame(frame)}
  const watcher=new ResizeObserver(resize)
  watcher.observe(host)
  watcher.observe(control)
  window.addEventListener('pointermove',track,{passive:true})
  resize()
  onReady()
  frame=requestAnimationFrame(tick)
  return {light(value:boolean){warm=value;if(!reduced.matches)fly(true)},
    dispose(){if(finished)return;finished=true;cancelAnimationFrame(frame);watcher.disconnect()
      window.removeEventListener('pointermove',track)
      renderer.domElement.removeEventListener('webglcontextlost',onLost)
      stars.dispose();starMaterial.dispose();moon.geometry.dispose();moonMaterial.dispose();map.dispose()
      tail.geometry.dispose();tail.material.dispose();core.geometry.dispose();core.material.dispose()
      renderer.dispose();renderer.domElement.remove()}}
}
