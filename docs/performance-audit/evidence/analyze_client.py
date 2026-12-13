import json,struct,sys,re,collections,os
base,route=sys.argv[1],sys.argv[2]
f=base+("" if route=="ROOT" else "/"+route)+"/analyze.data"
raw=open(f,"rb").read(); n=struct.unpack(">I",raw[:4])[0]; d=json.loads(raw[4:4+n])
srcs,parts,outs=d["sources"],d["chunk_parts"],d["output_files"]
def path(i):
    p=[]
    while i is not None and i>=0: p.append(srcs[i]["path"]); i=srcs[i].get("parent_source_index")
    return "".join(reversed(p))
pk=collections.Counter(); pkc=collections.Counter(); files=collections.defaultdict(collections.Counter)
for cp in parts:
    fn=outs[cp["output_file_index"]]["filename"]
    if not fn.startswith("[client-fs]/_next/static/chunks/") or not fn.endswith(".js"): continue
    p=path(cp["source_index"])
    m=re.search(r"node_modules/(?:\.pnpm/[^/]+/node_modules/)?((?:@[^/]+/)?[^/]+)",p)
    if m: key=m.group(1)
    else:
        a=re.search(r"\[project\]/(src/[^/]+/[^/.]+)",p); key="app:"+(a.group(1) if a else p[:40])
    pk[key]+=cp["size"]; pkc[key]+=cp.get("compressed_size",0); files[fn.split("/")[-1]][key]+=cp["size"]
print(f"ROUTE {route}: client chunks raw {sum(pk.values())} / compressed(analyzer) {sum(pkc.values())}")
for k,v in pk.most_common(int(sys.argv[3])): print(f"  {v:8d} {pkc[k]:7d}  {k}")
if len(sys.argv)>4:
    for fn,c in sorted(files.items(), key=lambda kv:-sum(kv[1].values()))[:int(sys.argv[4])]: print("  FILE",fn,sum(c.values()),dict(c.most_common(4)))
