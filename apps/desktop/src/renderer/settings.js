// Settings window logic. Talks to the main process only through the
// preload-exposed `snib` API, never touches Node or mail content.
const $ = (id) => document.getElementById(id)

const LABELS = {
  connected: 'Watching your inbox.',
  reconnecting: 'Connecting…',
  error: 'Sign-in failed. Check the address and app password.',
  off: 'Not watching yet.',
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
  if (config.hasPassword) $('password').placeholder = 'saved · leave blank to keep'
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
  $('password').placeholder = 'saved · leave blank to keep'
  button.disabled = false
  button.textContent = 'Save and start watching'
}

$('save').addEventListener('click', save)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !$('save').disabled) void save()
})
$('help-link').addEventListener('click', () => window.snib.openAppPasswords())

init()
