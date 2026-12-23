#!/usr/bin/env python3
"""本地预览服务器：给 3D 模块、摄像头和手势一个 localhost 环境。

只用 Python 标准库。默认从 8080 开始找一个空闲端口，启动后自动打开
定制工坊；关掉终端窗口或按 Ctrl+C 即可停止。
"""
from __future__ import annotations

import http.server
import os
import socket
import socketserver
import sys
import threading
import webbrowser
from urllib.parse import quote

ROOT = os.path.dirname(os.path.abspath(__file__))
os.chdir(ROOT)


class Handler(http.server.SimpleHTTPRequestHandler):
    # HTTP/1.1 让浏览器复用连接，避免一次加载几十个模块时被重置
    protocol_version = "HTTP/1.1"
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".mjs": "text/javascript; charset=utf-8",
        ".task": "application/octet-stream",
    }

    def end_headers(self):
        # 离线静态依赖（Three.js / MediaPipe WASM 与模型）启用强缓存，避免重复传输 16MB+
        if self.path.startswith("/vendor/"):
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):  # 保持终端干净
        pass


class PreviewServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    request_queue_size = 128


def find_port(start: int = 8080) -> int:
    for port in range(start, start + 40):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                continue
            return port
    raise RuntimeError("8080–8119 都被占用了，请先关掉其他本地服务器")


def main() -> None:
    try:
        port = find_port()
    except RuntimeError as error:
        print(error)
        input("按回车退出…")
        return

    url = f"http://127.0.0.1:{port}/开始定制.html"
    open_url = f"http://127.0.0.1:{port}/{quote('开始定制.html')}"
    print("冬日礼物 · 本地预览")
    print(f"定制工坊：{url}")
    print(f"完整礼物：http://127.0.0.1:{port}/index.html")
    print("关闭这个窗口或按 Ctrl+C 结束。\n")

    threading.Timer(0.8, lambda: webbrowser.open(open_url)).start()

    try:
        with PreviewServer(("127.0.0.1", port), Handler) as httpd:
            httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止。")


if __name__ == "__main__":
    main()
