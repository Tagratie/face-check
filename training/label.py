# label.py <out name> <folder or list.txt> [all]: teacher features and packed 256 px crops; "all": every face from 60 px, not only the biggest
import sys,os,glob,pickle,numpy as np,cv2,torch,time; sys.path.insert(0,os.path.dirname(__file__)); from common import *; from concurrent.futures import ThreadPoolExecutor; from embed import clipL,CM,CS
import ctypes; ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(),0x4000); cv2.setNumThreads(1); name,src=sys.argv[1:3]; ALL='all' in sys.argv; t=time.time()
F=[l.strip() for l in open(src,encoding='utf8') if l.strip()] if src.endswith('.txt') else sorted(sum([glob.glob(src+'/'+p,recursive=True) for p in('**/*.jpg','**/*.png')],[]))
def prep(f):
    try: im=imread(f)
    except Exception: return []
    if im is None: return []
    D=detect(im); D=[d for d in D if d[0]>.6 and min(d[3],d[4])>=60][:5] if ALL else ([biggest(D,im)] if len(D) else []); return [(f,cv2.imencode('.jpg',crop(im,d,256,(0,0,1.15,0)),[1,95])[1].tobytes(),crop(im,d,336),d) for d in D]
M=clipL(); m,s=[torch.tensor(v,device='cuda').view(1,3,1,1) for v in(CM,CS)]; files=[];J=[];E=[];det=[];B=[]
def go():
    x=torch.from_numpy(np.stack([b[2] for b in B])[:,:,:,::-1].copy()).to('cuda').permute(0,3,1,2).float()/255; x=((x-m)/s).half(); e=M(x).float().cpu().numpy()
    for b,v in zip(B,e): files.append(b[0]);J.append(b[1]);E.append(v);det.append(b[3])
    B.clear()
with ThreadPoolExecutor(10) as ex, torch.inference_mode():
    for j,r in enumerate(r for c in range(0,len(F),1500) for r in ex.map(prep,F[c:c+1500])):   # in portions, so finished pictures don't pile up in memory
        for b in r:
            B.append(b)
            if len(B)==32: go()
        if j%2000==0: print(j,len(F),len(J),round(time.time()-t),'s',flush=True)
    if B: go()
n=len(J); np.savez(f'{HERE}/data/{name}.npz',files=np.array(files),ok=np.arange(n),row=np.arange(n),clip=np.stack(E),det=np.stack(det)); pickle.dump(J,open(f'{HERE}/data/{name}.jpgs','wb')); print(name,n,'faces from',len(F),'photos',round(time.time()-t),'s')
