// Local signing server for the live Galileo demo: signs and broadcasts real
// transactions with the funded test wallet. Demo-only; key is testnet-only.
import { createServer } from "node:http";
import { JsonRpcProvider, Wallet } from "ethers";
import { readFileSync } from "node:fs";

const pk = readFileSync("/tmp/new-wallet.txt", "utf8").match(/0x[0-9a-f]{64}/)![0];
const provider = new JsonRpcProvider("https://evmrpc-testnet.0g.ai", 16602);
const wallet = new Wallet(pk, provider);

const server = createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const send = (code: number, body: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.method === "GET" && req.url === "/accounts") return send(200, [wallet.address]);
  if (req.method === "POST" && req.url === "/sign") {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", async () => {
      try {
        const { to, data, value } = JSON.parse(raw);
        const tx = await wallet.sendTransaction({ to, data, value: value && value !== "0x0" ? BigInt(value) : 0n });
        console.log("broadcast", tx.hash);
        send(200, { hash: tx.hash });
      } catch (error) {
        console.error("sign failed", error);
        send(500, { error: error instanceof Error ? error.message : String(error) });
      }
    });
    return;
  }
  send(404, { error: "not found" });
});

server.listen(3999, "127.0.0.1", () => console.log("signer ready:", wallet.address));
