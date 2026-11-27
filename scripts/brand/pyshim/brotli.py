"""Minimal brotli shim for fontTools' WOFF2 reader — delegates to Node's zlib."""
import subprocess


def decompress(data: bytes) -> bytes:
    js = "const z=require('zlib');const c=[];process.stdin.on('data',d=>c.push(d));process.stdin.on('end',()=>process.stdout.write(z.brotliDecompressSync(Buffer.concat(c))));"
    return subprocess.run(["node", "-e", js], input=data, capture_output=True, check=True).stdout


def compress(data: bytes, **_kw) -> bytes:
    js = "const z=require('zlib');const c=[];process.stdin.on('data',d=>c.push(d));process.stdin.on('end',()=>process.stdout.write(z.brotliCompressSync(Buffer.concat(c))));"
    return subprocess.run(["node", "-e", js], input=data, capture_output=True, check=True).stdout


class error(Exception):
    pass
