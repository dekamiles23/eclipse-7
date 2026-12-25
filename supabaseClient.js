const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = require('./supabaseConnection');
const { createClient } = require('@supabase/supabase-js');
const WebSocket = require('ws');

let client;

function getSupabase() {
  if (!client) client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    realtime: { transport: WebSocket }
  });
  return client;
}

module.exports = { getSupabase };
