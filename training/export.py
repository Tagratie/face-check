# export.py <checkpoint.pt|random> <out.onnx> [int8]: network with normalisation built in. Input: RGB 0..1, N x 3 x 224 x 224. Weights stored as half precision.
import sys,os,torch,timm,numpy as np,onnx,torch.nn as nn; from onnx import numpy_helper as nh,helper,TensorProto as TP
class Net(nn.Module):
    def __init__(s,name,k):
        super().__init__()
        try: s.b=timm.create_model(name,pretrained=False,num_classes=0,exportable=True).eval()
        except TypeError: s.b=timm.create_model(name,pretrained=False,num_classes=0).eval()
        with torch.no_grad(): d=s.b(torch.zeros(1,3,224,224)).shape[1]
        s.drop=nn.Identity(); s.head=nn.Linear(d,k); s.emb=nn.Linear(d,192)
class Out(nn.Module):
    def __init__(s,n,mu,sd,mean=(.485,.456,.406),std=(.229,.224,.225)): super().__init__(); s.n=n; s.register_buffer('m',torch.tensor(mean).float().view(1,3,1,1)); s.register_buffer('s',torch.tensor(std).float().view(1,3,1,1)); s.register_buffer('mu',torch.tensor(np.float32(mu))); s.register_buffer('sd',torch.tensor(np.float32(sd))); t=np.load(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/data/rows.npz'); s.like=nn.Linear(t['W'].shape[1],len(t['W'])); s.like.weight.data=torch.tensor(np.float32(t['W'])); s.like.bias.data=torch.tensor(np.float32(t['b']))
    def forward(s,x):
        f=s.n.b((x-s.m)/s.s); y=s.n.head(f); k=s.mu.shape[0]; return torch.cat([y[:,:k]*s.sd+s.mu,s.like(f),torch.softmax(y[:,k:],1)],1) if y.shape[1]>k else y*s.sd+s.mu   # last four: chance that the picture is turned by 0, 90, 180, 270 degrees
def half(path):
    m=onnx.load(path); g=m.graph; add=[]
    for i,t in enumerate(list(g.initializer)):
        if t.data_type==TP.FLOAT and np.prod(t.dims)>64:
            a=nh.to_array(t); name=t.name; g.initializer.remove(t); g.initializer.append(nh.from_array(a.astype(np.float16),name+'_h')); add.append(helper.make_node('Cast',[name+'_h'],[name],to=TP.FLOAT))
    for n in reversed(add): g.node.insert(0,n)
    onnx.checker.check_model(m); onnx.save(m,path)
def int8(path):
    # weights as 8-bit numbers with one scale per output channel: Cast + Mul turn them back into floats when the model loads, so it runs at full speed
    m=onnx.load(path); g=m.graph; add=[]
    for t in list(g.initializer):
        if t.data_type!=TP.FLOAT or np.prod(t.dims)<=64: continue
        a=nh.to_array(t); name=t.name; g.initializer.remove(t)
        if a.ndim<2: g.initializer.append(nh.from_array(a.astype(np.float16),name+'_h')); add.append([helper.make_node('Cast',[name+'_h'],[name],to=TP.FLOAT)]); continue
        ax=tuple(range(1,a.ndim)); k=np.maximum(abs(a).max(ax,keepdims=True),1e-8)/127; q=np.clip(np.round(a/k),-127,127).astype(np.int8)
        g.initializer.extend([nh.from_array(q,name+'_q'),nh.from_array(k.astype(np.float32),name+'_k')]); add.append([helper.make_node('Cast',[name+'_q'],[name+'_f'],to=TP.FLOAT),helper.make_node('Mul',[name+'_f',name+'_k'],[name])])
    for ns in reversed(add):
        for n in reversed(ns): g.node.insert(0,n)
    onnx.checker.check_model(m); onnx.save(m,path)
def export(net,mu,sd,out,size=224,mean=(.485,.456,.406),std=(.229,.224,.225)):
    f=Out(net,mu,sd,mean,std).eval(); x=torch.rand(2,3,size,size); torch.onnx.export(f,x,out,input_names=['face'],output_names=['out'],dynamic_axes={'face':{0:'n'},'out':{0:'n'}},opset_version=17,dynamo=False); (int8 if 'int8' in sys.argv else half)(out)
    import onnxruntime as ort; s=ort.InferenceSession(out); a=s.run(None,{'face':x.numpy()})[0]; b=f(x).detach().numpy(); print('export ok, max difference %.4f'%abs(a-b).max(),round(os.path.getsize(out)/1e6,1),'MB')
if __name__=='__main__':
    if sys.argv[1]=='random': n=Net('mobilenetv4_conv_medium',6); torch.manual_seed(0); n.b=timm.create_model('mobilenetv4_conv_medium.e250_r384_in12k_ft_in1k',pretrained=True,num_classes=0,exportable=True).eval(); export(n,np.zeros(6),np.ones(6),sys.argv[2])
    else: c=torch.load(sys.argv[1],map_location='cpu',weights_only=False); n=Net(c['name'].split('.')[0],c['sd']['head.weight'].shape[0]); print([len(x) for x in n.load_state_dict(c['sd'],strict=False)]); export(n,c['mu'],c['sd_'],sys.argv[2],c['size'],c.get('mean',(.485,.456,.406)),c.get('std',(.229,.224,.225)))
