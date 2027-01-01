// Settings window logic. Talks to the main process only through the
// preload-exposed `snib` API, never touches Node or mail content.
const $ = (id) => document.getElementById(id)

const LABELS = {
  connected: 'Connected',
  reconnecting: 'Connecting…',
  error: 'Couldn’t sign in. Check your email and app password.',
  off: 'Not connected',
}

function showStatus(status) {
  document.body.dataset.status = status
  $('status-label').textContent = LABELS[status] ?? status
}

async function init() {
  const config = await window.snib.getConfig()
  $('address').value = config.address
  $('host').value = config.host
  $('mailbox').value = config.mailbox
  if (config.hasPassword) $('password').placeholder = 'Password saved. Leave blank to keep it.'
  showStatus(config.status)
  window.snib.onStatus(showStatus)
}

async function save() {
  const button = $('save')
  button.disabled = true
  button.textContent = 'Connecting…'
  showStatus('reconnecting')
  await window.snib.saveConfig({
    address: $('address').value,
    password: $('password').value,
    host: $('host').value,
    mailbox: $('mailbox').value,
  })
  $('password').value = ''
  $('password').placeholder = 'Password saved. Leave blank to keep it.'
  button.disabled = false
  button.textContent = 'Save and connect'
}

$('save').addEventListener('click', save)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !$('save').disabled) void save()
})
$('help-link').addEventListener('click', () => window.snib.openAppPasswords())

init()
