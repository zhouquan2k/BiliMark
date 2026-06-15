/**
 * B 站 WBI 签名 —— 直接在 content script(isolated world)里实现。
 *
 * 为什么不走「注入 inline <script> → window.Unios → CustomEvent 回传」那套:
 * 那条路在扩展里**会超时失败**(浏览器实探 2026-06 确认:注入脚本的 CustomEvent.detail
 * 跨 isolated/main world 边界拿不到 / Unios 加载不稳),导致 conclusion/get 拿不到、
 * 回退到未签名的 player/v2(后者对部分视频返回随机/别的视频的字幕)。
 *
 * 直接在本世界 fetch:content script 跑在 bilibili.com 源上,带 credentials 请求
 * api.bilibili.com 会携带 SESSDATA,CORS 也放行(与本文件其它 fetch 一致)。
 */

// WBI 混淆表(B 站官方固定 64 元素置换)。
const MIXIN_KEY_ENC_TAB = [
    46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9,
    42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1,
    60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
];

/** 紧凑 md5(hex)。w_rid = md5(sortedQuery + mixinKey)。 */
function md5(input: string): string {
    function rl(n: number, c: number): number { return (n << c) | (n >>> (32 - c)); }
    function au(x: number, y: number): number {
        const l = (x & 0xffff) + (y & 0xffff);
        const m = (x >> 16) + (y >> 16) + (l >> 16);
        return (m << 16) | (l & 0xffff);
    }
    function cmn(q: number, a: number, b: number, x: number, s: number, t: number): number {
        return au(rl(au(au(a, q), au(x, t)), s), b);
    }
    function ff(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number { return cmn((b & c) | (~b & d), a, b, x, s, t); }
    function gg(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number { return cmn((b & d) | (c & ~d), a, b, x, s, t); }
    function hh(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number { return cmn(b ^ c ^ d, a, b, x, s, t); }
    function ii(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number { return cmn(c ^ (b | ~d), a, b, x, s, t); }
    function tb(s: string): number[] {
        const n = s.length;
        const b: number[] = [];
        for (let i = 0; i < n * 8; i += 8) b[i >> 5] |= (s.charCodeAt(i / 8) & 0xff) << (i % 32);
        return b;
    }
    function hex(num: number): string {
        let s = '';
        for (let j = 0; j <= 3; j++) {
            s += ('0' + ((num >> (j * 8 + 4)) & 0xf).toString(16) + ((num >> (j * 8)) & 0xf).toString(16)).slice(-2);
        }
        return s;
    }
    const str = unescape(encodeURIComponent(input));
    const x = tb(str);
    const len = str.length * 8;
    x[len >> 5] |= 0x80 << (len % 32);
    x[(((len + 64) >>> 9) << 4) + 14] = len;
    let a = 1732584193, b = -271733879, c = -1732584194, d = 271733878;
    for (let i = 0; i < x.length; i += 16) {
        const oa = a, ob = b, oc = c, od = d;
        a = ff(a, b, c, d, x[i], 7, -680876936); d = ff(d, a, b, c, x[i + 1], 12, -389564586); c = ff(c, d, a, b, x[i + 2], 17, 606105819); b = ff(b, c, d, a, x[i + 3], 22, -1044525330);
        a = ff(a, b, c, d, x[i + 4], 7, -176418897); d = ff(d, a, b, c, x[i + 5], 12, 1200080426); c = ff(c, d, a, b, x[i + 6], 17, -1473231341); b = ff(b, c, d, a, x[i + 7], 22, -45705983);
        a = ff(a, b, c, d, x[i + 8], 7, 1770035416); d = ff(d, a, b, c, x[i + 9], 12, -1958414417); c = ff(c, d, a, b, x[i + 10], 17, -42063); b = ff(b, c, d, a, x[i + 11], 22, -1990404162);
        a = ff(a, b, c, d, x[i + 12], 7, 1804603682); d = ff(d, a, b, c, x[i + 13], 12, -40341101); c = ff(c, d, a, b, x[i + 14], 17, -1502002290); b = ff(b, c, d, a, x[i + 15], 22, 1236535329);
        a = gg(a, b, c, d, x[i + 1], 5, -165796510); d = gg(d, a, b, c, x[i + 6], 9, -1069501632); c = gg(c, d, a, b, x[i + 11], 14, 643717713); b = gg(b, c, d, a, x[i], 20, -373897302);
        a = gg(a, b, c, d, x[i + 5], 5, -701558691); d = gg(d, a, b, c, x[i + 10], 9, 38016083); c = gg(c, d, a, b, x[i + 15], 14, -660478335); b = gg(b, c, d, a, x[i + 4], 20, -405537848);
        a = gg(a, b, c, d, x[i + 9], 5, 568446438); d = gg(d, a, b, c, x[i + 14], 9, -1019803690); c = gg(c, d, a, b, x[i + 3], 14, -187363961); b = gg(b, c, d, a, x[i + 8], 20, 1163531501);
        a = gg(a, b, c, d, x[i + 13], 5, -1444681467); d = gg(d, a, b, c, x[i + 2], 9, -51403784); c = gg(c, d, a, b, x[i + 7], 14, 1735328473); b = gg(b, c, d, a, x[i + 12], 20, -1926607734);
        a = hh(a, b, c, d, x[i + 5], 4, -378558); d = hh(d, a, b, c, x[i + 8], 11, -2022574463); c = hh(c, d, a, b, x[i + 11], 16, 1839030562); b = hh(b, c, d, a, x[i + 14], 23, -35309556);
        a = hh(a, b, c, d, x[i + 1], 4, -1530992060); d = hh(d, a, b, c, x[i + 4], 11, 1272893353); c = hh(c, d, a, b, x[i + 7], 16, -155497632); b = hh(b, c, d, a, x[i + 10], 23, -1094730640);
        a = hh(a, b, c, d, x[i + 13], 4, 681279174); d = hh(d, a, b, c, x[i], 11, -358537222); c = hh(c, d, a, b, x[i + 3], 16, -722521979); b = hh(b, c, d, a, x[i + 6], 23, 76029189);
        a = hh(a, b, c, d, x[i + 9], 4, -640364487); d = hh(d, a, b, c, x[i + 12], 11, -421815835); c = hh(c, d, a, b, x[i + 15], 16, 530742520); b = hh(b, c, d, a, x[i + 2], 23, -995338651);
        a = ii(a, b, c, d, x[i], 6, -198630844); d = ii(d, a, b, c, x[i + 7], 10, 1126891415); c = ii(c, d, a, b, x[i + 14], 15, -1416354905); b = ii(b, c, d, a, x[i + 5], 21, -57434055);
        a = ii(a, b, c, d, x[i + 12], 6, 1700485571); d = ii(d, a, b, c, x[i + 3], 10, -1894986606); c = ii(c, d, a, b, x[i + 10], 15, -1051523); b = ii(b, c, d, a, x[i + 1], 21, -2054922799);
        a = ii(a, b, c, d, x[i + 8], 6, 1873313359); d = ii(d, a, b, c, x[i + 15], 10, -30611744); c = ii(c, d, a, b, x[i + 6], 15, -1560198380); b = ii(b, c, d, a, x[i + 13], 21, 1309151649);
        a = ii(a, b, c, d, x[i + 4], 6, -145523070); d = ii(d, a, b, c, x[i + 11], 10, -1120210379); c = ii(c, d, a, b, x[i + 2], 15, 718787259); b = ii(b, c, d, a, x[i + 9], 21, -343485551);
        a = au(a, oa); b = au(b, ob); c = au(c, oc); d = au(d, od);
    }
    return hex(a) + hex(b) + hex(c) + hex(d);
}

let cachedMixinKey: { key: string; ts: number } | null = null;
const MIXIN_KEY_TTL_MS = 50 * 60 * 1000; // WBI key 每天更换，缓存 50 分钟足够。

async function getMixinKey(): Promise<string | null> {
    if (cachedMixinKey && Date.now() - cachedMixinKey.ts < MIXIN_KEY_TTL_MS) {
        return cachedMixinKey.key;
    }
    try {
        const res = await fetch('https://api.bilibili.com/x/web-interface/nav', { credentials: 'include' });
        const json = await res.json() as { data?: { wbi_img?: { img_url?: string; sub_url?: string } } };
        const img = json?.data?.wbi_img?.img_url;
        const sub = json?.data?.wbi_img?.sub_url;
        if (!img || !sub) return null;
        const imgKey = img.split('/').pop()?.split('.')[0] ?? '';
        const subKey = sub.split('/').pop()?.split('.')[0] ?? '';
        const raw = imgKey + subKey;
        const key = MIXIN_KEY_ENC_TAB.map((i) => raw[i] ?? '').join('').slice(0, 32);
        if (key.length !== 32) return null;
        cachedMixinKey = { key, ts: Date.now() };
        return key;
    } catch {
        return null;
    }
}

/**
 * 给一组参数做 WBI 签名，返回带 wts + w_rid 的查询串（不含 `?`）。
 * 取不到 mixin key（nav 失败）时返回 null，调用方据此放弃签名请求。
 */
export async function wbiSign(params: Record<string, string | number>): Promise<string | null> {
    const mixinKey = await getMixinKey();
    if (!mixinKey) return null;
    const signed: Record<string, string | number> = { ...params, wts: Math.floor(Date.now() / 1000) };
    const sortedKeys = Object.keys(signed).sort();
    const query = sortedKeys.map((k) => `${k}=${encodeURIComponent(signed[k])}`).join('&');
    const wRid = md5(query + mixinKey);
    return `${query}&w_rid=${wRid}`;
}
