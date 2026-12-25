'use strict'

const $ = selector => document.querySelector(selector)
const dialog = $('dialog')
const mobile = matchMedia('(max-width: 979px)')
const paths = {
  calendar: 'M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3ZM3 10h18M8 3v4m8-4v4M8 14h.2m4 0h.2m4 0h.2M8 17.5h.2m4 0h.2',
  people: 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM16 3.5a3.7 3.7 0 0 1 0 7.1M17 14a5 5 0 0 1 5 5v2',
  store: 'M4 13v8h16v-8M2 9l2-6h16l2 6a3.33 3.33 0 0 1-6.67 0 3.33 3.33 0 0 1-6.66 0A3.33 3.33 0 0 1 2 9ZM9 21v-6h6v6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2.2Q12 12 12 14M12 17h.1',
  down: 'M6 9l6 6 6-6', prev:'M15 6l-6 6 6 6', next:'M9 6l6 6-6 6',
  plus:'M12 4v16M4 12h16', close:'M5 5l14 14m0-14L5 19', check:'M4 12l5 5L20 6',
  filter:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  spark:'M10 4q1 9 8 9-7 1-8 9-1-8-8-9 7 0 8-9ZM19 2v6m-3-3h6',
  open:'M15 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1M12.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM19 7v6m-3-3h6',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  edit:'M4 16L17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1ZM15 5l4 4'
}

function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
}

function escapeText(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function button(action, label, symbol, style = '', data = '') {
  return `<button type="button" class="${style}" data-action="${action}" ${data}>
    ${symbol ? icon(symbol) : ''}${label}</button>`
}

function iconButton(action, label, symbol, style = '') {
  return button(action, '', symbol, 'icon ' + style, `aria-label="${label}" title="${label}"`)
}

document.querySelectorAll('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.getAttribute('data-icon'))))
const intro = $('#intro')
function skipIntro() { intro.remove() }
intro.addEventListener('animationend', e => { if (e.target === intro) skipIntro() })
window.addEventListener('pointerdown', skipIntro, { once: true })
window.addEventListener('keydown', skipIntro, { once: true })

const today = () => dateKey(new Date())
const storageKey = 'twoplus.v1'
let selected = today()
let filters = {}
let toastTimer

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    if (saved && ['sample', 'own'].includes(saved.active) && [saved.sample, saved.own].every(
      data => Array.isArray(data?.members) && Array.isArray(data?.shifts))) return saved
  } catch {
    warn('We couldn’t open your saved schedule. Check your browser’s storage settings.')
  }
  return { active: 'sample', sample: sampleCafe(weekOf(today())), own: { members: [], shifts: [] } }
}

const state = load()
// Browser previews served over HTTP may not implement randomUUID.
const newId = () => crypto.getRandomValues(new Uint32Array(4)).join('-')
const current = () => state[state.active]
const teamPage = () => location.hash === '#team'

function warn(message) {
  $('#warning').textContent = message
  $('#warning').hidden = false
}

function notify(message) {
  const toast = $('#notice')
  toast.textContent = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.textContent = '' }, 3000)
}

function save(message) {
  let saved = true
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
    $('#warning').hidden = true
  } catch {
    saved = false
    warn('Changes will be lost when you leave. Allow this site to save data in your browser and try again.')
  }
  dialog.close()
  filters = {}
  render()
  notify(saved ? message : 'Changes are only available until you leave this page.')
}

const format = (key, options) => dayAt(key).toLocaleDateString('en-US', options)
const shortDate = key => format(key, { month: 'short', day: 'numeric' })
const dayName = key => format(key, { weekday: 'short' })
const count = (n, label) => n + ' ' + label + (n === 1 ? '' : 's')
const shiftOrder = (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)

function weekLabel(days) {
  const [first, last] = [days[0], days[6]]
  const start = first.slice(0, 4) === last.slice(0, 4) ? shortDate(first) : shortDate(first) + ', ' + first.slice(0, 4)
  const end = first.slice(0, 7) === last.slice(0, 7) ? dayAt(last).getDate() : shortDate(last)
  return `${start} – ${end}, ${last.slice(0, 4)}`
}

function clock(time) {
  const [hour, mins] = time.split(':')
  return (hour % 12 || 12) + (mins === '00' ? '' : ':' + mins) + (hour < 12 ? ' AM' : ' PM')
}

const range = s => clock(s.start) + ' – ' + clock(s.end)

function tone(role) {
  const tones = { barista: 'lavender', server: 'peach', manager: 'mint', kitchen: 'sky' }
  const key = role.toLowerCase()
  if (Object.hasOwn(tones, key)) return tones[key]
  const hash = [...key].reduce((n, c) => n + c.charCodeAt(0), 0)
  return ['lavender','mint','sky','rose','peach','lemon'][hash % 6]
}

function avatar(member) {
  if (member.photo) return `<img class="avatar" alt="" src="assets/${escapeText(member.photo)}.jpg">`
  const initials = member.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('')
  return `<span class="avatar ${tone(member.role)}">${escapeText(initials.toUpperCase())}</span>`
}

function person(member, detail) {
  return `${avatar(member)}<span class="person"><strong>${escapeText(member.name)}</strong>
    <small>${escapeText(detail)}</small></span>`
}

function render() {
  const focused = document.activeElement
  const { members, shifts } = current()
  const team = teamPage()
  const days = weekOf(selected)
  const weekly = shifts.filter(s => days.includes(s.date)).sort(shiftOrder)
  const title = team ? 'Team' : 'Staff schedule'
  document.title = title + ' · TwoPlus'
  $('#heading').textContent = title
  $('#workspace').textContent = state.active === 'sample' ? 'Sample Café' : 'My team'
  document.querySelectorAll('nav a').forEach(link => {
    if (link.getAttribute('href') === (team ? '#team' : '#schedule')) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  })
  const stats = [['people', count(members.length, 'member')]]
  if (team) stats.push(['store', count(new Set(members.map(m => m.role)).size, 'role')])
  else stats.push(['calendar', count(weekly.length, 'shift')], ['clock', count(hours(weekly), 'hour')])
  $('#stats').innerHTML = stats.map(([name, text]) => `<span>${icon(name)}${text}</span>`).join('')
  if (team) renderTeam(members)
  else renderSchedule(members, weekly, days)
  if (focused instanceof HTMLElement && !focused.isConnected) restoreFocus(focused)
}

// Redrawing replaces the button a keyboard user was on, so move to its replacement.
function restoreFocus(old) {
  const same = [...document.querySelectorAll('main button')].find(el =>
    el instanceof HTMLElement && JSON.stringify(el.dataset) === JSON.stringify(old.dataset))
  const target = same ?? $('#toolbar .primary')
  target.focus({ preventScroll: true })
}

function empty(title, detail, action, label) {
  return `<section class="empty"><h2>${title}</h2><p>${detail}</p>
    ${button(action, label, null, 'primary')}</section>`
}

function renderTeam(members) {
  $('#toolbar').innerHTML = `<h2>Team members</h2>${button('member', 'Add member', 'plus', 'primary')}`
  $('#view').innerHTML = members.length ? members.map(m =>
    button('member', person(m, m.role) + icon('edit'), null, 'member plain', `data-id="${m.id}"`)
  ).join('') : empty('No team members yet', 'Add a name and a role to start assigning shifts.', 'member', 'Add member')
}

function renderSchedule(members, weekly, days) {
  const active = Object.values(filters).filter(Boolean).length
  $('#toolbar').innerHTML = `
    <div class="dates">
      <div class="arrows">${iconButton('prev', 'Previous week', 'prev')}${iconButton('next', 'Next week', 'next')}</div>
      <h2 aria-live="polite">${weekLabel(days)}</h2>
      ${button('today', 'Today')}
    </div>
    <div class="actions">
      ${button('filters', 'Filters' + (active ? ' (' + active + ')' : ''), 'filter', active ? 'tinted' : '')}
      ${button('suggest', 'Suggest staff', 'spark', 'tinted')}
      ${button('shift', 'Add shift', 'plus', 'primary')}
    </div>`

  const query = filters.name?.toLowerCase()
  const visible = weekly.filter(s => !filters.role || s.role === filters.role)
  const rows = [null, ...members].filter(m => {
    if (!m) return !query
    if (filters.open || (query && !m.name.toLowerCase().includes(query))) return false
    return !filters.role || m.role === filters.role || visible.some(s => s.memberId === m.id)
  })
  if (!members.length && !weekly.length && !active) {
    $('#view').innerHTML = empty('Plan your first shift', 'Add your team or create an open shift to fill later.', 'member', 'Add member')
    return
  }
  const header = days.map(day => {
    const isToday = day === today()
    const label = `<span>${dayName(day)}</span><b>${dayAt(day).getDate()}</b>`
    if (mobile.matches) return button('day', label, null, 'plain day', `data-date="${day}" aria-pressed="${day === selected}"`)
    return `<th scope="col" class="${isToday ? 'today' : ''}"><div class="day">${label}</div></th>`
  }).join('')
  const body = rows.map(m => {
    const shifts = visible.filter(s => s.memberId === (m?.id ?? ''))
    const name = m ? person(m, hours(shifts) + 'h') :
      `<span class="avatar vacancy">${icon('open')}</span><span class="person"><strong>Open shifts</strong><small>${count(shifts.length, 'shift')}</small></span>`
    const label = button(m ? 'member' : 'suggest', name, null, 'plain row-name', m ? `data-id="${m.id}"` : '')
    const cells = (mobile.matches ? [selected] : days).map(day => {
      const shiftsToday = shifts.filter(s => s.date === day)
      const add = iconButtonForCell(day, m)
      const blocks = shiftsToday.map(s => button('shift',
        `<strong>${range(s)}</strong><span>${escapeText(s.role)}</span>`, null,
        `shift ${tone(s.role)} ${m ? '' : 'unfilled'}`, `data-id="${s.id}"`)).join('')
      return `<td class="${day === today() ? 'today' : ''}">${blocks || add}</td>`
    }).join('')
    return `<tr><th scope="row">${label}</th>${cells}</tr>`
  }).join('')
  const strip = mobile.matches ? `<div class="strip">${header}</div>` : ''
  const head = mobile.matches ? '' : `<thead><tr><th scope="col"><div class="first">
    Team member${iconButton('filters', 'Find a team member', 'search', 'plain')}</div></th>${header}</tr></thead>`
  $('#view').innerHTML = body ? `${strip}<table aria-label="Shifts for ${mobile.matches ? shortDate(selected) : weekLabel(days)}">${head}<tbody>${body}</tbody></table>`
    : empty('No matches', 'Try another name or clear the filters.', 'reset', 'Clear filters')
}

function iconButtonForCell(day, member) {
  const label = member ? 'Add shift for ' + escapeText(member.name) : 'Add open shift'
  return button('shift', '', 'plus', 'slot plain',
    `aria-label="${label} on ${shortDate(day)}" data-date="${day}" data-member="${member?.id ?? ''}"`)
}

function show(title, body) {
  $('#notice').textContent = ''
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2>
    ${iconButton('close', 'Close', 'close', 'plain')}</div>${body}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  dialog.querySelector('input:not(:disabled), select, button:not([data-action="close"])')?.focus({ preventScroll: true })
}

function form(title, fields, submit, onSubmit, extra = '') {
  show(title, `<form>${fields}<p id="error" role="alert"></p>
    <div class="form-actions">${extra}${button('close', 'Cancel')}<button class="primary">${submit}</button></div>
  </form>`)
  dialog.querySelector('form').onsubmit = e => {
    e.preventDefault()
    const values = {}
    for (const [key, value] of new FormData(e.target)) {
      if (typeof value === 'string') values[key] = value.trim()
    }
    const error = onSubmit(values)
    if (error) $('#error').textContent = error
  }
}

function option(value, text, selected) {
  return `<option value="${escapeText(value)}" ${selected === value ? 'selected' : ''}>${escapeText(text)}</option>`
}

function roles() {
  const { members, shifts } = current()
  return [...new Set([...members, ...shifts].map(item => item.role))].sort()
}

function roleField(role) {
  return `<label>Role<input name="role" required maxlength="32" list="roles" value="${escapeText(role)}" placeholder="e.g. Manager"></label>
    <datalist id="roles">${roles().map(r => option(r, r)).join('')}</datalist>`
}

function removeButton(id, type) {
  return id ? button('remove', 'Delete', null, 'plain danger', `data-id="${id}" data-type="${type}"`) : ''
}

function editMember(id) {
  const { members } = current()
  const member = members.find(m => m.id === id)
  form(member ? 'Edit member' : 'Add member',
    `<label>Name<input name="name" required maxlength="60" autocomplete="off" value="${escapeText(member?.name ?? '')}"></label>
    ${roleField(member?.role ?? '')}`, member ? 'Save changes' : 'Add member', values => {
      if (!values.name || !values.role) return 'Enter a name and a role.'
      if (member) Object.assign(member, values)
      else members.push({ id: newId(), ...values })
      save(member ? 'Member updated' : 'Member added')
    }, removeButton(id, 'member'))
}

function editShift({ id, date, member }) {
  const { members, shifts } = current()
  const shift = shifts.find(s => s.id === id)
  const memberId = shift?.memberId ?? member ?? ''
  const role = shift?.role ?? members.find(m => m.id === memberId)?.role ?? filters.role ?? ''
  form(shift ? 'Edit shift' : 'Add shift', `
    <label>Date<input type="date" name="date" required min="1000-01-01" max="9999-12-31" value="${shift?.date ?? date ?? selected}"></label>
    <div class="pair">
      <label>Starts<input name="start" type="time" required value="${shift?.start ?? '09:00'}"></label>
      <label>Ends<input name="end" type="time" required value="${shift?.end ?? '17:00'}"></label>
    </div>
    <label>Team member<select name="memberId">${option('', 'Open shift', memberId)}
      ${members.map(m => option(m.id, m.name, memberId)).join('')}</select></label>
    ${roleField(role)}`, shift ? 'Save changes' : 'Add shift', values => {
      if (!values.role) return 'Enter a role for this shift.'
      if (values.end <= values.start) return 'Choose an end time after the start time on the same day.'
      if (overlaps(shifts, { ...values, id }, values.memberId)) return 'This person already has a shift at that time. Choose another person or time.'
      if (shift) Object.assign(shift, values)
      else shifts.push({ id: newId(), ...values })
      selected = values.date
      save(shift ? 'Shift updated' : 'Shift added')
    }, removeButton(id, 'shift'))
  dialog.querySelector('select').onchange = e => {
    const chosen = members.find(m => m.id === e.target.value)
    if (chosen) dialog.querySelector('[name="role"]').value = chosen.role
  }
}

function confirmRemoval({ id, type }) {
  const data = current()
  const member = type === 'member'
  const name = member ? escapeText(data.members.find(m => m.id === id).name) : 'this shift'
  form('Delete ' + type + '?', `<p>Delete ${name} from the schedule?
    ${member ? 'Their shifts will become open shifts.' : 'You can’t undo this.'}</p>`, 'Delete', () => {
    if (member) {
      data.members = data.members.filter(m => m.id !== id)
      data.shifts.forEach(s => { if (s.memberId === id) s.memberId = '' })
    } else data.shifts = data.shifts.filter(s => s.id !== id)
    save(member ? 'Member deleted' : 'Shift deleted')
  })
  dialog.querySelector('.primary').classList.add('destructive')
  dialog.querySelector('.form-actions [data-action="close"]').focus()
}

function filterSchedule() {
  form('Filter schedule', `<label>Team member<input type="search" name="name" placeholder="Search by name"
      value="${escapeText(filters.name ?? '')}" ${filters.open ? 'disabled' : ''}></label>
    <label>Role<select name="role">${option('', 'All roles')}
      ${roles().map(r => option(r, r, filters.role)).join('')}</select></label>
    <label class="checkbox"><input type="checkbox" name="open" ${filters.open ? 'checked' : ''}>Only open shifts</label>`,
    'Apply filters', values => {
      filters = values
      dialog.close()
      render()
    }, button('reset', 'Reset', null, 'plain'))
  dialog.querySelector('[name="open"]').onchange = e => {
    dialog.querySelector('[name="name"]').disabled = e.target.checked
  }
}

function suggestions() {
  const { members, shifts } = current()
  const days = weekOf(selected)
  const open = shifts.filter(s => days.includes(s.date) && !s.memberId).sort(shiftOrder)
  if (!open.length) {
    show('Suggest staff', empty('No open shifts this week', 'Add an open shift to see who could cover it.', 'shift', 'Add shift'))
    return
  }
  show('Suggest staff', `<p>For each open shift this week, we suggest someone with the same role, no overlapping shifts and the fewest scheduled hours.</p>`
    + open.map(s => {
      const match = suggest(members, shifts, s)[0]
      const details = `${dayName(s.date)}, ${shortDate(s.date)} · ${range(s)}`
      const action = match
        ? person(match.member, count(match.hours, 'hour') + ' this week') +
          button('assign', 'Assign', null, 'tinted', `data-id="${s.id}" data-member="${match.member.id}"`)
        : `<small>No one with this role is free at this time.</small>` +
          button('shift', 'Edit shift', null, '', `data-id="${s.id}"`)
      return `<section class="suggestion"><strong>${escapeText(s.role)}</strong><small>${details}</small>
        <div>${action}</div></section>`
    }).join(''))
}

function workspace() {
  const choice = (key, text, symbol) => button('switch', text + (state.active === key ? icon('check') : ''),
    symbol, 'choice' + (state.active === key ? ' tinted' : ''), `data-key="${key}"`)
  show('Choose a workspace', `<p>Use the sample café to try the schedule. Keep your own shifts in My team. Changes are saved in this browser.</p>
    ${choice('sample', 'Sample Café', 'store')}${choice('own', 'My team', 'people')}`)
}

function help() {
  show('Using TwoPlus', `<h3>Set up your team</h3><p>Choose My team from the workspace menu, then open Team to add people and their roles.</p>
    <h3>Plan a week</h3><p>Select an empty space to add a shift. Select an existing shift to edit or delete it. Shifts start and end on the same day.</p>
    <h3>Fill an open shift</h3><p>Leave the shift open and choose Suggest staff. Review the match before you assign it.</p>
    <h3>Where changes are saved</h3><p>Your schedules stay in this browser on this device. Clearing site data removes them.</p>
    ${button('workspace', 'Choose workspace', 'store', 'tinted')}`)
}

const actions = {
  close: () => dialog.close(), filters: filterSchedule, shift: editShift, member: data => editMember(data.id),
  suggest: suggestions, remove: confirmRemoval, help, workspace,
  reset() { filters = {}; dialog.close(); render() },
  prev() { changeDate(dateKey(dayAt(selected, -7))) },
  next() { changeDate(dateKey(dayAt(selected, 7))) },
  today() { changeDate(today()) },
  day(data) { changeDate(data.date) },
  switch(data) {
    state.active = data.key
    selected = today()
    save(state.active === 'sample' ? 'Sample café selected' : 'My team selected')
  },
  assign(data) {
    const shift = current().shifts.find(s => s.id === data.id)
    shift.memberId = data.member
    selected = shift.date
    save('Shift assigned')
  }
}

function changeDate(key) {
  selected = key
  render()
}

document.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return
  const target = event.target.closest('button[data-action]')
  if (!(target instanceof HTMLButtonElement)) return
  const { action } = target.dataset
  actions[action](target.dataset)
  if (['prev', 'next', 'today', 'day'].includes(action)) {
    const selector = action === 'day' ? '[aria-pressed="true"]' : `[data-action="${action}"]`
    $(selector).focus({ preventScroll: true })
  }
})
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return
  const { top, bottom, left, right } = dialog.getBoundingClientRect()
  if (event.clientY < top || event.clientY > bottom || event.clientX < left || event.clientX > right) dialog.close()
})
window.addEventListener('hashchange', () => {
  $('#notice').textContent = ''
  dialog.close()
  filters = {}
  render()
  window.scrollTo(0, 0)
})
mobile.addEventListener('change', render)
render()
