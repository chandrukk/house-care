/* Sharing (v10): a second phone can look at this home, view only.
   The owner's phone encrypts the data (AES-256-GCM) and keeps it in a secret GitHub gist. The key is only in the invite,
   after the # of the link, which browsers do not send to any server. The other phone reads the gist without a GitHub account.
   Photos and scanned pages are not shared. fetch is passed in. Tested in node (tests/share.test.js). */
(function (root) {
  const FILE = 'house-care-shared.json', API = 'https://api.github.com/gists', AAD = new TextEncoder().encode('house-care-share-1');
  const cr = () => root.crypto || globalThis.crypto;
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const url64 = (s) => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const newKey = () => url64(b64(cr().getRandomValues(new Uint8Array(32))));
  const useKey = (key, use) => cr().subtle.importKey('raw', unb64(key.replace(/-/g, '+').replace(/_/g, '/') + '='), 'AES-GCM', false, [use]);

  async function seal(data, key, at) {
    const iv = cr().getRandomValues(new Uint8Array(12));
    const ct = await cr().subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, await useKey(key, 'encrypt'), new TextEncoder().encode(JSON.stringify({ at, data })));
    return JSON.stringify({ app: 'house-care-share', v: 1, iv: b64(iv), ct: b64(new Uint8Array(ct)) });
  }
  async function open(text, key) {
    let o = null; try { o = JSON.parse(text); } catch (e) { /* handled below */ }
    if (!o || o.app !== 'house-care-share' || typeof o.ct !== 'string') throw new Error('That is not a shared House Care home.');
    if (o.v !== 1) throw new Error('This was shared from a newer version. Reload the app to update it.');
    let plain; try { plain = await cr().subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv), additionalData: AAD }, await useKey(key, 'decrypt'), unb64(o.ct)); } catch (e) { throw new Error('This invite does not open it. Ask for a new invite.'); }
    const d = JSON.parse(new TextDecoder().decode(plain));
    if (!d || !d.data || typeof d.data !== 'object' || !d.data.profile) throw new Error('The shared home is empty.');
    return d;
  }

  const invite = (base, gist, key) => base.replace(/#.*$/, '') + '#join=' + gist + '.' + key;
  // Takes the whole link, or only the part after "join=".
  function readInvite(s) { const m = /(?:^|join=)([0-9a-f]{20,40})\.([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(String(s || '').trim()); return m ? { gist: m[1], key: m[2] } : null; }

  const hdr = (token) => Object.assign({ Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, token ? { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } : {});
  const err = (m, gone) => { const e = new Error(m); if (gone) e.gone = true; return e; };
  async function reach(f, url, o) { try { return await f(url, Object.assign({ cache: 'no-store' }, o)); } catch (e) { throw err('Could not reach GitHub. Check your connection.'); } }
  function ownerCheck(r) {
    if (r.status === 401) throw err('GitHub did not accept the token. Make a new one with the "gist" permission.');
    if (r.status === 403 || r.status === 429) throw err('GitHub refused. The token needs the "gist" permission, or try again later.');
    if (r.status === 404) throw err('The shared copy is gone. Stop sharing, then turn it on again.', true);
    if (!r.ok) throw err('GitHub error ' + r.status);
  }
  async function push(f, token, gist, key, data, at) {
    const files = { [FILE]: { content: await seal(data, key, at) } };
    const r = await reach(f, API + (gist ? '/' + gist : ''), { method: gist ? 'PATCH' : 'POST', headers: hdr(token), body: JSON.stringify(gist ? { files } : { description: 'House Care shared home, encrypted (made by the app)', public: false, files }) });
    ownerCheck(r); const g = await r.json(); return g.id || gist;
  }
  async function remove(f, token, gist) { const r = await reach(f, API + '/' + gist, { method: 'DELETE', headers: hdr(token) }); if (r.status !== 404) ownerCheck(r); }
  async function pull(f, gist, key) {
    const r = await reach(f, API + '/' + gist, { headers: hdr('') });
    if (r.status === 404) throw err('Sharing was turned off for this home.', true);
    if (r.status === 403 || r.status === 429) throw err('GitHub is limiting requests right now. Try again in an hour.');
    if (!r.ok) throw err('GitHub error ' + r.status);
    const g = await r.json(), file = g && g.files && g.files[FILE]; if (!file) throw err('That is not a shared House Care home.');
    let text = file.content;
    if (file.truncated) { // over 1 MB
      if (!/^https:\/\/gist\.githubusercontent\.com\//.test(file.raw_url || '')) throw err('That is not a shared House Care home.');
      const x = await reach(f, file.raw_url, {}); if (!x.ok) throw err('GitHub error ' + x.status); text = await x.text();
    }
    return open(text, key);
  }

  const api = { FILE, newKey, seal, open, invite, readInvite, push, pull, remove };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HCShare = api;
})(typeof self !== 'undefined' ? self : this);
