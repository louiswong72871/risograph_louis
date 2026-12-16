// Run on a trusted Wi-Fi network with the local Web server already running.
const os = require("node:os");
const http = require("node:http");
const { spawn } = require("node:child_process");
const path = require("node:path");
const host = os.networkInterfaces()["Wi-Fi"]?.find(a => a.family === "IPv4")?.address;
if (!host) throw new Error("找不到 Wi-Fi IPv4 位址。");
const root = path.resolve(__dirname, "..");
const api = "http://" + host + ":43123";
const runtime = process.argv.includes("--dev-client") ? "--dev-client" : "--go";
const server = http.createServer((req, res) => {
  const allowed = /^\/api\/(?:config|content|materials|me|pricing\/quote|uploads(?:\/(?:presign|demo))?|checkout|orders(?:\/[\w-]+(?:\/(?:file(?:\/content)?|payment-proof))?)?)$/;
  if (!allowed.test(req.url.split("?")[0])) {
    res.writeHead(404).end();
    return;
  }
  const upstream = http.request({
    hostname: "127.0.0.1", port: 43123, method: req.method,
    path: req.url,
    headers: { ...req.headers, host: "127.0.0.1:43123" },
  }, response => {
    res.writeHead(response.statusCode, response.headers);
    response.pipe(res);
  });
  upstream.on("error", () => res.writeHead(502).end());
  req.pipe(upstream);
});
async function start() {
  const check = await fetch("http://127.0.0.1:43123/api/config");
  if (!check.ok || !(await check.json()).integrations) throw new Error("請先啟動本機網站。");
  server.listen(43123, host, () => {
    console.log("App API " + api + "/api/config");
    const expo = spawn(process.execPath, [require.resolve("expo/bin/cli"), "start", runtime, "--lan", "--port", "8082"], {
      cwd: root, stdio: "inherit",
      env: { ...process.env, REACT_NATIVE_PACKAGER_HOSTNAME: host, EXPO_PUBLIC_API_URL: api },
    });
    expo.on("exit", code => {
      server.close();
      process.exitCode = code ?? 0;
    });
  });
}
start().catch(error => { console.error(error.message); process.exitCode = 1; });
