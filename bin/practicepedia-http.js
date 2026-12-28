#!/usr/bin/env node
// PracticePedia over Streamable HTTP: Audit, Tax, and Accounting in one process.
// Listens on PORT (Render sets it), bound to 0.0.0.0, default 3000.
import { createCiteHttpServer, endpoints } from '../src/http-server.js';
import { SOURCE_USER_AGENT } from '../src/domains/country.js';

const port = Number(process.env.PORT || 3000);
const server = createCiteHttpServer();
const { basePath, perIpPerWindow, globalPerWindow, clientIpSource } = server.citeConfig;

if (!process.env.SOURCE_MCP_USER_AGENT) {
  console.warn(`SOURCE_MCP_USER_AGENT is not set. Sending the default: ${SOURCE_USER_AGENT}`);
}

server.listen(port, '0.0.0.0', () => {
  console.log(`PracticePedia listening on :${port}`);
  console.log(`endpoints: ${Object.values(endpoints(basePath)).join(', ')}, health: /health`);
  console.log(`rate limit: ${perIpPerWindow}/min and ${server.citeConfig.perIpPerDay}/day per address, ${globalPerWindow}/min overall; client IP from ${clientIpSource}`);
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => server.close(() => process.exit(0)));
}
