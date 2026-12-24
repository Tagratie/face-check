# check.py <checkpoint>: the small network against 102 real people rated by 2,500 others, from five angles. None of them was used for training.
import sys,os,pickle,numpy as np,cv2,torch; sys.path.insert(0,os.path.dirname(__file__)); from look import *; from common import *; import json
from export import Net; from concurrent.futures import ThreadPoolExecutor
def load(p,dev='cuda'):
    c=torch.load(p,map_location='cpu',weights_only=False); n=Net(c['name'].split('.')[0],c['sd']['head.weight'].shape[0]); r=n.load_state_dict(c['sd'],strict=False); assert not r.missing_keys,r; return n.eval().to(dev).to(memory_format=torch.channels_last),c
def crops(name,files,dets=None,size=224):  # cached
    p=f'{S}/data/ev_{name}.npz'
    if os.path.exists(p): z=np.load(p); return z['c'],z['ok'],z['t']
    def go(i):
        im=imread(files[i]); 
        if im is None: return None
        if max(im.shape[:2])>1600: k=1600/max(im.shape[:2]); im=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA)
        else: k=1
        d=dets[i] if dets is not None else None
        if d is None:
            D=detect(im)
            if not len(D): return None
            d=biggest(D,im)
        return np.stack([crop(im,d,size,j) for j in((0,0,1,0),(0,0,.93,3),(0,0,1.08,-3))]),angle(d)
    with ThreadPoolExecutor(10) as ex: R=list(ex.map(go,range(len(files))))
    ok=np.array([i for i,r in enumerate(R) if r]); c=np.stack([R[i][0] for i in ok]); t=np.array([R[i][1] for i in ok]); np.savez(p,c=c,ok=ok,t=t); return c,ok,t
def run(net,c,C,views=4):
    M,Sd=[torch.tensor(v,device='cuda').view(1,3,1,1) for v in(c.get('mean',(.485,.456,.406)),c.get('std',(.229,.224,.225)))]; out=[]
    with torch.inference_mode():
        for i in range(0,len(C),32):
            x=torch.from_numpy(C[i:i+32,:,:,:,::-1].copy()).cuda().float()/255; V=[x[:,0],torch.flip(x[:,0],[2])]+([x[:,1],torch.flip(x[:,2],[2])] if views>2 else []); y=0
            for v in V: y=y+net.head(net.b(((v.permute(0,3,1,2)-M)/Sd).to(memory_format=torch.channels_last)))
            out.append((y/len(V)).cpu().numpy())
    P=np.concatenate(out)[:,:len(c['keys'])]*c['sd_']+c['mu']; return {k:P[:,j] for j,k in enumerate(c['keys'])}
if __name__=='__main__':
    from lon import london; SC=np.array(json.load(open(S+'/data/scale.json'))); F=lambda z:np.interp(z,SC[:,0],SC[:,1]); n,c=load(sys.argv[1]); Zl,view,pid,yl,I=london(); C,ok,t=crops('london',[str(x) for x in Zl['files'][Zl['ok']]]); P=run(n,c,C); s=F(P['look']); view,pid,yl=view[ok],pid[ok],yl[ok]; sx=np.array([I[p]['face_gender'][0] for p in pid]); fr={p:v for p,v,w in zip(pid,s,view) if w=='neutral_front'}
    for v in('neutral_front','smiling_front','neutral_left_3quarter','neutral_right_3quarter','neutral_left_profile','neutral_right_profile'):
        i=(view==v)&~np.isnan(yl); d=np.array([a-fr[p] for a,p in zip(s[i],pid[i])]); print(v.ljust(23),'agreement with 2,500 raters: women %.2f men %.2f'%tuple(np.corrcoef(s[i&(sx==g)],yl[i&(sx==g)])[0,1] for g in'fm'),'| mean number %.1f, against the same person from the front %+.2f, half within %.1f'%(s[i].mean(),d.mean(),np.median(abs(d))))
