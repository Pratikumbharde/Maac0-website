// Fetching of user-supplied links from the server (used by "Import from a website").
// SSRF protection:
//   - only http(s), no user:password@ in links
//   - every redirect hop is checked again (max 5 hops)
//   - the address is checked when the connection is made (custom DNS lookup), so a name that resolves to a
//     public address first and a private one later (DNS rebinding) is still blocked
//   - private, loopback, link-local (incl. cloud metadata 169.254.169.254), CGNAT, multicast and reserved ranges blocked
//   - time limit for the whole request, size limit on the (decompressed) body
// Tests may allow loopback with IMPORT_ALLOW_PRIVATE=1, which is ONLY honoured when NODE_ENV === 'test'.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';

export const USER_AGENT = 'MAAC0-Importer/1.0 (+product import; reads one page and its maac0.json)';
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 10_000;

export class FetchBlockedError extends Error {
  constructor(message) {
    super(message);
    this.statusCode = 400;
  }
}

/** Test-only allowance for local fixture servers. Never active outside NODE_ENV=test. */
export const allowPrivateForTests = () => process.env.NODE_ENV === 'test' && process.env.IMPORT_ALLOW_PRIVATE === '1';

function ipv4ToInt(ip) {
  return ip.split('.').reduce((n, p) => (n << 8) + Number(p), 0) >>> 0;
}
const V4_BLOCKS = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
].map(([base, bits]) => [ipv4ToInt(base), bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0]);

/** True for any address that is not a normal public internet address. */
export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const n = ipv4ToInt(ip);
    return V4_BLOCKS.some(([base, mask]) => ((n & mask) >>> 0) === base);
  }
  if (!net.isIPv6(ip)) return true;
  const v6 = ip.toLowerCase().replace(/^\[|\]$/g, '');
  const mapped = /^(?:0*:)*:?ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v6) || /^::(\d+\.\d+\.\d+\.\d+)$/.exec(v6);
  if (mapped) return isPrivateIp(mapped[1]);
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(v6);
  if (hex) {
    const a = parseInt(hex[1], 16), b = parseInt(hex[2], 16);
    return isPrivateIp(`${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`);
  }
  if (v6 === '::' || v6 === '::1') return true;
  const first = parseInt(v6.split(':')[0] || '0', 16);
  return (
    (first & 0xfe00) === 0xfc00 || // fc00::/7 unique local
    (first & 0xffc0) === 0xfe80 || // fe80::/10 link-local
    (first & 0xffc0) === 0xfec0 || // site-local (deprecated)
    (first & 0xff00) === 0xff00 || // multicast
    v6.startsWith('64:ff9b:') || // NAT64 (could reach IPv4 private space)
    v6.startsWith('2001:db8:') || // documentation
    v6.startsWith('2002:') // 6to4
  );
}

const NOT_PUBLIC = 'That link points to a private or internal address. Please use the public link of the website.';

/** Throws unless the link is http(s) to a public host. Resolves DNS for a friendly early error. */
export async function assertPublicUrl(raw) {
  let u;
  try {
    u = new URL(String(raw));
  } catch {
    throw new FetchBlockedError('This is not a valid link. Copy the full address from the browser, starting with https://');
  }
  if (!['http:', 'https:'].includes(u.protocol)) throw new FetchBlockedError('Only website links starting with https:// (or http://) can be read.');
  if (u.username || u.password) throw new FetchBlockedError('Links that contain a user name or password cannot be read.');
  if (u.port && !['80', '443'].includes(u.port) && !allowPrivateForTests()) throw new FetchBlockedError('Only normal website links can be read (no special port numbers).');
  if (allowPrivateForTests()) return u;
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || !host.includes('.') && !net.isIP(host)) {
    throw new FetchBlockedError(NOT_PUBLIC);
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new FetchBlockedError(NOT_PUBLIC);
    return u;
  }
  let addrs;
  try {
    addrs = await dns.promises.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new FetchBlockedError(`We could not find the website “${host}”. Please check the link.`);
  }
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new FetchBlockedError(NOT_PUBLIC);
  return u;
}

/** DNS lookup used for the actual connection: refuses private addresses (closes the DNS-rebinding gap). */
function guardedLookup(hostname, options, callback) {
  const opts = typeof options === 'object' ? options : {};
  dns.lookup(hostname, { ...opts, all: true, verbatim: true }, (err, addresses) => {
    if (err) return callback(err);
    if (!allowPrivateForTests() && (!addresses.length || addresses.some((a) => isPrivateIp(a.address)))) {
      return callback(new FetchBlockedError(NOT_PUBLIC));
    }
    if (opts.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
}

function requestOnce(u, { accept, maxBytes, deadline }) {
  return new Promise((resolve, reject) => {
    const mod = u.protocol === 'https:' ? https : http;
    const remaining = deadline - Date.now();
    if (remaining <= 0) return reject(new FetchBlockedError('The website took too long to answer (more than 10 seconds).'));
    const req = mod.request(
      u,
      {
        method: 'GET',
        lookup: guardedLookup,
        agent: false,
        headers: { 'user-agent': USER_AGENT, accept, 'accept-encoding': 'gzip, deflate, br', 'accept-language': 'en' },
      },
      (res) => {
        const status = res.statusCode || 0;
        const headers = res.headers;
        if ([301, 302, 303, 307, 308].includes(status) && headers.location) {
          res.resume();
          return resolve({ status, headers, redirect: headers.location });
        }
        const declared = Number(headers['content-length'] || 0);
        const enc = String(headers['content-encoding'] || '').toLowerCase();
        if (!enc && declared > maxBytes) {
          res.destroy();
          return resolve({ status, headers, tooBig: true });
        }
        let stream = res;
        if (enc === 'gzip' || enc === 'x-gzip') stream = res.pipe(zlib.createGunzip());
        else if (enc === 'deflate') stream = res.pipe(zlib.createInflate());
        else if (enc === 'br') stream = res.pipe(zlib.createBrotliDecompress());
        const chunks = [];
        let size = 0;
        let done = false;
        stream.on('data', (c) => {
          if (done) return;
          size += c.length;
          if (size > maxBytes) {
            done = true;
            res.destroy();
            stream.destroy?.();
            return resolve({ status, headers, tooBig: true });
          }
          chunks.push(c);
        });
        stream.on('end', () => {
          if (done) return;
          done = true;
          resolve({ status, headers, body: Buffer.concat(chunks) });
        });
        stream.on('error', (e) => {
          if (done) return;
          done = true;
          reject(e);
        });
      },
    );
    const timer = setTimeout(() => req.destroy(new FetchBlockedError('The website took too long to answer (more than 10 seconds).')), remaining);
    req.on('close', () => clearTimeout(timer));
    req.on('error', (e) => reject(e));
    req.end();
  });
}

/**
 * GET a public link. Returns { status, url (final), contentType, body: Buffer } or { status, url, tooBig: true }.
 * Throws FetchBlockedError (statusCode 400, plain-language message) for blocked links, too many redirects,
 * time-outs and connection failures. HTTP error statuses are returned, not thrown.
 */
export async function safeFetch(url, { maxBytes = 2 * 1024 * 1024, accept = '*/*', timeoutMs = TIMEOUT_MS } = {}) {
  const deadline = Date.now() + timeoutMs;
  let current = String(url);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const u = await assertPublicUrl(current);
    u.hash = '';
    let res;
    try {
      res = await requestOnce(u, { accept, maxBytes, deadline });
    } catch (e) {
      if (e instanceof FetchBlockedError) throw e;
      throw new FetchBlockedError(`We could not open ${u.host}. Check that the link is right and the website is online.`);
    }
    if (res.redirect) {
      try {
        current = new URL(res.redirect, u).toString();
      } catch {
        throw new FetchBlockedError('The website sent us to a broken link.');
      }
      continue;
    }
    return { status: res.status, url: u.toString(), contentType: String(res.headers['content-type'] || '').toLowerCase(), body: res.body, tooBig: !!res.tooBig };
  }
  throw new FetchBlockedError('The website sends us from one address to another too many times.');
}
