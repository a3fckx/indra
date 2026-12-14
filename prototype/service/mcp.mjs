// Read-only by default. A separate operator profile can request one planning step. No dynamic GraphQL or command dispatch.
import { serveTools } from './mcp-stdio.mjs'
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
  invalid: 'Provide one threadId or route to indra.screen',
  failure: () => 'Thread or local service unavailable',
  run: ({ threadId, route }) => screen(threadId ?? route),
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
  invalid: 'Provide a runId, bundle digest and UUID requestId',
  failure: (e) => e.message,
  run: ({ runId, digest, requestId }) =>
    mutate(
      'decompose',
      { runId: 'ID!', digest: 'String!' },
      { runId, digest },
      '',
      'mcp-plan-' + requestId,
    ),
}
await serveTools('indra-pilot', planning ? [tool, proposal] : [tool])
