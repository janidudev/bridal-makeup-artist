# Which client modules does route B load that route A does not? Usage: analyze_diff.py <data dir> <routeA> <routeB> [top]
import json, struct, sys, re, collections
base, ra, rb = sys.argv[1:4]
top = int(sys.argv[4]) if len(sys.argv) > 4 else 25
def load(route):
    raw = open(f"{base}/{route}/analyze.data", "rb").read()
    n = struct.unpack(">I", raw[:4])[0]
    return json.loads(raw[4:4 + n])
def view(route):
    d = load(route); srcs, parts, outs = d["sources"], d["chunk_parts"], d["output_files"]
    def path(i):
        p = []
        while i is not None and i >= 0:
            p.append(srcs[i]["path"]); i = srcs[i].get("parent_source_index")
        return "".join(reversed(p))
    files = {}
    for cp in parts:
        fn = outs[cp["output_file_index"]]["filename"]
        if not fn.startswith("[client-fs]/_next/static/chunks/") or not fn.endswith(".js"): continue
        files.setdefault(fn.split("/")[-1], []).append((path(cp["source_index"]), cp["size"]))
    return files
a, b = view(ra), view(rb)
only = [f for f in b if f not in a]
total = sum(s for f in only for _, s in b[f])
print(f"{rb} loads {len(only)} chunk files that {ra} does not: {total} raw bytes")
agg = collections.Counter()
for f in only:
    for p, s in b[f]:
        m = re.search(r"node_modules/(?:\.pnpm/[^/]+/node_modules/)?((?:@[^/]+/)?[^/]+)", p)
        if m: agg[m.group(1)] += s
        else:
            a2 = re.search(r"\[project\]/(src/.+)", p)
            agg["app:" + (a2.group(1) if a2 else p[:50])] += s
for k, v in agg.most_common(top): print(f"  {v:8d}  {k}")
