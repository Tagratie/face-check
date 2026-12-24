# train.py <timm model> <size> <epochs> <out> [sources,comma,separated] [start checkpoint]: small network that copies the teacher's final judgement ("look") plus helper outputs
import pickle,cv2,sys,os,time,math,numpy as np,torch,timm,torch.nn as nn,torch.nn.functional as F; sys.path.insert(0,os.path.dirname(__file__)); from look import *
import ctypes; ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(),0x4000)
name,SZ,EP,out=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]),sys.argv[4]; SRC=(sys.argv[5] if len(sys.argv)>5 else 'ffhq_a,ffhq_b,sfhq_a,sfhq_b,omi_f').split(','); START=sys.argv[6] if len(sys.argv)>6 else None
torch.manual_seed(0); np.random.seed(0); torch.backends.cudnn.benchmark=True; cv2.setNumThreads(1)
from parts import PARTS; L,FR,PT=[pickle.load(open(f'{S}/data/{n}.pkl','rb')) for n in('look','fresh','parts')]; H=L.H; BASE=['look','age','gender','weight','happy','well-groomed']; KEYS=BASE+['fresh','child']+PARTS; KID=pickle.load(open(S+'/data/kid.pkl','rb'))
crops=[];rows=[];emb=[];src=[];tt=[]
for s in SRC:
    z=np.load(f'{S}/data/{s}.npz'); r=z['row'] if 'row' in z.files else np.arange(len(z['ok'])); crops+=pickle.load(open(f'{S}/data/{s}.jpgs','rb')); rows+=[int(i) for i in r]; emb.append(nz(z['clip'])); src+=[s]*len(r); tt+=[angle(d) for d in z['det']] if 'det' in z.files else [0]*len(r)
X=np.concatenate(emb).astype(np.float32); src=np.array(src); tt=np.array(tt); age=H['age'].predict(X); T=np.concatenate([np.stack([L(X,tt)]+[H[k].predict(X) for k in BASE[1:]]+[np.clip(FR(X,tt),-4,4),KID.logit(X)],1),PT(X,tt)],1).astype(np.float32); Y=ratings(); o=np.where(src=='omi_f')[0]; ri=np.array([rows[i] for i in o],int)
if len(o): # rated faces: half teacher, half the real human average
    sc=np.maximum(.4*abs(L.r).mean(),L.basis(H['age'].predict(X[o]),H['gender'].predict(X[o])/100)@L.vw)*np.interp(tt[o],L.tx,L.ts); T[o,0]+=.5*(Y['attractive'][ri]-H['attractive'].predict(X[o]))/sc
    for j,k in enumerate(BASE[1:],1): T[o,j]=.5*T[o,j]+.5*Y[k][ri]
T[:,0]=np.clip(T[:,0],-4,4.5); mu,sd=T.mean(0),T.std(0); adult=((KID(X)<.3)&(age>=15)).astype(np.float32); mu[0],sd[0]=T[adult>0,0].mean(),T[adult>0,0].std(); print(len(X),'faces; adults',int(adult.sum()),{k:(round(float(a),1),round(float(b),1)) for k,a,b in zip(KEYS,mu,sd)},flush=True)
c=X.mean(0); C=X-c; _,sv,Vt=np.linalg.svd(C[np.random.permutation(len(C))[:12000]],full_matrices=False); PC=(C@Vt[:192].T); PC/=PC.std(0); w=(sv[:192]/sv[0])**.5; w=w/w.mean(); NX=len(X); del C,X,emb,L.F
hold=np.random.RandomState(1).rand(NX)<.03; tr,va=np.where(~hold)[0],np.where(hold)[0]
class Net(nn.Module):
    def __init__(s):
        super().__init__(); s.b=timm.create_model(name,pretrained=True,num_classes=0,**({'drop_path_rate':.05} if 'vit_' not in name else {})); s.b.eval()
        with torch.no_grad(): d=s.b(torch.zeros(1,3,SZ,SZ)).shape[1]
        s.drop=nn.Dropout(.1); s.head=nn.Linear(d,len(KEYS)+4); s.emb=nn.Linear(d,192)
    def forward(s,x): f=s.b(x); return s.head(s.drop(f)),s.emb(f)
dev='cuda'; net=Net(); 
if START: c0=torch.load(START,map_location='cpu',weights_only=False); sd0=c0['sd']; sd0={k:v for k,v in sd0.items() if not k.startswith('emb') and not (k.startswith('head') and v.shape[0]!=len(KEYS)+4)}; print('start from',START,len(net.load_state_dict(sd0,strict=False).missing_keys),'new parts')
net=net.to(dev).to(memory_format=torch.channels_last); print(name,round(sum(p.numel() for p in net.b.parameters())/1e6,1),'M params',flush=True)
MS=[tuple(float(v) for v in timm.data.resolve_model_data_config(net.b)[k]) for k in('mean','std')]; MEAN,STD=[torch.tensor(v,device=dev).view(1,3,1,1) for v in MS]
def load(I):
    a=np.empty((len(I),256,256,3),np.uint8)
    for n,i in enumerate(I): a[n]=cv2.imdecode(np.frombuffer(crops[i],np.uint8),1)
    return torch.from_numpy(a[:,:,:,::-1].copy())
def aug(x,train):
    B=len(x); x=x.to(dev,non_blocking=True).permute(0,3,1,2).float()/255; u=lambda lo,hi:torch.empty(B,device=dev).uniform_(lo,hi); s=torch.full((B,),1/1.15,device=dev); a=tx=ty=torch.zeros(B,device=dev); fl=torch.ones(B,device=dev)
    if train: s=s*u(.88,1.14); a=u(-14,14)*math.pi/180; tx,ty=u(-.09,.09),u(-.09,.09); fl=torch.sign(u(-1,1))
    th=torch.stack([torch.stack([s*torch.cos(a)*fl,-s*torch.sin(a),tx],1),torch.stack([s*torch.sin(a)*fl,s*torch.cos(a),ty],1)],1); x=F.grid_sample(x,F.affine_grid(th,(B,3,SZ,SZ),align_corners=False),mode='bilinear',padding_mode='border',align_corners=False)
    if train:
        v=lambda t:t.view(-1,1,1,1); x=x.clamp(1e-4,1)**v(torch.exp(u(-.35,.35))); x=x*v(u(.75,1.25)); m=x.mean((1,2,3),keepdim=True); x=(x-m)*v(u(.7,1.3))+m; g=x.mean(1,keepdim=True); sat=v(torch.where(u(0,1)<.08,torch.zeros(B,device=dev),u(.5,1.4))); x=(x-g)*sat+g
        x=x*torch.empty(B,3,1,1,device=dev).uniform_(.9,1.1)
        if np.random.rand()<.4: z=int(np.random.randint(48,SZ)); x=F.interpolate(F.interpolate(x,(z,z),mode='bilinear',antialias=True),(SZ,SZ),mode='bilinear')
        x=x+torch.randn_like(x)*v(u(0,.04)); x=x.clamp(0,1)
    return ((x-MEAN)/STD).to(memory_format=torch.channels_last)
TT=torch.tensor((T-mu)/sd,device=dev); AD=torch.tensor(adult,device=dev); PP=torch.tensor(PC.astype(np.float32),device=dev); W=torch.tensor(w.astype(np.float32),device=dev); KW=torch.tensor([4.,1.,1.,.5,.4,.4,.5,.7]+[.2]*len(PARTS),device=dev)
B=int(os.environ.get('BS','96')); LR=float(os.environ.get('LR','1.2e-3')); 
dec=[p for n,p in net.named_parameters() if p.ndim>1]; nod=[p for n,p in net.named_parameters() if p.ndim<=1]
opt=torch.optim.AdamW([{'params':dec,'weight_decay':.03},{'params':nod,'weight_decay':0}],lr=LR,betas=(.9,.99),fused=True); ema=timm.utils.ModelEmaV2(net,decay=.9985)
from concurrent.futures import ThreadPoolExecutor; ex=ThreadPoolExecutor(6); base=np.concatenate([tr,np.repeat(np.where((src=='omi_f')&~hold)[0],3),np.repeat(tr[tt[tr]>32],int(os.environ.get('TURNED','1')))]); steps=int(EP*len(base)/B)
def order():
    while True:
        I=np.random.permutation(base)
        for i in range(0,len(I)-B,B): yield np.sort(I[i:i+B])
import check; from lon import london; Zl,view,pid,yl,Inf=london(); Cl,okl,_=check.crops('london',None); Cl=Cl[:,:1].copy(); ro=np.random.RandomState(0).randint(0,4,len(va)); TL=L(nz(Zl['clip']),np.array([angle(d) for d in Zl['det']])); sx=np.array([Inf[p]['face_gender'][0] for p in pid])
@torch.no_grad()
def test(m,full=False):
    torch.backends.cudnn.benchmark=False; m.eval(); P=[]   # its search for the fastest method costs minutes for every new batch size
    for i in range(0,len(va),128): x=aug(load(va[i:i+128]),False); P.append(((m(x)[0]+m(torch.flip(x,[3]))[0])/2).float().cpu().numpy())
    P=np.concatenate(P)[:,:len(KEYS)]; t=((T-mu)/sd)[va]; A=adult[va]>0; cc=[np.corrcoef(P[A if j==0 else slice(None),j],t[A if j==0 else slice(None),j])[0,1] for j in range(len(KEYS))]; s=' '.join(f"{k[:6]} {c:.3f}" for k,c in zip(KEYS[:8],cc))+' parts %.3f (worst %s %.2f)'%(np.mean(cc[8:]),KEYS[8+int(np.argmin(cc[8:]))],min(cc[8:])); hi=A&(tt[va]>32); s+=' look on turned heads %.3f'%np.corrcoef(P[hi,0],t[hi,0])[0,1]
    z=check.run(m,{'sd_':sd,'mu':mu,'keys':KEYS,'mean':MS[0],'std':MS[1]},Cl,2)['look']; q=[]
    for vs in(('neutral_front','smiling_front'),('neutral_left_3quarter','neutral_right_3quarter'),('neutral_left_profile','neutral_right_profile')):
        i=np.isin(view[okl],vs); f=lambda s:np.corrcoef(z[i&(sx[okl]==s)],yl[okl][i&(sx[okl]==s)])[0,1]; q.append('%.2f/%.2f t%.2f'%(f('f'),f('m'),np.corrcoef(z[i],TL[okl][i])[0,1]))
    ok=0
    for i in range(0,len(va),128):
        x=aug(load(va[i:i+128]),False); x=torch.stack([torch.rot90(a,int(k),(1,2)) for a,k in zip(x,ro[i:i+128])]); ok+=(m(x)[0][:,len(KEYS):].argmax(1).cpu().numpy()==ro[i:i+128]).sum()
    s+=' | right way up known %.2f%%'%(100*ok/len(va))
    m.train(); torch.backends.cudnn.benchmark=True; return s+' | London front, 3/4, side (women/men, vs teacher): '+', '.join(q)
if SZ!=224: Cl=np.stack([[cv2.resize(v,(SZ,SZ),interpolation=cv2.INTER_LINEAR) for v in r] for r in Cl])
it=order(); q=[]; t0=time.time(); net.train(); run=0; every=max(400,steps//6)
for st in range(steps):
    while len(q)<10: I=next(it); q.append((I,ex.submit(load,I)))
    I,f=q.pop(0); x=aug(f.result(),True); R=torch.zeros(len(x),dtype=torch.long)
    for n in range(0,len(x),9): R[n]=1+np.random.randint(3); x[n]=torch.rot90(x[n],int(R[n]),(1,2)).clone()
    R=R.to(dev); U=(R==0).float()[:,None]; lr=LR*min(1,(st+1)/300)*(.5*(1+math.cos(math.pi*st/steps))*.98+.02)
    for g in opt.param_groups: g['lr']=lr
    with torch.autocast('cuda',torch.bfloat16):
        p,e=net(x); I=torch.as_tensor(I,device=dev); p=p.float(); l=F.smooth_l1_loss(p[:,:len(KEYS)],TT[I],beta=.5,reduction='none')*KW*U; l=torch.cat([l[:,:1]*AD[I,None],l[:,1:]],1).sum(1).mean()+.35*(((e.float()-PP[I])**2)*W*U).mean()+.5*F.cross_entropy(p[:,len(KEYS):],R)
    opt.zero_grad(set_to_none=True); l.backward(); nn.utils.clip_grad_norm_(net.parameters(),5); opt.step(); ema.update(net); run=.98*run+.02*l.item() if st%10==0 else run
    if (st%every==0 and st) or st==steps-1: print(st,steps,f'{time.time()-t0:.0f}s loss {run:.3f}',test(ema.module),f'{torch.cuda.max_memory_allocated()/2**30:.1f}GB',flush=True)
    if st%3000==2999: torch.save({'sd':ema.module.state_dict(),'mu':mu,'sd_':sd,'keys':KEYS,'name':name,'size':SZ,'mean':MS[0],'std':MS[1]},out+'.part')
torch.save({'sd':ema.module.state_dict(),'mu':mu,'sd_':sd,'keys':KEYS,'name':name,'size':SZ,'mean':MS[0],'std':MS[1]},out); print('saved',out)
