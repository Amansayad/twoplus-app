// Use local calendar days. Adding a day in milliseconds breaks across clock changes.
function dateKey(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-')
}

function dayAt(key, offset = 0) {
  const date = new Date(key + 'T12:00')
  date.setDate(date.getDate() + offset)
  return date
}

function weekOf(key) {
  const start = (dayAt(key).getDay() + 6) % 7
  return Array.from({ length: 7 }, (_, index) => dateKey(dayAt(key, index - start)))
}

function minutes(time) {
  const [hours, mins] = time.split(':').map(Number)
  return hours * 60 + mins
}

function hours(shifts) {
  const total = shifts.reduce((sum, s) => sum + minutes(s.end) - minutes(s.start), 0)
  return Number((total / 60).toFixed(2))
}

function overlaps(shifts, shift, memberId) {
  return memberId && shifts.some(s => s.id !== shift.id && s.memberId === memberId &&
    s.date === shift.date && s.start < shift.end && shift.start < s.end)
}

function suggest(members, shifts, shift) {
  const week = weekOf(shift.date)
  return members
    .filter(m => m.role.toLowerCase() === shift.role.toLowerCase() && !overlaps(shifts, shift, m.id))
    .map(member => ({
      member,
      hours: hours(shifts.filter(s => s.memberId === member.id && week.includes(s.date)))
    }))
    .sort((a, b) => a.hours - b.hours)
}

function sampleCafe(days) {
  const members = [
    ['Olivia Bennett', 'Barista', '1494790108377-be9c29b29330'],
    ['Ethan Patel', 'Manager', '1500648767791-00dcc994a43e'],
    ['Mia Chen', 'Server', '1534528741775-53994a69daeb'],
    ['Noah Davis', 'Kitchen', '1506794778202-cad84cf45f1d'],
    ['Amara Lewis', 'Barista', '1531123897727-8f129e1688ce'],
    ['Daniel Kim', 'Server', '1507003211169-0a1dd7228f2d']
  ].map(([name, role, photo], i) => ({ id: String(i + 1), name, role, photo }))

  const shifts = []
  function add(memberId, role, day, start, duration) {
    const time = hour => String(hour).padStart(2, '0') + ':00'
    shifts.push({ id: String(shifts.length), memberId, role, date: days[day],
      start: time(start), end: time(start + duration) })
  }
  add('', 'Barista', 1, 8, 6)
  add('', 'Server', 3, 12, 6)
  add('', 'Kitchen', 5, 9, 6)
  const roster = [
    [7, 0, 7, 8, 0, 8, 8],
    [9, 9, 0, 9, 9, 10, 0],
    [0, 10, 11, 0, 11, 12, 0],
    [8, 8, 8, 0, 8, 0, 9],
    [0, 14, 14, 0, 7, 0, 14],
    [12, 0, 0, 0, 10, 10, 10]
  ]
  members.forEach(({ id, role }, index) => {
    roster[index].forEach((start, day) => {
      if (start) add(id, role, day, start, index === 1 ? 8 : 6)
    })
  })
  return { members, shifts }
}
