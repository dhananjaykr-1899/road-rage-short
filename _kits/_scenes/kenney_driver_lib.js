import * as THREE from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
const Q=new URLSearchParams(location.search);
const base='../kenney/Animated Characters 1/';
const COL={jacket:[107,68,35],hair:[59,45,29]};
// recolour the Kenney skin texture: light shirt -> brown jacket, tan hair -> dark brown (pixel remap keeps shading)
function loadSkin(name){return new Promise(res=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);
 const d=x.getImageData(0,0,c.width,c.height),p=d.data;
 for(let i=0;i<p.length;i+=4){const R=p[i],G=p[i+1],B=p[i+2];
  if(B>R-4&&R>150&&B>170){const l=(R+G+B)/3/255;p[i]=COL.jacket[0]*(.55+.6*l);p[i+1]=COL.jacket[1]*(.55+.6*l);p[i+2]=COL.jacket[2]*(.55+.6*l);} // shirt
  else if(R>150&&R<215&&G>95&&G<150&&B<110&&R-B>70&&Q.get('hair')!=='0'){const l=R/200;p[i]=COL.hair[0]*l;p[i+1]=COL.hair[1]*l;p[i+2]=COL.hair[2]*l;} // hair
 }x.putImageData(d,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.flipY=true;res(t);};im.src=base+'Skins/'+(Q.get('skin')||'survivorMaleB')+'.png';});}
const V3=THREE.Vector3,Qt=THREE.Quaternion;
function aim(bone,child,target){bone.updateWorldMatrix(true,true);const pB=new V3().setFromMatrixPosition(bone.matrixWorld),pC=new V3().setFromMatrixPosition(child.matrixWorld);
 const dq=new Qt().setFromUnitVectors(pC.sub(pB).normalize(),target.clone().sub(pB).normalize());
 const wq=new Qt();bone.getWorldQuaternion(wq);const pq=new Qt();bone.parent.getWorldQuaternion(pq);
 bone.quaternion.copy(pq.invert().multiply(dq).multiply(wq));bone.updateWorldMatrix(true,true);}
const ink=new THREE.MeshBasicMaterial({color:0x111111,side:THREE.BackSide});
// Seated Kenney driver facing +Z; hips at origin height `seatY`. Returns the group.
export async function buildKenneyDriver(opt={}){
  const tex=await loadSkin();
  const o=await new Promise((ok,ko)=>new FBXLoader().load(base+'Model/characterMedium.fbx',ok,undefined,ko));
  const mat=new THREE.MeshBasicMaterial({map:tex});
  const meshes=[];o.traverse(n=>{if(n.isMesh||n.isSkinnedMesh){n.material=mat;n.frustumCulled=false;meshes.push(n);}});
  const bb=new THREE.Box3().setFromObject(o);o.scale.setScalar(1.8/(bb.max.y-bb.min.y));o.updateMatrixWorld(true);
  const B=n=>o.getObjectByName(n);
  // seated: thighs forward, shins down
  for(const s of['Left','Right']){B(s+'UpLeg').rotation.x=Math.PI/2-.05;B(s+'Leg').rotation.x=-Math.PI/2+.12;B(s+'Foot').rotation.x=.3;B(s+'UpLeg').rotation.z=(opt.knee??.2)*(s==='Left'?1:-1);}
  B('Spine').rotation.x=(opt.lean??.06);B('Head').rotation.x=(opt.headTilt??-.12);o.updateMatrixWorld(true);
  const H=new V3().setFromMatrixPosition(B('Hips').matrixWorld);
  // two-bone IK: elbow solved from real bone lengths so the hand lands exactly on the target (rim point)
  const wp3=n=>new V3().setFromMatrixPosition(B(n).matrixWorld);
  window.__reach={};
  for(const s of['Left','Right']){const k=s==='Left'?1:-1;
    const T=H.clone().add(opt.grip?opt.grip[s]:new V3(k*.17,.3,.4));
    const S=wp3(s+'Arm'),E0=wp3(s+'ForeArm'),W0=wp3(s+'Hand'),a=S.distanceTo(E0),b=E0.distanceTo(W0);
    const dv=T.clone().sub(S),dl=Math.min(dv.length(),a+b-1e-3),dir=dv.clone().normalize();window.__reach[s]=[+dv.length().toFixed(3),+(a+b).toFixed(3)];
    const x=(a*a-b*b+dl*dl)/(2*dl),hh=Math.sqrt(Math.max(0,a*a-x*x));
    const pole=new V3(k*.6,-1,-.35).normalize();pole.addScaledVector(dir,-pole.dot(dir)).normalize();
    const E=S.clone().addScaledVector(dir,x).addScaledVector(pole,hh);
    aim(B(s+'Arm'),B(s+'ForeArm'),E);aim(B(s+'ForeArm'),B(s+'Hand'),S.clone().addScaledVector(dir,dl));}
  // legs: two-bone IK from hip to the foot targets (pedals), knee pointing up/forward
  if(opt.feet){for(const s of['Left','Right']){const k=s==='Left'?1:-1;
    const S=wp3(s+'UpLeg'),K0=wp3(s+'Leg'),A0=wp3(s+'Foot'),a=S.distanceTo(K0),b=K0.distanceTo(A0);
    const T=H.clone().add(opt.feet[s]),dv=T.clone().sub(S),dl=Math.min(dv.length(),a+b-1e-3),dir=dv.clone().normalize();window.__legReach=window.__legReach||{};window.__legReach[s]=[+dv.length().toFixed(3),+(a+b).toFixed(3)];
    const x=(a*a-b*b+dl*dl)/(2*dl),hh=Math.sqrt(Math.max(0,a*a-x*x));
    const pole=new V3(k*.25,1,.5).normalize();pole.addScaledVector(dir,-pole.dot(dir)).normalize();
    const E=S.clone().addScaledVector(dir,x).addScaledVector(pole,hh);
    aim(B(s+'UpLeg'),B(s+'Leg'),E);aim(B(s+'Leg'),B(s+'Foot'),S.clone().addScaledVector(dir,dl));
    const toes=B(s+'Toes');if(toes)aim(B(s+'Foot'),toes,T.clone().add(new V3(0,-.03,.12)));}}
  // head box from the skinned vertices above the neck
  const hb=B('Head'),hp=new V3().setFromMatrixPosition(hb.matrixWorld),box=new THREE.Box3(),tmp=new V3();
  meshes.forEach(m=>{if(!m.isSkinnedMesh)return;const p=m.geometry.attributes.position;for(let i=0;i<p.count;i++){m.getVertexPosition(i,tmp);tmp.applyMatrix4(m.matrixWorld);if(tmp.y>hp.y+.02)box.expandByPoint(tmp);}});
  // front of the face (nose) from the central vertices; head radius from box width
  let zf=-1e9;meshes.forEach(m=>{if(!m.isSkinnedMesh)return;const p=m.geometry.attributes.position;for(let i=0;i<p.count;i++){m.getVertexPosition(i,tmp);tmp.applyMatrix4(m.matrixWorld);if(tmp.y>box.max.y-.38&&tmp.y<box.max.y-.1&&Math.abs(tmp.x)<.04)zf=Math.max(zf,tmp.z);}});
  const sz=box.getSize(new V3()),rr=sz.x*.5,c=new V3(0,box.max.y-rr*1.02+Number(Q.get('bdy')||-.165),zf-rr*.9+Number(Q.get('bdz')||0));box.zf=zf;
  const g=new THREE.Group();g.add(o);g.userData={o,headBox:box,H};
  // beard + moustache (flat colour, ink outline) attached to the head bone
  const hc=new THREE.MeshBasicMaterial({color:new THREE.Color().setRGB(COL.hair[0]/255,COL.hair[1]/255,COL.hair[2]/255,THREE.SRGBColorSpace)});
  const rx=rr*1.04,ry=rr*1.06,rz=rr*1.0;
  const beard=new THREE.Mesh(new THREE.SphereGeometry(1,32,20,Math.PI/2-1.2,2.4,1.9,.72),hc);beard.scale.set(rx*1.02,ry*1.02,rz*1.04);beard.position.copy(c);
  const beardInk=new THREE.Mesh(beard.geometry,ink);beardInk.scale.copy(beard.scale).multiplyScalar(1.03);beardInk.position.copy(c);
  const mou=new THREE.Mesh(new THREE.SphereGeometry(1,20,12),hc);mou.scale.set(rr*.4,rr*.1,rr*.14);mou.position.set(c.x,c.y-rr*.42,zf-rr*.08);
  if(opt.beard)[beard,beardInk].forEach(m=>g.add(m)); // static head: keep in group space (bone attach shears)
  // steering wheel in front of him
  if(!opt.noWheel){const wheel=new THREE.Mesh(new THREE.TorusGeometry(.2,.025,14,40),new THREE.MeshBasicMaterial({color:0x222222}));wheel.position.set(0,H.y+.3,H.z+.45);wheel.rotation.x=-.9;g.add(wheel);}
  return g;}
