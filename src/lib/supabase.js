import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY

const TAB_ID_KEY = 'ecocanje.supabase.tab-id'
const TAB_ACTIVE_KEY = 'ecocanje.supabase.tab-active'
const CLIENT_CACHE_KEY = '__ecocanjeSupabaseClient'

function getTabId() {
  const cached = globalThis[CLIENT_CACHE_KEY]
  if (cached?.tabId) return cached.tabId

  let tabId = window.sessionStorage.getItem(TAB_ID_KEY)
  const previousDocumentWasActive =
    window.sessionStorage.getItem(TAB_ACTIVE_KEY) === 'true'

  // A duplicated tab can inherit a snapshot of sessionStorage. Its copied
  // active marker is still true, while a reload marks the old document inactive
  // through pagehide and can safely retain the same tab ID.
  if (!tabId || previousDocumentWasActive) {
    tabId = globalThis.crypto.randomUUID()
  }

  window.sessionStorage.setItem(TAB_ID_KEY, tabId)
  window.sessionStorage.setItem(TAB_ACTIVE_KEY, 'true')

  window.addEventListener('pageshow', () => {
    window.sessionStorage.setItem(TAB_ACTIVE_KEY, 'true')
  })

  window.addEventListener('pagehide', () => {
    if (window.sessionStorage.getItem(TAB_ID_KEY) === tabId) {
      window.sessionStorage.setItem(TAB_ACTIVE_KEY, 'false')
    }
  }, { once: true })

  return tabId
}

const existingClient = globalThis[CLIENT_CACHE_KEY]?.client

export const supabase = existingClient ?? (() => {
  const tabId = getTabId()
  const client = createClient(supabaseUrl, supabaseKey, {
    auth: {
      storage: window.sessionStorage,
      storageKey: `ecocanje-auth-${tabId}`,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })

  // Reuse the instance if Vite re-evaluates this module during HMR.
  globalThis[CLIENT_CACHE_KEY] = { tabId, client }
  return client
})()
