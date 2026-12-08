// node:crypto for vite-plugin-svg-react’s source in the browser, as far as
// the plugin uses it: getIdPrefix hashes a path with a synchronous
// createHash('sha256'), which the browser’s Web Crypto can’t do, since its
// digest() returns a promise. So this is SHA-256 itself (FIPS 180-4).

const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
    0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
    0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
    0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
    0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
    0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
    0xc67178f2,
]);

const rotate = (value: number, bits: number) => (value >>> bits) | (value << (32 - bits));

type Hash = {
    digest: (encoding: 'hex') => string;
    update: (data: string) => Hash;
};

function sha256(message: Uint8Array): Uint8Array {
    // the message, a 1 bit, zeros, and its length in bits as 64 bits, filling
    // a whole number of 64-byte blocks
    const length = Math.ceil((message.length + 9) / 64) * 64;
    const padded = new Uint8Array(length);
    padded.set(message);
    padded[message.length] = 0x80;
    const view = new DataView(padded.buffer);
    const bits = message.length * 8;
    view.setUint32(length - 8, Math.floor(bits / 2 ** 32));
    view.setUint32(length - 4, bits >>> 0);

    const hash = new Uint32Array([
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
        0x1f83d9ab, 0x5be0cd19,
    ]);
    const w = new Uint32Array(64);
    for (let offset = 0; offset < length; offset += 64) {
        for (let index = 0; index < 16; index++) {
            w[index] = view.getUint32(offset + index * 4);
        }
        for (let index = 16; index < 64; index++) {
            const w15 = w[index - 15];
            const w2 = w[index - 2];
            const s0 = rotate(w15, 7) ^ rotate(w15, 18) ^ (w15 >>> 3);
            const s1 = rotate(w2, 17) ^ rotate(w2, 19) ^ (w2 >>> 10);
            w[index] = w[index - 16] + s0 + w[index - 7] + s1;
        }
        let [a, b, c, d, e, f, g, h] = Array.from(hash);
        for (let index = 0; index < 64; index++) {
            const s1 = rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25);
            const choice = (e & f) ^ (~e & g);
            const t1 = (h + s1 + choice + K[index] + w[index]) >>> 0;
            const s0 = rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22);
            const majority = (a & b) ^ (a & c) ^ (b & c);
            const t2 = (s0 + majority) >>> 0;
            h = g;
            g = f;
            f = e;
            e = (d + t1) >>> 0;
            d = c;
            c = b;
            b = a;
            a = (t1 + t2) >>> 0;
        }
        [a, b, c, d, e, f, g, h].forEach((value, index) => {
            hash[index] += value;
        });
    }
    const digest = new Uint8Array(32);
    const digestView = new DataView(digest.buffer);
    hash.forEach((word, index) => digestView.setUint32(index * 4, word));
    return digest;
}

/** node:crypto’s createHash, for SHA-256 of UTF-8 text with a hex digest */
export function createHash(algorithm: string): Hash {
    if (algorithm !== 'sha256') {
        throw new Error(`the browser’s node:crypto only has sha256, not ${algorithm}`);
    }
    const encoder = new TextEncoder();
    const chunks: Array<Uint8Array> = [];
    const hash: Hash = {
        digest(encoding) {
            if (encoding !== 'hex') {
                throw new Error(`the browser’s node:crypto only digests to hex`);
            }
            const message = new Uint8Array(
                chunks.reduce((total, chunk) => total + chunk.length, 0),
            );
            let offset = 0;
            for (const chunk of chunks) {
                message.set(chunk, offset);
                offset += chunk.length;
            }
            return Array.from(sha256(message), (byte) =>
                byte.toString(16).padStart(2, '0'),
            ).join('');
        },
        update(data) {
            chunks.push(encoder.encode(data));
            return hash;
        },
    };
    return hash;
}

export default { createHash };
