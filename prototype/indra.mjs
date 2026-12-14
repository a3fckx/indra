#!/usr/bin/env node
import { command } from './src/client.mjs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const args = process.argv.slice(2)
if (args[0] === 'up') {
  spawn(
    process.execPath,
    [fileURLToPath(new URL('service/server.mjs', import.meta.url))],
    { stdio: 'inherit' },
  )
} else {
  try {
    if (args[0] === 'dsl') {
      const out = await (
        await import('./service/dsl/cli.mjs')
      ).studyCommand(args.slice(1))
      console.log(typeof out === 'string' ? out : JSON.stringify(out, null, 2))
    } else if (args[0] === 'workflow' || args[0] === 'setup') {
      const out =
        args[0] === 'workflow'
          ? (await import('./service/workflow.mjs')).runFile(args[1])
          : (await import('./service/setup.mjs')).setup(args[1])
      console.log(JSON.stringify(out, null, 2))
    } else {
      const result =
        args[0] === 'console'
          ? await (
              await import('./service/console.mjs')
            ).manageConsole(args.slice(1))
          : args[0] === 'connect'
            ? await (
                await import('./service/connect.mjs')
              ).connectClient(args[1])
            : await command(args.join(' '), true)
      console.log(JSON.stringify(result, null, 2))
    }
  } catch (e) {
    console.error(
      e.message === 'fetch failed'
        ? 'Start the local service with ./indra.mjs up'
        : e.message,
    )
    process.exitCode = 1
  }
}
