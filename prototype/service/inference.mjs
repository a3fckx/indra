// Server default for unconfigured accounts and background jobs.
export const flash = 'opencode/deepseek-v4.1-flash'
export function inference(model = flash) {
  if (model === flash)
    return { model, hosted: true, label: 'DeepSeek V4.1 Flash 1214' }
  throw Error('Unsupported INDRA_MODEL. Choose ' + flash)
}
export const route = inference(process.env.INDRA_MODEL)
