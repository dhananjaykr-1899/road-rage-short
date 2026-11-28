// Car cab: modern-car-interior (recoloured to the car) + pedals + seated Kenney driver. Built in cab space (origin = interior origin, +z front, +x left).
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const V3=THREE.Vector3;
export async function buildCab(o={}){
  const N=(k,d)=>o[k]??d,{buildKenneyDriver}=await import('./kenney_driver_lib.js?'+Date.now());
  const root=new THREE.Group(),L=new GLTFLoader();
  const cab=(await L.loadAsync('../vehicles/car-interior/modern-car-interior.glb')).scene;root.add(cab);
  const wg=cab.getObjectByName('modern-car-interior_windshield_glass');if(wg)wg.visible=false;cab.updateMatrixWorld(true);
  {const car=new THREE.Color('#'+(o.car||'e8531a')),ch={};car.getHSL(ch);
   cab.traverse(n=>{if(!(n.isMesh&&n.material&&n.material.map&&/_(body|steering_wheel)$/.test(n.name)))return;const im=n.material.map.image,c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);
    const d=x.getImageData(0,0,c.width,c.height),p=d.data,t=new THREE.Color(),h={};
    for(let i=0;i<p.length;i+=4){t.setRGB(p[i]/255,p[i+1]/255,p[i+2]/255,THREE.SRGBColorSpace);t.getHSL(h);
     if(h.s>.18&&h.l>.12&&h.l<.92){const purple=h.h>.62&&h.h<.85,Lt=purple?Math.max(.12,Math.min(.8,ch.l+(h.l-.62)*.55)):h.l*.5,S=purple?ch.s:h.s*.6;
      t.setHSL(ch.h,S,Lt);t.convertLinearToSRGB();p[i]=t.r*255;p[i+1]=t.g*255;p[i+2]=t.b*255;}}
    x.putImageData(d,0,0);const nt=new THREE.CanvasTexture(c);nt.flipY=false;nt.colorSpace=THREE.SRGBColorSpace;nt.anisotropy=8;n.material.map=nt;n.material.needsUpdate=true;});}
  const wheelN=cab.getObjectByName('modern-car-interior_steering_wheel'),wp=new V3().setFromMatrixPosition(wheelN.matrixWorld);
  const hip=new V3(N('hx',wp.x),N('hy',.4),N('hz',.17)),SC=N('sc',.92);
  const rimPt=k=>wheelN.localToWorld(new V3(k*.17,.015,-.03)),rel=s=>rimPt(s==='Left'?1:-1).sub(hip).multiplyScalar(1/SC);
  const pg=(await L.loadAsync('../vehicles/car-interior/car-pedals.glb')).scene;
  pg.scale.setScalar(.9);pg.position.set(wp.x,.06,.55);pg.rotation.set(-.5,0,0);root.add(pg);pg.updateMatrixWorld(true);
  const padC=n=>new THREE.Box3().setFromObject(pg.getObjectByName('car-pedals_pedal_'+n)).getCenter(new V3());
  const ankle=n=>padC(n).add(new V3(0,.07,-.06)).sub(hip).multiplyScalar(1/SC);
  const drv=await buildKenneyDriver({feet:{Left:ankle('l'),Right:ankle(o.foot||'m')},beard:!!o.beard,lean:.14,noWheel:true,grip:{Left:rel('Left'),Right:rel('Right')}});
  const H=drv.userData.H;drv.scale.setScalar(SC);drv.position.set(hip.x-H.x*SC,hip.y-H.y*SC,hip.z-H.z*SC);root.add(drv);
  // flat unlit look: the interior sits in the car's own shadow, so lit materials come out nearly black
  root.traverse(n=>{if(!n.isMesh||!n.material)return;const f=m=>{if(m.isMeshBasicMaterial)return m;return new THREE.MeshBasicMaterial({color:m.color?m.color.clone():0xffffff,map:m.map||null,transparent:m.transparent,opacity:m.opacity,side:m.side,vertexColors:!!m.vertexColors});};
    n.material=Array.isArray(n.material)?n.material.map(f):f(n.material);n.castShadow=n.receiveShadow=false;});
  // camera views in cab space: [px,py,pz, tx,ty,tz]
  root.userData={wp,hip,pedals:pg,views:{
    face:[wp.x,1.0,wp.z+.75,wp.x,1.12,hip.z],
    side:[wp.x-1.0,1.0,hip.z+.25,wp.x,.9,hip.z+.2],
    hands:[wp.x,1.45,wp.z+.9,wp.x,.7,hip.z+.35],
    foot:[wp.x+.1,.95,hip.z+.05,wp.x-.02,.18,.55]}};
  return root;}
