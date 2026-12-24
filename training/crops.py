# upright 640 px crops of the everyday faces that were not measured yet, in parts of 2,000 (folders data/lm/m0, m1, ...)
import sys,os,numpy as np,cv2,ctypes,time; ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(),0x40); sys.path.insert(0,os.path.dirname(__file__)); from common import *; from concurrent.futures import ThreadPoolExecutor; cv2.setNumThreads(1); t=time.time()
rd=lambda n:[x.strip() for x in open(f'{HERE}/data/{n}.txt',encoding='utf8') if x.strip()]; done={x.replace('\\','/') for x in rd('ffhq_lm')}; J=[]
for n in('ffhq_a','ffhq_b'):
    Z=np.load(f'{HERE}/data/{n}.npz'); f=[str(x) for x in Z['files'][Z['ok']]]; J+=[(x,d) for x,d in zip(f,Z['det']) if x.replace('\\','/') not in done]
a,b=int(sys.argv[1]),int(sys.argv[2]); J=J[a*2000:b*2000]; open(f'{HERE}/data/more_lm_{a}.txt','w',encoding='utf8').write('\n'.join(x for x,_ in J)); 
def go(k):
    o=f'{HERE}/data/lm/m{a+k//2000}'; os.makedirs(o,exist_ok=True); im=imread(J[k][0]); cv2.imwrite(f'{o}/{k%2000:05d}.jpg',crop(im,J[k][1],640,(0,0,1.7,0)),[1,93])
with ThreadPoolExecutor(3) as ex: list(ex.map(go,range(len(J))))
print(len(J),'crops',round(time.time()-t),'s')
