"""Only fetch an explicitly requested, pinned subset of CC0 VSCO-2-CE."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import subprocess as sp
from urllib.parse import quote

def load(folder, fetch=False):
    heading, _, *rows = Path(__file__).with_name('takes.tsv').read_text().splitlines()
    pin = heading.split()[-1]
    folder.mkdir(parents=True, exist_ok=True)
    def take(row):
        desk, pitch, checksum, rel = row.split('\t')
        path = folder / (checksum + '.wav')
        if not path.exists():
            if not fetch:
                raise FileNotFoundError(f'Provide CC0 sample {path} or invoke --fetch explicitly')
            data = sp.check_output(['curl','-fsS','--max-time','55','--retry','2', f'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/{pin}/{quote(rel)}'])
            if sha256(data).hexdigest() != checksum:
                raise ValueError(f'wrong upstream content: {rel}')
            path.write_bytes(data)
        if sha256(path.read_bytes()).hexdigest() != checksum:
            raise ValueError(f'corrupt sample: {rel}')
        return desk, int(pitch), path
    with ThreadPoolExecutor(max_workers=6) as pool:
        return list(pool.map(take, rows))

if __name__ == '__main__':
    import sys
    load(Path(sys.argv[1]), fetch=True)
