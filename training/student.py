# student.py <checkpoint> <set> [set ...]: runs the small network over packed crops the way the page does (4 views) and saves its outputs next to the teacher's
import sys,os,pickle,numpy as np,cv2,torch; sys.path.insert(0,os.path.dirname(__file__)); from look import *; from export import Net; from concurrent.futures import ThreadPoolExecutor
def net(p):
    c=torch.load(p,map_location='cpu',weights_only=False); n=Net(c['name'].split('.')[0],c['sd']['head.weight'].shape[0]); r=n.load_state_dict(c['sd'],strict=False); assert not r.missing_keys,r; return n.eval().cuda().to(memory_format=torch.channels_last),c
def views(b):  # same four views as app/vision.js, cut from the stored 256 px crop (which has 15% room around the face square)
    im=cv2.imdecode(np.frombuffer(b,np.uint8),1); o=[]; k=256/1.15/2
    for z,deg,flip in((1,0,1),(1,0,-1),(.93,3,1),(1.08,-3,-1)):
        a=np.deg2rad(deg); x=np.array([np.cos(a),np.sin(a)])*z*k; y=np.array([-x[1],x[0]]); c=np.array([128.,128.]); x=x*flip; src=np.float32([c-x-y,c+x-y,c-x+y]); o.append(cv2.warpAffine(im,cv2.getAffineTransform(src,np.float32([[0,0],[224,0],[0,224]])),(224,224),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE))
    return np.stack(o)
def run(n,c,J,nv=4,bs=64):
    M,Sd=[torch.tensor(v,device='cuda').view(1,3,1,1) for v in(c['mean'],c['std'])]; K=len(c['keys']); P=[];Q=[]
    with ThreadPoolExecutor(8) as ex, torch.inference_mode(), torch.autocast('cuda',torch.bfloat16):
        for i in range(0,len(J),bs):
            x=np.stack(list(ex.map(views,J[i:i+bs])))[:,:nv]; x=torch.from_numpy(x[...,::-1].copy()).cuda().float()/255; B=len(x); x=((x.flatten(0,1).permute(0,3,1,2)-M)/Sd).to(memory_format=torch.channels_last); y=n.head(n.b(x)).float().view(B,nv,-1); P.append(y[:,:,:K].mean(1).cpu().numpy()); Q.append(torch.softmax(y[:,0,K:],1).cpu().numpy())
    P=np.concatenate(P)*c['sd_']+c['mu']; return P,np.concatenate(Q)
if __name__=='__main__':
    n,c=net(sys.argv[1]); L=pickle.load(open(S+'/data/look.pkl','rb'))
    for s in sys.argv[2:]:
        z=np.load(f'{S}/data/{s}.npz'); J=pickle.load(open(f'{S}/data/{s}.jpgs','rb')); P,Q=run(n,c,J); t=np.array([angle(d) for d in z['det']]); X=nz(z['clip']); T=L(X,t); A=L.H['age'].predict(X); np.savez(f'{S}/data/st_{s}.npz',P=P,Q=Q,t=t,T=T,A=A,C=pickle.load(open(S+'/data/kid.pkl','rb'))(X),keys=np.array(c['keys'])); ok=~child(X)
        print(s,len(J),'faces, adults',int(ok.sum()),'look r %.3f (front %.3f, over 32 degrees %.3f)'%tuple(np.corrcoef(P[m,0],T[m])[0,1] for m in(ok,ok&(t<15),ok&(t>32))),'spread %.2f vs %.2f'%(P[ok,0].std(),T[ok].std()),'age r %.3f'%np.corrcoef(P[:,1],A)[0,1],'upright known %.1f%%'%(100*(Q.argmax(1)==0).mean()))
