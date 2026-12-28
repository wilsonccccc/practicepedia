#!/usr/bin/env node
// PracticePedia: Tax (US). Runs over stdio.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { citeTax } from '../src/servers.js';

const server = citeTax();
await server.connect(new StdioServerTransport());
