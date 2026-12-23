"""Serves Face Check on this PC only and opens it in the browser."""
import functools, http.server, os, sys, webbrowser
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app")
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".css": "text/css"}
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache"); super().end_headers()
    def log_message(self, *a): pass
class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # the default of 5 drops connections when a browser asks for many files at once
if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a.isdigit()]
    port = int(args[0]) if args else 8765
    try:
        srv = Server(("127.0.0.1", port), functools.partial(H, directory=ROOT))
    except OSError:
        srv = None
    url = f"http://localhost:{port}/"
    if "--no-open" not in sys.argv: webbrowser.open(url)
    if srv:
        print(f"Face Check is running at {url}\nClose this window to stop it.")
        srv.serve_forever()
