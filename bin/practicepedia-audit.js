#!/usr/bin/env node
// PracticePedia: Audit (US). Runs over stdio.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { citeAudit } from '../src/servers.js';

const server = citeAudit();
await server.connect(new StdioServerTransport());
