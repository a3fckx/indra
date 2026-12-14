// Both stdio servers publish exactly the schemas they use for validation.
// Keep serial execution so tools/call always follows initialization.
import Ajv from 'ajv'
import { createInterface } from 'node:readline'

const validator = new Ajv({
  ownProperties: true,
  formats: { uuid: /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/ },
})

export async function serveTools(name, definitions) {
  const tools = definitions.map(
    ({ run, failure, invalid, ...schema }) => schema,
  )
  const handlers = new Map(
    definitions.map((tool) => [
      tool.name,
      { ...tool, accepts: validator.compile(tool.inputSchema) },
    ]),
  )
  let ready = false
  for await (const line of createInterface({ input: process.stdin })) {
    let request
    try {
      request = JSON.parse(line)
    } catch {
      console.log(
        JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Invalid request' },
        }),
      )
      continue
    }
    if (request?.id == null) continue
    const { id, method, params } = request
    const send = (body) =>
      console.log(JSON.stringify({ jsonrpc: '2.0', id, ...body }))
    const reject = (code, message) => send({ error: { code, message } })
    if (method === 'initialize') {
      ready = true
      send({
        result: {
          protocolVersion: '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name, version: '1.0.0' },
        },
      })
    } else if (method === 'ping') send({ result: {} })
    else if (!ready) reject(-32002, 'Initialize first')
    else if (method === 'tools/list') send({ result: { tools } })
    else if (method !== 'tools/call') reject(-32601, 'Unknown method')
    else {
      const tool = handlers.get(params?.name)
      const args = params?.arguments === undefined ? {} : params.arguments
      if (!tool || !tool.accepts(args)) {
        reject(-32602, tool?.invalid || 'Invalid tool or arguments')
        continue
      }
      try {
        const text = JSON.stringify(await tool.run(args))
        send({ result: { content: [{ type: 'text', text }] } })
      } catch (error) {
        if (!tool.failure) reject(-32602, 'Research check unavailable')
        else
          send({
            result: {
              isError: true,
              content: [{ type: 'text', text: tool.failure(error) }],
            },
          })
      }
    }
  }
}
