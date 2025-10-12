// API calls
var apiUrl = 'https://api.grodelos.id'
var apiPort = ''
var apiEndpoint = '/api/json/sync'
var apiEndpointKhusus = '/api/json/sync/ignore'

// Helper untuk membangun URL API
function buildApiUrl(type) {
  // Jika apiPort kosong, jangan pakai port
  const portPart = apiPort && apiPort !== '' ? `:${apiPort}` : ''
  return `${apiUrl}${portPart}${apiEndpoint}?type=${type}`
}
function buildApiUrlKhusus() {
  const portPart = apiPort && apiPort !== '' ? `:${apiPort}` : ''
  return `${apiUrl}${portPart}${apiEndpointKhusus}`
}

export async function fetchPlayers() {
  const res = await fetch(buildApiUrl('player'))
  const json = await res.json()
  return json.data && json.data.player
}

export function fetchAdmins() {
  return Promise.resolve(admins)
}
export function fetchProgresses() {
  return Promise.resolve(progresses)
}
export function fetchHistories() {
  return Promise.resolve(histories)
}

export async function fetchLevels() {
  const res = await fetch(buildApiUrl('level'))
  const json = await res.json()
  return json.data && json.data.level ? json.data.level : []
}

export async function fetchProgressMain() {
  const res = await fetch(buildApiUrl('progress_main'))
  const json = await res.json()
  return json.data && json.data.progress_main ? json.data.progress_main : []
}

export async function fetchProgress() {
  const res = await fetch(buildApiUrl('progress'))
  const json = await res.json()
  return json.data && json.data.progress ? json.data.progress : []
}

export async function fetchMain() {
  const res = await fetch(buildApiUrl('main'))
  const json = await res.json()
  return json.data && json.data.main ? json.data.main : []
}

export async function fetchKesalahanPlay() {
  const res = await fetch(buildApiUrl('kesalahan_play'))
  const json = await res.json()
  return json.data && json.data.kesalahan_play ? json.data.kesalahan_play : []
}

export async function fetchLogin() {
  const res = await fetch(buildApiUrl('login'))
  const json = await res.json()
  return json.data && json.data.login ? json.data.login : []
}

// Untuk refresh data khusus
export async function syncIgnore() {
  const res = await fetch(buildApiUrlKhusus())
  return res.ok
}
