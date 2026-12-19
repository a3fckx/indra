import { zipSync, strToU8 } from 'fflate'
import { read, hash } from '../science.mjs'
import { climateHash, layoutHash, visualHash } from './analysis.mjs'

// Project access is checked before looking up the stored content digest.
// Ship the pinned offline helpers with this cell only. No chat history or
// other project files are resolved while preparing a download.
export function pythonBundle(record) {
  return zipFiles(pythonFiles(record))
}

export function pythonFiles(record, workflow) {
  if (record.climateHash !== climateHash)
    throw Error('Input version unavailable')
  if (record.layoutHash && record.layoutHash !== layoutHash)
    throw Error('Figure layout version unavailable')
  if (record.visualHash && record.visualHash !== visualHash)
    throw Error('Visual check version unavailable')
  const files = {
    'figure_review.py': read('climate/figure_review.py'),
    'figure_layout.py': read('climate/figure_layout.py'),
    ...(record.dataset
      ? { 'dataset.json': strToU8(JSON.stringify(record.dataset, null, 2)) }
      : {}),
    'analysis.py': strToU8(record.code),
    'run.py': read('climate/replay.py'),
    'climate_data.py': read('climate/climate_data.py'),
    'requirements.txt': read('kernel/requirements.txt'),
    'inputs.sha256': read('kernel/inputs.sha256'),
    'run.json': strToU8(
      JSON.stringify(
        {
          image: record.image,
          climateHash,
          layoutHash: record.layoutHash,
          visualHash: record.visualHash,
          visual: record.visual,
          csv: record.csv,
          output: record.output,
          error: record.error,
          previous: record.previous,
        },
        null,
        2,
      ),
    ),
    'README.txt': strToU8(
      [
        ...(workflow
          ? [
              'Check the ZIP SHA-256 against the project. Review the scripts and inputs before running in an isolated environment.',
            ]
          : []),
        'Review analysis.py before running. Use a fresh Python 3.12 environment.',
        'python -m pip install -r requirements.txt',
        'python run.py',
        ...(workflow
          ? [
              'workflow.json pins the source run and files. The replay compares captured text and PNGs byte for byte.',
              'Rendering can vary with system libraries and fonts. Keep an unedited copy for verification.',
            ]
          : []),
        '',
        'The saved images are original-*.png. The replay writes replay-*.png and PDF.',
        'The inputs folder contains the offline climate library, including source metadata.',
        'analysis.py is the executed cell. run.py supplies the same helper names and checksums.',
        ...(workflow
          ? []
          : [
              'The download includes files supplied to this cell. Variables or files created by earlier cells may need to be recreated.',
            ]),
        'Review any attached project CSVs before sharing.',
      ].join('\n'),
    ),
  }
  for (const line of files['inputs.sha256'].toString().trim().split('\n')) {
    const [digest, name] = line.split('  ')
    if (!/^[\w.-]+$/.test(name)) throw Error('Invalid snapshot')
    const folder =
      name === 'coast.json'
        ? '../src/desk/'
        : /^(mpi|ifs)[.-]/.test(name)
          ? 'climate/'
          : ''
    const bytes = read(folder + name)
    if (hash(bytes) !== digest) throw Error('Climate snapshot changed')
    files['inputs/' + name] = bytes
  }
  for (const [name, body] of Object.entries(record.files)) {
    if (!/^(?:[\w-]+\.csv|coast\.json)$/.test(name))
      throw Error('Invalid cell input')
    files[name] = strToU8(body)
  }
  record.images.forEach((image, i) => {
    files['original-' + (i + 1) + '.png'] = Buffer.from(image, 'base64')
  })
  if (workflow) {
    const checksums = Object.fromEntries(
      Object.entries(files).map(([name, body]) => [
        name,
        hash(Buffer.from(body)),
      ]),
    )
    files['workflow.json'] = strToU8(
      JSON.stringify({ ...workflow, checksums }, null, 2),
    )
  }
  return files
}

export function zipFiles(files) {
  // ZIP dates are local time. Use a fixed local date for stable downloads.
  return zipSync(files, { level: 0, mtime: new Date(2000, 0, 1) })
}
