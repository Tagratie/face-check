# Face finding and cropping. The browser code repeats exactly these steps, so keep both in line.
import numpy as np, cv2, onnxruntime as ort, os
HERE=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_o=ort.SessionOptions(); _o.intra_op_num_threads=2; _o.log_severity_level=3
_s=None
def _net():
    global _s
    if _s is None: _s=ort.InferenceSession(HERE+'/models/yunet.onnx',_o,providers=['CPUExecutionProvider'])
    return _s
def imread(p):
    a=cv2.imdecode(np.fromfile(p,np.uint8),cv2.IMREAD_COLOR)  # also applies the EXIF rotation
    return a
def raw_detect(img,thr=.5,side=640):
    """img BGR. Fit the longer side into `side` within a 640 square, top left. Returns [score,x,y,w,h,10 landmark values] in image pixels."""
    h,w=img.shape[:2]; k=side/max(h,w); W,H=max(1,round(w*k)),max(1,round(h*k))
    r=cv2.resize(img,(W,H),interpolation=cv2.INTER_AREA if k<1 else cv2.INTER_LINEAR)
    pad=np.zeros((640,640,3),np.float32); pad[:H,:W]=r
    o=dict(zip([x.name for x in _net().get_outputs()],_net().run(None,{'input':pad.transpose(2,0,1)[None]})))
    L=[]
    for s in (8,16,32):
        n=640//s; c=np.sqrt(np.clip(o[f'cls_{s}'][0,:,0],0,1)*np.clip(o[f'obj_{s}'][0,:,0],0,1)); I=np.where(c>=thr)[0]
        if not len(I): continue
        gx,gy=I%n,I//n; b=o[f'bbox_{s}'][0][I]; kp=o[f'kps_{s}'][0][I]
        cx,cy=(gx+b[:,0])*s,(gy+b[:,1])*s; bw,bh=np.exp(b[:,2])*s,np.exp(b[:,3])*s
        P=np.stack([(kp[:,2*i+j]+(gx if j==0 else gy))*s for i in range(5) for j in range(2)],1)
        L.append(np.concatenate([c[I,None],(cx-bw/2)[:,None],(cy-bh/2)[:,None],bw[:,None],bh[:,None],P],1))
    if not L: return np.zeros((0,15),np.float32)
    L=np.concatenate(L); L=L[np.argsort(-L[:,0])]; keep=[]
    for d in L:
        ok=True
        for e in keep:
            ix=max(0,min(d[1]+d[3],e[1]+e[3])-max(d[1],e[1])); iy=max(0,min(d[2]+d[4],e[2]+e[4])-max(d[2],e[2])); i=ix*iy
            if i/(d[3]*d[4]+e[3]*e[4]-i)>.3: ok=False;break
        if ok: keep.append(d)
    K=np.array(keep,np.float32); K[:,1:]/=k; return K
def detect(img,thr=.6):
    """Try the whole picture, then smaller (huge close-ups) and larger (tiny faces)."""
    best=raw_detect(img,thr)
    if len(best): return best
    for side in (320,160): 
        d=raw_detect(img,thr,side)
        if len(d): return d
    return raw_detect(img,.35)
def frame(d):
    """FFHQ-style square: centre c, half-side vector x (to the right of the image), from YuNet's 5 points."""
    p=d[5:15].reshape(5,2); eL,eR,mL,mR=p[0],p[1],p[3],p[4]   # image-left eye first
    e=(eL+eR)/2; m=(mL+mR)/2; ee=eR-eL; em=m-e
    x=ee+np.array([em[1],-em[0]]); x/=max(1e-6,np.hypot(*x)); xh=x.copy()
    half=.95*max(np.hypot(*ee)*2.0,np.hypot(*em)*1.8); c=e+em*.1
    bc=np.array([d[1]+d[3]/2,d[2]+d[4]/2]); c=c+xh*.5*np.dot(bc-(e+m)/2,xh)
    return c,xh*half
def crop(img,d,size,jit=None):
    c,x=frame(d)
    if jit is not None:
        dx,dy,sc,rot=jit; H=np.hypot(*x); c=c+np.array([dx,dy])*H*2; a=np.deg2rad(rot); x=np.array([x[0]*np.cos(a)-x[1]*np.sin(a),x[0]*np.sin(a)+x[1]*np.cos(a)])*sc
    y=np.array([-x[1],x[0]]); src=np.float32([c-x-y,c+x-y,c-x+y]); 
    k=2*np.hypot(*x)/size
    if k>1.5: # shrink first so the warp does not alias
        f=1/k*1.0; r=cv2.resize(img,None,fx=f,fy=f,interpolation=cv2.INTER_AREA); img=r; src=np.float32(src*f)
    M=cv2.getAffineTransform(src,np.float32([[0,0],[size,0],[0,size]])); return cv2.warpAffine(img,M,(size,size),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
ARC=np.float32([[38.2946,51.6963],[73.5318,51.5014],[56.0252,71.7366],[41.5493,92.3655],[70.7299,92.2041]])
def arc(img,d):
    M,_=cv2.estimateAffinePartial2D(d[5:15].reshape(5,2),ARC,method=cv2.LMEDS); return cv2.warpAffine(img,M,(112,112),flags=cv2.INTER_LINEAR)
def biggest(D,img):
    h,w=img.shape[:2]; return max(D,key=lambda d:d[3]*d[4]*d[0]*(1-.3*abs((d[1]+d[3]/2)/w-.5)))
def turn(d):
    """Rough left/right turn from the 5 points: 0 straight, about 1 full side view."""
    p=d[5:15].reshape(5,2); e=(p[0]+p[1])/2; m=(p[3]+p[4])/2; em=m-e; xh=np.array([em[1],-em[0]])/max(1e-6,np.hypot(*em)); return float(np.dot(p[2]-(e+m)/2,xh)/np.hypot(*em))
def angle(d):
    """Head turn in degrees from the 5 points alone: 0 straight, about 50 half side view, about 75 full side view."""
    p=np.asarray(d)[5:15].reshape(5,2); e=(p[0]+p[1])/2; m=(p[3]+p[4])/2; em=m-e; l=max(1e-6,float(np.hypot(*em))); xh=np.array([em[1],-em[0]])/l; w=lambda v:abs(float(np.dot(v,xh)))/l
    return float(np.degrees(np.arctan2(2.4*w(p[2]-(e+m)/2),(w(p[1]-p[0])+w(p[4]-p[3]))/1.7)))
