/* eslint-disable no-console, no-empty */
// Sahte Meta Graph, sahte Meta CDN ve sahte Zoho (yalnızca yerel smoke test).
import https from "node:https";
import { readFileSync, appendFileSync, writeFileSync } from "node:fs";
const dir = process.env.SMOKE_DIR
  ? process.env.SMOKE_DIR.split("\\").join("/") + "/"
  : new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const key = readFileSync(dir + "key.pem"),
  cert = readFileSync(dir + "cert.pem");
const LOG = dir + "stub.log";
writeFileSync(LOG, "");
const log = (o) => appendFileSync(LOG, JSON.stringify(o) + "\n");
const META_TOKEN = "smoke-meta-token";
let zohoMode = "ok";

const graph = https.createServer({ key, cert }, (req, res) => {
  const auth = req.headers.authorization;
  const path = req.url;
  log({ server: "graph", method: req.method, path, auth: auth ? "var" : "yok" });
  if (path.startsWith("/media/")) {
    res.writeHead(200).end("graph-8443-uzerinden-indirildi");
    return;
  }
  const id = decodeURIComponent(path.split("/").pop());
  if (auth !== `Bearer ${META_TOKEN}`) {
    res.writeHead(401, { "content-type": "application/json" }).end("{}");
    return;
  }
  if (id === "M_401") {
    res.writeHead(401, { "content-type": "application/json" }).end("{}");
    return;
  }
  const url = {
    M_OK: "https://127.0.0.1/media/ok",
    M_BIG: "https://127.0.0.1/media/big",
    M_REDIR: "https://127.0.0.1/media/redir",
    M_PORT: "https://127.0.0.1:8443/media/port",
    M_EVIL: "https://evil.example.invalid/x",
  }[id];
  if (!url) {
    res.writeHead(404, { "content-type": "application/json" }).end("{}");
    return;
  }
  res
    .writeHead(200, { "content-type": "application/json" })
    .end(JSON.stringify({ url, mime_type: "image/jpeg", id, messaging_product: "whatsapp" }));
});
graph.listen(8443, "127.0.0.1");

const cdn = https.createServer({ key, cert }, (req, res) => {
  log({ server: "cdn", path: req.url, auth: req.headers.authorization ? "var" : "yok" });
  if (req.url === "/media/ok") {
    res
      .writeHead(200, { "content-type": "image/jpeg", "content-length": 10240 })
      .end(Buffer.alloc(10240, 7));
    return;
  }
  if (req.url === "/media/big") {
    // Content-Length YOK, chunked, 3 MiB (sınır 1 MiB)
    res.writeHead(200, { "content-type": "image/jpeg" });
    let sent = 0;
    const chunk = Buffer.alloc(64 * 1024, 1);
    const pump = () => {
      while (sent < 3 * 1024 * 1024) {
        if (res.destroyed) return;
        if (!res.write(chunk)) {
          res.once("drain", pump);
          return;
        }
        sent += chunk.length;
      }
      res.end();
    };
    pump();
    return;
  }
  if (req.url === "/media/redir") {
    res.writeHead(302, { location: "https://127.0.0.1:9999/evil" }).end();
    return;
  }
  res.writeHead(404).end();
});
cdn.listen(443, "127.0.0.1");

const zoho = https.createServer({ key, cert }, (req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.url === "/__mode") {
      zohoMode = JSON.parse(body).mode;
      res.writeHead(200).end("ok");
      return;
    }
    let parsed = null;
    try {
      parsed = JSON.parse(body);
    } catch {}
    log({
      server: "zoho",
      method: req.method,
      path: req.url,
      auth: req.headers.authorization ? "var" : "yok",
      mode: zohoMode,
      body: parsed,
    });
    const id = req.url.split("/").pop();
    if (zohoMode === "429") {
      res.writeHead(429, { "retry-after": "1", "content-type": "application/json" }).end("{}");
      return;
    }
    if (zohoMode === "invalid") {
      res
        .writeHead(200, { "content-type": "application/json" })
        .end(JSON.stringify({ data: [{ code: "INVALID_DATA", status: "error" }] }));
      return;
    }
    res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        data: [{ code: "SUCCESS", details: { id }, status: "success", message: "record updated" }],
      }),
    );
  });
});
zoho.listen(8444, "127.0.0.1");
console.log("stublar hazır: graph 8443, cdn 443, zoho 8444");
