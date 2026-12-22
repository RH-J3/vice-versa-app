//! vvcore: native byte scanner for Save Garage's jsonedit (skip and children), called through ctypes.
//! It follows jsonedit.py's grammar exactly on input it accepts; anything unusual returns FALLBACK so Python's own
//! code runs and gives its own answer or error. No allocation, no panics on any input.
use std::slice;

const FALLBACK: i64 = -2;

#[inline]
fn ws(t: &[u8], mut i: usize) -> usize {
    while i < t.len() && matches!(t[i], b' ' | b'\t' | b'\r' | b'\n') {
        i += 1;
    }
    i
}

// _STR = rb'"(?:[^"\\]|\\.)*"' ; '.' never matches '\n' in Python's default mode
#[inline]
fn string_end(t: &[u8], i: usize) -> Option<usize> {
    if t.get(i) != Some(&b'"') {
        return None;
    }
    let mut j = i + 1;
    while j < t.len() {
        match t[j] {
            b'"' => return Some(j + 1),
            b'\\' => {
                if j + 1 >= t.len() || t[j + 1] == b'\n' {
                    return None;
                }
                j += 2;
            }
            _ => j += 1,
        }
    }
    None
}

// _NUM = rb'-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?' (prefix match, as re.match does)
fn number_end(t: &[u8], i: usize) -> Option<usize> {
    let mut j = i;
    if t.get(j) == Some(&b'-') {
        j += 1;
    }
    match t.get(j) {
        Some(b'0') => j += 1,
        Some(c) if c.is_ascii_digit() => {
            while j < t.len() && t[j].is_ascii_digit() {
                j += 1;
            }
        }
        _ => return None,
    }
    if t.get(j) == Some(&b'.') && t.get(j + 1).map_or(false, |c| c.is_ascii_digit()) {
        j += 1;
        while j < t.len() && t[j].is_ascii_digit() {
            j += 1;
        }
    }
    if matches!(t.get(j), Some(b'e') | Some(b'E')) {
        let mut k = j + 1;
        if matches!(t.get(k), Some(b'+') | Some(b'-')) {
            k += 1;
        }
        if t.get(k).map_or(false, |c| c.is_ascii_digit()) {
            while k < t.len() && t[k].is_ascii_digit() {
                k += 1;
            }
            j = k;
        }
    }
    Some(j)
}

fn literal_end(t: &[u8], i: usize) -> Option<usize> {
    for lit in [&b"true"[..], &b"false"[..], &b"null"[..]] {
        if t.len() >= i + lit.len() && &t[i..i + lit.len()] == lit {
            return Some(i + lit.len());
        }
    }
    None
}

/// End of the value at i (leading whitespace allowed), or None for anything Python should judge itself.
/// Iterative, so deep nesting can't overflow the stack.
fn skip(t: &[u8], i: usize) -> Option<usize> {
    let mut stack: Vec<u8> = Vec::new(); // b'{' or b'['
    let mut i = ws(t, i);
    loop {
        // at the start of a value
        match t.get(i)? {
            b'"' => i = string_end(t, i)?,
            b'{' | b'[' => {
                let c = t[i];
                let close = if c == b'{' { b'}' } else { b']' };
                i = ws(t, i + 1);
                if t.get(i) == Some(&close) {
                    i += 1;
                } else {
                    stack.push(c);
                    if c == b'{' {
                        i = ws(t, i);
                        i = string_end(t, i)?;
                        i = ws(t, i);
                        if t.get(i) != Some(&b':') {
                            return None;
                        }
                        i += 1;
                    }
                    i = ws(t, i);
                    continue;
                }
            }
            _ => i = number_end(t, i).or_else(|| literal_end(t, i))?,
        }
        // after a value: close containers or move to the next member
        loop {
            let Some(&c) = stack.last() else { return Some(i) };
            let close = if c == b'{' { b'}' } else { b']' };
            i = ws(t, i);
            match t.get(i)? {
                b',' => {
                    i += 1;
                    if c == b'{' {
                        i = ws(t, i);
                        i = string_end(t, i)?;
                        i = ws(t, i);
                        if t.get(i) != Some(&b':') {
                            return None;
                        }
                        i += 1;
                    }
                    i = ws(t, i);
                    break;
                }
                x if *x == close => {
                    stack.pop();
                    i += 1;
                }
                _ => return None,
            }
        }
    }
}

#[no_mangle]
pub unsafe extern "C" fn vv_skip(p: *const u8, n: usize, i: usize) -> i64 {
    if p.is_null() || i > n {
        return FALLBACK;
    }
    let t = slice::from_raw_parts(p, n);
    match skip(t, i) {
        Some(e) => e as i64,
        None => FALLBACK,
    }
}

/// Members of the container at i: writes (key_start, key_end, value_start, value_end) per member into out
/// (key_start = key_end = -1 for an array item). Returns the count, FALLBACK, or -3 when out is too small.
#[no_mangle]
pub unsafe extern "C" fn vv_children(p: *const u8, n: usize, i: usize, out: *mut i64, cap: usize) -> i64 {
    if p.is_null() || out.is_null() || i > n {
        return FALLBACK;
    }
    let t = slice::from_raw_parts(p, n);
    let out = slice::from_raw_parts_mut(out, cap * 4);
    let mut i = ws(t, i);
    let c = match t.get(i) {
        Some(&c) if c == b'{' || c == b'[' => c,
        _ => return FALLBACK, // Python raises not_a_container
    };
    let close = if c == b'{' { b'}' } else { b']' };
    i = ws(t, i + 1);
    let mut k = 0usize;
    if t.get(i) == Some(&close) {
        return 0;
    }
    loop {
        let (ks, ke);
        if c == b'{' {
            let s = ws(t, i);
            let Some(e) = string_end(t, s) else { return FALLBACK };
            ks = (s + 1) as i64;
            ke = (e - 1) as i64;
            i = ws(t, e) + 1; // Python skips one byte (the colon) without checking it
            if i > t.len() {
                return FALLBACK;
            }
        } else {
            ks = -1;
            ke = -1;
        }
        let start = ws(t, i);
        let Some(end) = skip(t, start) else { return FALLBACK };
        if k >= cap {
            return -3;
        }
        out[4 * k..4 * k + 4].copy_from_slice(&[ks, ke, start as i64, end as i64]);
        k += 1;
        i = ws(t, end);
        match t.get(i) {
            Some(b',') => i += 1,
            Some(&x) if x == close => return k as i64,
            _ => return FALLBACK,
        }
    }
}

// ---------------------------------------------------------------- the save container (xboxsave.py)
// The ASAV container's integrity trailer is SHA-256 resumed from two fixed mid-states, which hashlib can't do, and its
// body is a raw LZ4 block; xboxsave.py does both in plain Python (about a second per save, each way). These are the
// same three steps, byte for byte. A block that doesn't add up returns FALLBACK, so Python gives its own error.

const K256: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

/// SHA-256's compression function over every 64-byte block of p[..n] (n a multiple of 64), from st[0..8], in place.
#[no_mangle]
pub extern "C" fn vv_sha256_blocks(st: *mut u32, p: *const u8, n: usize) -> i64 {
    if st.is_null() || (n > 0 && p.is_null()) || n % 64 != 0 {
        return FALLBACK;
    }
    let s = unsafe { slice::from_raw_parts_mut(st, 8) };
    let data = if n == 0 { &[][..] } else { unsafe { slice::from_raw_parts(p, n) } };
    let mut w = [0u32; 64];
    for blk in data.chunks_exact(64) {
        for i in 0..16 {
            w[i] = u32::from_be_bytes([blk[4 * i], blk[4 * i + 1], blk[4 * i + 2], blk[4 * i + 3]]);
        }
        for i in 16..64 {
            let (x, y) = (w[i - 15], w[i - 2]);
            let s0 = x.rotate_right(7) ^ x.rotate_right(18) ^ (x >> 3);
            let s1 = y.rotate_right(17) ^ y.rotate_right(19) ^ (y >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let (mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h) = (s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]);
        for i in 0..64 {
            let t1 = h
                .wrapping_add(e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25))
                .wrapping_add(g ^ (e & (f ^ g)))
                .wrapping_add(K256[i])
                .wrapping_add(w[i]);
            let t2 = (a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22)).wrapping_add((a & b) | (c & (a | b)));
            h = g;
            g = f;
            f = e;
            e = d.wrapping_add(t1);
            d = c;
            c = b;
            b = a;
            a = t1.wrapping_add(t2);
        }
        for (x, v) in s.iter_mut().zip([a, b, c, d, e, f, g, h]) {
            *x = x.wrapping_add(v);
        }
    }
    0
}

/// A raw LZ4 block p[..n] unpacked into out[..cap] (cap = the limit). Returns the length, or FALLBACK when the block
/// is damaged or would pass the limit (Python then says why).
#[no_mangle]
pub extern "C" fn vv_lz4_decompress(p: *const u8, n: usize, out: *mut u8, cap: usize) -> i64 {
    if (n > 0 && p.is_null()) || (cap > 0 && out.is_null()) {
        return FALLBACK;
    }
    let src = if n == 0 { &[][..] } else { unsafe { slice::from_raw_parts(p, n) } };
    let dst = if cap == 0 { &mut [][..] } else { unsafe { slice::from_raw_parts_mut(out, cap) } };
    let (mut i, mut o) = (0usize, 0usize);
    while i < n {
        let t = src[i];
        i += 1;
        let mut lit = (t >> 4) as usize;
        if lit == 15 {
            loop {
                let Some(&b) = src.get(i) else { return FALLBACK };
                i += 1;
                lit += b as usize;
                if b != 255 {
                    break;
                }
            }
        }
        if i + lit > n || o + lit > cap {
            return FALLBACK;
        }
        dst[o..o + lit].copy_from_slice(&src[i..i + lit]);
        o += lit;
        i += lit;
        if i == n {
            break;
        }
        if i + 2 > n {
            return FALLBACK;
        }
        let off = src[i] as usize | (src[i + 1] as usize) << 8;
        i += 2;
        let mut m = (t & 15) as usize;
        if m == 15 {
            loop {
                let Some(&b) = src.get(i) else { return FALLBACK };
                i += 1;
                m += b as usize;
                if b != 255 {
                    break;
                }
            }
        }
        m += 4;
        if off == 0 || off > o || o + m > cap {
            return FALLBACK;
        }
        let start = o - off;
        if off >= m {
            dst.copy_within(start..start + m, o);
        } else {
            for k in 0..m {
                dst[o + k] = dst[start + k];
            }
        }
        o += m;
    }
    o as i64
}

fn lz4_len(out: &mut [u8], o: &mut usize, mut v: usize) -> bool {
    while v >= 255 {
        if *o >= out.len() {
            return false;
        }
        out[*o] = 255;
        *o += 1;
        v -= 255;
    }
    if *o >= out.len() {
        return false;
    }
    out[*o] = v as u8;
    *o += 1;
    true
}

/// xboxsave.lz4_compress, the same greedy block byte for byte (its table keeps the last position of each 4-byte key).
/// Returns the length, or -3 when out is too small.
#[no_mangle]
pub extern "C" fn vv_lz4_compress(p: *const u8, n: usize, out: *mut u8, cap: usize) -> i64 {
    if (n > 0 && p.is_null()) || (cap > 0 && out.is_null()) {
        return FALLBACK;
    }
    let src = if n == 0 { &[][..] } else { unsafe { slice::from_raw_parts(p, n) } };
    let dst = if cap == 0 { &mut [][..] } else { unsafe { slice::from_raw_parts_mut(out, cap) } };
    let key = |q: usize| u32::from_le_bytes([src[q], src[q + 1], src[q + 2], src[q + 3]]);
    let mut table: std::collections::HashMap<u32, usize> = std::collections::HashMap::with_capacity(n / 4 + 16);
    let (mut anchor, mut q, mut o) = (0usize, 0usize, 0usize);
    let last_match = n as i64 - 12;
    let end_match = n as i64 - 5;
    macro_rules! put {
        ($b:expr) => {{
            if o >= cap {
                return -3;
            }
            dst[o] = $b;
            o += 1;
        }};
    }
    macro_rules! put_slice {
        ($s:expr) => {{
            let s: &[u8] = $s;
            if o + s.len() > cap {
                return -3;
            }
            dst[o..o + s.len()].copy_from_slice(s);
            o += s.len();
        }};
    }
    while (q as i64) < last_match {
        let k = key(q);
        let c = table.insert(k, q);
        let c = match c {
            Some(c) if q - c <= 65535 => c,
            _ => {
                q += 1;
                continue;
            }
        };
        let capm = (end_match - q as i64) as usize;
        let mut ml = 4usize;
        while ml < capm && src[c + ml] == src[q + ml] {
            ml += 1;
        }
        let lit = q - anchor;
        put!(((lit.min(15) as u8) << 4) | ((ml - 4).min(15) as u8));
        if lit >= 15 && !lz4_len(dst, &mut o, lit - 15) {
            return -3;
        }
        put_slice!(&src[anchor..q]);
        put_slice!(&((q - c) as u16).to_le_bytes());
        if ml - 4 >= 15 && !lz4_len(dst, &mut o, ml - 19) {
            return -3;
        }
        q += ml;
        anchor = q;
        if (q as i64 - 2) < last_match {
            table.insert(key(q - 2), q - 2);
        }
    }
    let lit = n - anchor;
    put!((lit.min(15) as u8) << 4);
    if lit >= 15 && !lz4_len(dst, &mut o, lit - 15) {
        return -3;
    }
    put_slice!(&src[anchor..]);
    o as i64
}

// ---------------------------------------------------------------- featurelib.value_end
// Save Garage's other scanner (featurelib.py, used by Items, Weapons, social posts, contacts): just past the JSON value
// at i, by its own looser rules (brackets counted, strings skipped, a plain value runs to the next , } or ]). Anything
// it would raise on returns FALLBACK, so Python raises it.

fn fl_string_end(t: &[u8], i: usize) -> Option<usize> {
    let start = i + 1;
    let mut j = start;
    loop {
        j += t.get(j..)?.iter().position(|&c| c == b'"')?;
        let mut k = j;
        while k > start && t[k - 1] == b'\\' {
            k -= 1;
        }
        if (j - k) % 2 == 0 {
            return Some(j + 1);
        }
        j += 1;
    }
}

/// The end of a string the way featurelib's regex reads it ("[^"\\]*(?:\\.[^"\\]*)*"), or None when it never ends.
fn fl_regex_string_end(t: &[u8], i: usize) -> Option<usize> {
    let mut j = i + 1;
    while j < t.len() {
        match t[j] {
            b'"' => return Some(j + 1),
            b'\\' => {
                if j + 1 >= t.len() {
                    return None;
                }
                j += 2;
            }
            _ => j += 1,
        }
    }
    None
}

fn fl_value_end(t: &[u8], i: usize) -> Option<usize> {
    let n = t.len();
    let c = *t.get(i)?;
    if c == b'"' {
        return fl_string_end(t, i);
    }
    if c == b'{' || c == b'[' {
        let mut depth = 0i64;
        let mut j = i;
        while j < n {
            match t[j] {
                b'"' => j = fl_regex_string_end(t, j)?,
                b'{' | b'[' => {
                    depth += 1;
                    j += 1;
                }
                b'}' | b']' => {
                    depth -= 1;
                    j += 1;
                    if depth == 0 {
                        return Some(j);
                    }
                }
                _ => j += 1,
            }
        }
        return None;
    }
    let mut j = i;
    while j < n && !matches!(t[j], b',' | b'}' | b']') {
        j += 1;
    }
    if j == n || j == i {
        None
    } else {
        Some(j)
    }
}

#[no_mangle]
pub unsafe extern "C" fn vv_value_end(p: *const u8, n: usize, i: usize) -> i64 {
    if p.is_null() || i >= n {
        return FALLBACK;
    }
    fl_value_end(slice::from_raw_parts(p, n), i).map_or(FALLBACK, |e| e as i64)
}

/// featurelib.members (the object at i) and featurelib.elements (the array at i) in one walk: writes
/// (key_start, key_end, value_start, value_end) per member into out, with -1 for an array's keys. Returns the count,
/// FALLBACK for anything Python would raise on, or -3 when out is too small.
#[no_mangle]
pub unsafe extern "C" fn vv_fl_items(p: *const u8, n: usize, i: usize, out: *mut i64, cap: usize) -> i64 {
    if p.is_null() || out.is_null() || i >= n {
        return FALLBACK;
    }
    let t = slice::from_raw_parts(p, n);
    let out = slice::from_raw_parts_mut(out, cap * 4);
    let obj = match t[i] {
        b'{' => true,
        b'[' => false,
        _ => return FALLBACK,
    };
    let close = if obj { b'}' } else { b']' };
    let mut i = i + 1;
    if t.get(i) == Some(&close) {
        return 0;
    }
    let mut k = 0usize;
    loop {
        let (mut ks, mut ke) = (-1i64, -1i64);
        if obj {
            if t.get(i) != Some(&b'"') {
                return FALLBACK;
            }
            let Some(e) = fl_string_end(t, i) else { return FALLBACK };
            if t.get(e) != Some(&b':') {
                return FALLBACK;
            }
            ks = (i + 1) as i64;
            ke = (e - 1) as i64;
            i = e + 1;
        }
        let Some(e) = fl_value_end(t, i) else { return FALLBACK };
        if k >= cap {
            return -3;
        }
        out[4 * k..4 * k + 4].copy_from_slice(&[ks, ke, i as i64, e as i64]);
        k += 1;
        match t.get(e) {
            Some(b',') => i = e + 1,
            Some(c) if *c == close => return k as i64,
            _ => return FALLBACK,
        }
    }
}

// ---------------------------------------------------------------- money.joaat
/// The game's name hash (Jenkins one at a time) over the name's UTF-8 bytes, as money.joaat gives it.
#[no_mangle]
pub unsafe extern "C" fn vv_joaat(p: *const u8, n: usize) -> u32 {
    if p.is_null() {
        return 0;
    }
    let mut h = 0u32;
    for &c in slice::from_raw_parts(p, n) {
        h = h.wrapping_add(c as u32);
        h = h.wrapping_add(h << 10);
        h ^= h >> 6;
    }
    h = h.wrapping_add(h << 3);
    h ^= h >> 11;
    h.wrapping_add(h << 15)
}

// ---------------------------------------------------------------- extras_encnames: guessing a script's name from its hash
fn step(mut h: u32, s: &[u8]) -> u32 {
    for &c in s {
        h = h.wrapping_add(c as u32);
        h = h.wrapping_add(h << 10);
        h ^= h >> 6;
    }
    h
}

fn fin(mut h: u32) -> u32 {
    h = h.wrapping_add(h << 3);
    h ^= h >> 11;
    h.wrapping_add(h << 15)
}

/// Hashes every one and two word name of the space separated words, and every three word name of the first `core` of
/// them, against the `m` hashes in want (sorted). out gets three word numbers per hash, for the first name that hits it
/// (-1 where there is no word). Returns the number of words, or FALLBACK.
#[no_mangle]
pub unsafe extern "C" fn vv_guess(p: *const u8, n: usize, core: usize, want: *const u32, m: usize, out: *mut i32) -> i64 {
    if p.is_null() || want.is_null() || out.is_null() {
        return FALLBACK;
    }
    let words: Vec<&[u8]> = slice::from_raw_parts(p, n).split(|&c| c == b' ').collect();
    let want = slice::from_raw_parts(want, m);
    let out = slice::from_raw_parts_mut(out, m * 3);
    if core > words.len() || words.len() > i32::MAX as usize {
        return FALLBACK;
    }
    out.fill(-1);
    // most names miss: one bit per low 16 bits of a wanted hash answers that before the search
    let mut near = vec![0u64; 1024];
    for h in want {
        near[(h & 0xffff) as usize >> 6] |= 1 << (h & 63);
    }
    let mut hit = |h: u32, at: [i32; 3]| {
        if near[(h & 0xffff) as usize >> 6] >> (h & 63) & 1 == 1 {
            if let Ok(k) = want.binary_search(&h) {
                if out[3 * k] < 0 {
                    out[3 * k..3 * k + 3].copy_from_slice(&at);
                }
            }
        }
    };
    for (a, wa) in words.iter().enumerate() {
        let ha = step(0, wa);
        hit(fin(ha), [a as i32, -1, -1]);
        for (b, wb) in words.iter().enumerate() {
            let hb = step(ha, wb);
            hit(fin(hb), [a as i32, b as i32, -1]);
            if a < core && b < core {
                for (c, wc) in words[..core].iter().enumerate() {
                    hit(fin(step(hb, wc)), [a as i32, b as i32, c as i32]);
                }
            }
        }
    }
    words.len() as i64
}
