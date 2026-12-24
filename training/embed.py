# embed.py <name> <list of image files, one per line> <out.npz>: crops every face and stores teacher embeddings
import sys,os,numpy as np,cv2,torch,time; sys.path.insert(0,os.path.dirname(__file__)); from common import *
from concurrent.futures import ThreadPoolExecutor
import timm; from safetensors.torch import load_file
torch.backends.cudnn.benchmark=True; dev='cuda'
def clipL():
    m=timm.create_model('vit_large_patch14_clip_336.openai',pretrained=False,num_classes=0); sd=load_file(HERE+'/models/clipL336.safetensors'); print('clip',[len(x) for x in m.load_state_dict({k:v for k,v in sd.items() if not k.startswith('head')},strict=False)]); return m.half().to(dev).eval()
def dino():
    from transformers import Dinov2Model,Dinov2Config; c=Dinov2Config.from_json_file(HERE+'/models/dinov2L_config.json'); m=Dinov2Model(c); print('dino',[len(x) for x in m.load_state_dict(load_file(HERE+'/models/dinov2L.safetensors'),strict=False)]); return m.half().to(dev).eval()
CM,CS=np.float32([.48145466,.4578275,.40821073]),np.float32([.26862954,.26130258,.27577711]); IM,IS=np.float32([.485,.456,.406]),np.float32([.229,.224,.225])
def prep(f):
    im=imread(f)
    if im is None: return None
    if max(im.shape[:2])>2000: k=2000/max(im.shape[:2]); im=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA)
    D=detect(im)
    if not len(D): return None
    d=biggest(D,im); a=crop(im,d,336)[:,:,::-1]; return a.copy(),arc(im,d)[:,:,::-1].copy(),d,len(D),im.shape[:2]
if __name__=='__main__':
    files=[l.strip() for l in open(sys.argv[1],encoding='utf8') if l.strip()]; t=time.time()
    C,D=clipL(),dino(); USE='arc' in sys.argv[3:]
    if USE: o=ort.SessionOptions(); o.log_severity_level=3; o.intra_op_num_threads=12; A=ort.InferenceSession(HERE+'/models/auraface.onnx',o,providers=['CPUExecutionProvider']); an=A.get_inputs()[0].name
    out={k:[] for k in('clip','dino','arc','det','n','hw','ok','thumb')}
    with ThreadPoolExecutor(12) as ex, torch.inference_mode():
        for b in range(0,len(files),32):
            R=list(ex.map(prep,files[b:b+32])); I=[i for i,r in enumerate(R) if r is not None]
            if not I: continue
            x=np.stack([R[i][0] for i in I]).astype(np.float32)/255; flip=lambda t:torch.flip(t,[3])
            tc=torch.from_numpy(((x-CM)/CS).transpose(0,3,1,2)).half().to(dev); tc=torch.cat([tc,flip(tc)]); e=C(tc).float().cpu().numpy(); n=len(I); out['clip']+=list((e[:n]+e[n:])/2)
            td=torch.from_numpy(((x-IM)/IS).transpose(0,3,1,2)).to(dev); td=torch.nn.functional.interpolate(td,(252,252),mode='bilinear',antialias=True).half(); td=torch.cat([td,flip(td)]); h=D(td).last_hidden_state; e=torch.cat([h[:,0],h[:,1:].mean(1)],1).float().cpu().numpy(); out['dino']+=list((e[:n]+e[n:])/2)
            out['arc']+=list(A.run(None,{an:((np.stack([R[i][1] for i in I]).astype(np.float32)-127.5)/127.5).transpose(0,3,1,2)})[0]) if USE else [np.zeros(1,np.float32)]*n
            for i in I: out['det'].append(R[i][2]); out['n'].append(R[i][3]); out['hw'].append(R[i][4]); out['ok'].append(b+i); out['thumb'].append(cv2.resize(R[i][0],(192,192),interpolation=cv2.INTER_AREA))
            if b%1600==0: print(b,len(files),round(time.time()-t),'s',flush=True)
    np.savez(sys.argv[2],files=np.array(files),**{k:np.array(v) for k,v in out.items()}); print('faces',len(out['ok']),'of',len(files),round(time.time()-t),'s')
