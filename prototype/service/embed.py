"""Local MiniLM encoder. Reads one bounded batch over stdin and keeps no text."""
from pathlib import Path
import hashlib
import json
import sys

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

base = Path.home() / '.local/share/indra/embeddings'
for file, expected in [('tokenizer.json', 'be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037'),
                       ('model.onnx', '4278337fd0ff3c68bfb6291042cad8ab363e1d9fbc43dcb499fe91c871902474')]:
    if hashlib.sha256((base / file).read_bytes()).hexdigest() != expected:
        raise ValueError('Wrong model revision')
texts = json.load(sys.stdin)
tokenizer = Tokenizer.from_file(str(base / 'tokenizer.json'))
tokenizer.enable_truncation(max_length=256)
tokenizer.enable_padding()
options = ort.SessionOptions()
options.intra_op_num_threads = 3
options.inter_op_num_threads = 1
session = ort.InferenceSession(str(base / 'model.onnx'), options, providers=['CPUExecutionProvider'])
for start in range(0, len(texts), 8):
    encoded = tokenizer.encode_batch(texts[start:start + 8])
    inputs = { name: np.asarray([getattr(item, attr) for item in encoded], dtype=np.int64)
               for name,attr in [('input_ids','ids'),('attention_mask','attention_mask'),('token_type_ids','type_ids')] }
    states = session.run(None, inputs)[0]
    mask = inputs['attention_mask'][:, :, None].astype(np.float32)
    pooled = (states * mask).sum(axis=1) / mask.sum(axis=1)
    pooled /= np.linalg.norm(pooled, axis=1, keepdims=True).clip(min=1e-12)
    sys.stdout.buffer.write(pooled.astype('<f4').tobytes())
