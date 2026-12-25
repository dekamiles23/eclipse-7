// Configuração pública do projeto Supabase do Eclipse-7.
const SUPABASE_URL = 'https://daayftcueslmssaeloti.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_hd32eKLoLI_dw92zoFPcBg_Xe4pA0Yg';

async function checkSupabaseConnection(fetchImpl = globalThis.fetch) {
  try {
    const response = await fetchImpl(`${SUPABASE_URL}/rest/v1/profiles?select=id&limit=0`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) return { ok: false, error: `Supabase respondeu com HTTP ${response.status}.` };
    return { ok: true };
  } catch (_) {
    return { ok: false, error: 'Não foi possível conectar ao Supabase.' };
  }
}

module.exports = { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, checkSupabaseConnection };
