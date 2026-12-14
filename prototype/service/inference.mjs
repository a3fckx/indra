// The server chooses a single route for chat, specialists and background jobs.
// Never change billing tiers or send a local request off-device on failure.
export const flash = 'opencode/deepseek-v4.1-flash'
export const local = 'indra/qwen'
export function inference(model = flash) {
  if (model === flash)
    return { model, hosted: true, label: 'DeepSeek V4.1 Flash · OpenCode' }
  if (model === local)
    return { model, hosted: false, label: 'Qwen2.5 1.5B · Q4_K_M' }
  throw Error('Unsupported INDRA_MODEL. Choose ' + flash + ' or ' + local)
}
export const route = inference(process.env.INDRA_MODEL)
