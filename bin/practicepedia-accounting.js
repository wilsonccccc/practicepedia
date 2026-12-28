#!/usr/bin/env node
// PracticePedia: Accounting (US). Runs over stdio.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { citeAccounting } from '../src/servers.js';

const server = citeAccounting();
await server.connect(new StdioServerTransport());
