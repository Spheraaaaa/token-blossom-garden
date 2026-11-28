import { defineConfig, loadEnv, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // OPENSEA_API_KEY has no VITE_ prefix on purpose: it is read here, on the dev server,
  // and never exposed to client code. Put it in .env.local (git-ignored).
  const env = loadEnv(mode, process.cwd(), "");

  // Same /api/opensea path that nginx serves in production (see nginx.conf)
  const openseaProxy: Record<string, ProxyOptions> = {
    "/api/opensea": {
      target: "https://api.opensea.io",
      changeOrigin: true,
      rewrite: (requestPath) => requestPath.replace(/^\/api\/opensea/, "/api/v2"),
      headers: env.OPENSEA_API_KEY ? { "x-api-key": env.OPENSEA_API_KEY } : undefined,
      // This site's cookies are none of the API's business
      configure: (proxy) => {
        proxy.on("proxyReq", (proxyRequest) => proxyRequest.removeHeader("cookie"));
      },
    },
  };

  return {
    server: {
      host: "::",
      port: 8080,
      proxy: openseaProxy,
    },
    preview: {
      proxy: openseaProxy,
    },
    plugins: [
      react(),
      mode === 'development' &&
      componentTagger(),
    ].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
