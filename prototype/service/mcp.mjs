// Read-only by default. A separate operator profile can request one planning step. No dynamic GraphQL or command dispatch.
import { createInterface } from 'node:readline'
import { screen, mutate } from '../src/client.mjs'
const tool = {
  name: 'indra.screen',
  description:
    'Read a pilot thread summary, test counts, bundle revision and available actions. Excludes message bodies and private notes.',
  inputSchema: {
    type: 'object',
    properties: {
      threadId: { type: 'string', pattern: '^I[0-9]+$' },
      route: {
        type: 'string',
        maxLength: 160,
        pattern: '^[a-z][a-zA-Z0-9_./-]*$',
      },
    },
    oneOf: [{ required: ['threadId'] }, { required: ['route'] }],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
}
const planning = process.env.INDRA_MCP_PLAN === '1'
const proposal = {
  name: 'indra.decompose',
  description:
    'Ask the local ACP planner for one linked child of a completed run. Use the revision from indra.screen with route tree. Reuse the same requestId for retries. Approval and submission are unavailable.',
  inputSchema: {
    type: 'object',
    properties: {
      runId: { type: 'string', pattern: '^R[0-9]+$' },
      digest: { type: 'string', pattern: '^[a-f0-9]{64}$' },
      requestId: { type: 'string', format: 'uuid' },
    },
    required: ['runId', 'digest', 'requestId'],
    additionalProperties: false,
  },
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
}
let ready = false
for await (const raw of createInterface({ input: process.stdin })) {
  let id = null
  const write = (msg) =>
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...msg }) + '\n')
  try {
    const request = JSON.parse(raw)
    id = request.id
    const { method, params } = request
    if (id == null) continue
    if (method === 'initialize') {
      ready = true
      write({
        result: {
          protocolVersion: '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'indra-pilot', version: '1.0.0' },
        },
      })
    } else if (method === 'ping') write({ result: {} })
    else if (!ready)
      write({ error: { code: -32002, message: 'Initialize first' } })
    else if (method === 'tools/list')
      write({ result: { tools: planning ? [tool, proposal] : [tool] } })
    else if (method === 'tools/call') {
      const arg = params?.arguments
      if (planning && params?.name === proposal.name) {
        if (
          !arg ||
          typeof arg.runId !== 'string' ||
          !/^R[0-9]+$/.test(arg.runId) ||
          typeof arg.digest !== 'string' ||
          !/^[a-f0-9]{64}$/.test(arg.digest) ||
          typeof arg.requestId !== 'string' ||
          !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(arg.requestId) ||
          Object.keys(arg).length !== 3
        ) {
          write({
            error: {
              code: -32602,
              message: 'Provide a runId, bundle digest and UUID requestId',
            },
          })
        } else {
          try {
            const value = await mutate(
              'decompose',
              { runId: 'ID!', digest: 'String!' },
              { runId: arg.runId, digest: arg.digest },
              '',
              'mcp-plan-' + arg.requestId,
            )
            write({
              result: {
                content: [{ type: 'text', text: JSON.stringify(value) }],
              },
            })
          } catch (e) {
            write({
              result: {
                isError: true,
                content: [{ type: 'text', text: e.message }],
              },
            })
          }
        }
        continue
      }
      if (
        params?.name !== tool.name ||
        !(
          (typeof arg?.threadId === 'string' &&
            /^I[0-9]+$/.test(arg.threadId)) ||
          (typeof arg?.route === 'string' &&
            /^[a-z][a-zA-Z0-9_./-]{0,159}$/.test(arg.route))
        ) ||
        Object.keys(arg).length !== 1
      )
        write({
          error: {
            code: -32602,
            message: 'Provide one threadId or route to indra.screen',
          },
        })
      else {
        try {
          write({
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(await screen(arg.threadId ?? arg.route)),
                },
              ],
            },
          })
        } catch {
          write({
            result: {
              isError: true,
              content: [
                { type: 'text', text: 'Thread or local service unavailable' },
              ],
            },
          })
        }
      }
    } else write({ error: { code: -32601, message: 'Unknown method' } })
  } catch {
    write({ error: { code: -32700, message: 'Invalid request' } })
  }
}
