import { config as loadDotenv } from "dotenv";
import ngrok from "ngrok";

loadDotenv({
  path: ".env.local",
  quiet: true,
});

const port = Number(Bun.env.PORT ?? "3000");
const protocol = (Bun.env.NGROK_PROTO ?? "http") as "http" | "tcp" | "tls";
const apiBaseUrl = Bun.env.NGROK_API_URL ?? "http://127.0.0.1:4040";
const authtoken = Bun.env.NGROK_AUTHTOKEN?.trim();

type TunnelEntry = {
  name: string;
  proto: string;
  public_url: string;
  config?: {
    addr?: string | number;
  };
};

const standaloneApi = new ngrok.NgrokClient(apiBaseUrl);

const listTunnels = async (): Promise<TunnelEntry[]> => {
  try {
    const response = (await standaloneApi.listTunnels()) as {
      tunnels?: TunnelEntry[];
    };

    return response.tunnels ?? [];
  } catch {
    return [];
  }
};

const resolveExistingTunnelUrl = async () => {
  const tunnels = await listTunnels();
  const matchingTunnel = tunnels
    .filter((tunnel) => {
      const configuredAddress = String(tunnel.config?.addr ?? "");

      return configuredAddress.includes(String(port));
    })
    .sort((left, right) => {
      const leftScore = left.public_url.startsWith("https://") ? 1 : 0;
      const rightScore = right.public_url.startsWith("https://") ? 1 : 0;

      return rightScore - leftScore;
    })[0];

  return matchingTunnel?.public_url ?? null;
};

let url: string;
let createdTunnel = false;

const existingUrl = await resolveExistingTunnelUrl();

if (existingUrl) {
  url = existingUrl;
} else {
  if (!authtoken) {
    throw new Error(
      "Missing NGROK_AUTHTOKEN. Add it to .env.local before running `bun run ngrok`.",
    );
  }

  try {
    url = await ngrok.connect({
      addr: port,
      proto: protocol,
      authtoken,
    });
    createdTunnel = true;
  } catch (error) {
    const recoveredUrl = await resolveExistingTunnelUrl();

    if (!recoveredUrl) {
      throw error;
    }

    url = recoveredUrl;
  }
}

const payload = {
  port,
  url,
  webhookUrl: `${url}/api/webhooks/github`,
};

console.log(JSON.stringify(payload, null, 2));
console.log("ngrok tunnel is live; press Ctrl+C to stop it.");

const shutdown = async () => {
  const tunnels = await listTunnels();
  const matchingTunnel = tunnels.find((tunnel) => tunnel.public_url === url);

  if (matchingTunnel) {
    await standaloneApi.stopTunnel(matchingTunnel.name);
  }

  if (createdTunnel) {
    await ngrok.kill();
  }

  process.exit(0);
};

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

await new Promise(() => {});
