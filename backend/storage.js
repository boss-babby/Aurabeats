/**
 * Supabase Storage abstraction for cover art (S-6).
 * When SUPABASE_URL + SERVICE_ROLE_KEY + BUCKET are set, uploads base64 covers
 * to Storage and returns public URL; otherwise returns original data URI (no-op).
 * Keeps existing rows working without migration of old base64 data.
 */

let supabaseAdmin = null;

async function getClient() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return null;
    if (supabaseAdmin) return supabaseAdmin;
    try {
        const { createClient } = await import('@supabase/supabase-js');
        supabaseAdmin = createClient(url, key);
        return supabaseAdmin;
    } catch {
        console.warn('[Storage] @supabase/supabase-js not installed — install to enable cover storage.');
        return null;
    }
}

export async function uploadCover(fileId, base64DataUri) {
    if (!base64DataUri || !base64DataUri.startsWith('data:')) return base64DataUri;
    const client = await getClient();
    if (!client) return base64DataUri; // no storage configured — keep base64

    const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'covers';
    try {
        const matches = base64DataUri.match(/^data:(.+);base64,(.+)$/);
        if (!matches) return base64DataUri;
        const [, mime, b64] = matches;
        const ext = mime.includes('png') ? 'png' : 'jpg';
        const buffer = Buffer.from(b64, 'base64');
        const path = `${fileId}.${ext}`;
        const { error } = await client.storage.from(bucket).upload(path, buffer, {
            contentType: mime,
            upsert: true,
        });
        if (error) {
            console.warn('[Storage] upload failed:', error.message);
            return base64DataUri;
        }
        const { data } = client.storage.from(bucket).getPublicUrl(path);
        return data.publicUrl;
    } catch (e) {
        console.warn('[Storage] upload error:', e.message);
        return base64DataUri;
    }
}

// Helper to detect if picture is already a Storage URL vs base64
export function isStorageUrl(picture) {
    return typeof picture === 'string' && (picture.startsWith('http://') || picture.startsWith('https://')) && !picture.startsWith('data:');
}
