"""本地预览服务：和 python -m http.server 一样，但禁止浏览器缓存，重新构建后刷新就是新版本。

用法（项目根目录）：python tools/web/serve.py [端口，默认 8767]
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class NoCache(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def send_head(self):
        # 去掉条件请求头，避免返回 304 让浏览器继续用旧文件
        for h in ("If-Modified-Since", "If-None-Match"):
            if h in self.headers:
                del self.headers[h]
        return super().send_head()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8767
root = Path(__file__).resolve().parents[2]
print(f"serving {root} at http://127.0.0.1:{port}/build/web-mobile/index.html", flush=True)
ThreadingHTTPServer(("127.0.0.1", port), partial(NoCache, directory=str(root))).serve_forever()
