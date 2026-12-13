(function () {
  const root = document.getElementById('deadline-calendar-app');
  if (!root) return;

  const grid = document.getElementById('calendar-grid');
  const label = document.getElementById('calendar-month-label');
  const prevBtn = document.getElementById('cal-prev');
  const nextBtn = document.getElementById('cal-next');
  const todayBtn = document.getElementById('cal-today');
  const dayPanel = document.getElementById('calendar-day-panel');

  let deadlines = [];
  try {
    const dataEl = document.getElementById('deadlines-data');
    deadlines = JSON.parse(dataEl ? dataEl.textContent : '[]');
  } catch (_) {
    deadlines = [];
  }

  const initialMonth = root.dataset.initialMonth || new Date().toISOString().slice(0, 7);
  const [initY, initM] = initialMonth.split('-').map(Number);
  let currentYear = initY || new Date().getFullYear();
  let currentMonth = (initM ? initM - 1 : new Date().getMonth());

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const byDate = {};
  deadlines.forEach((d) => {
    if (!byDate[d.due_date]) byDate[d.due_date] = [];
    byDate[d.due_date].push(d);
  });

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function showDayDetails(isoDate) {
    if (!dayPanel) return;
    const list = byDate[isoDate] || [];
    if (!list.length) {
      dayPanel.innerHTML = `<p class="text-sm text-slate-500">No regulatory deadlines scheduled on <strong>${isoDate}</strong>.</p>`;
      return;
    }
    const itemsHtml = list
      .map((item) => {
        const badge =
          item.status === 'Completed'
            ? '<span class="rounded bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Completed</span>'
            : '<span class="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Pending</span>';
        return `<li class="flex items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
          <div>
            <span class="font-medium text-slate-900">${escapeHtml(item.title)}</span>
            <span class="ml-2 text-xs text-slate-500">(${escapeHtml(item.type || 'General')})</span>
          </div>
          ${badge}
        </li>`;
      })
      .join('');
    dayPanel.innerHTML = `
      <div class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Deadlines on ${isoDate}</div>
      <ul class="space-y-2">${itemsHtml}</ul>
    `;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function render() {
    label.textContent = `${monthNames[currentMonth]} ${currentYear}`;
    grid.innerHTML = '';

    const firstDay = new Date(currentYear, currentMonth, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const todayIso = new Date().toISOString().slice(0, 10);

    for (let i = 0; i < firstDay; i++) {
      const empty = document.createElement('div');
      empty.className = 'min-h-[76px] rounded border border-slate-100 bg-slate-50/50';
      grid.appendChild(empty);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${currentYear}-${pad(currentMonth + 1)}-${pad(day)}`;
      const items = byDate[iso] || [];
      const isToday = iso === todayIso;

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className =
        'min-h-[76px] flex flex-col items-start rounded border p-1.5 text-left transition hover:border-indigo-400 ' +
        (isToday ? 'border-indigo-500 bg-indigo-50/40' : 'border-slate-200 bg-white');

      const num = document.createElement('span');
      num.className = 'text-xs font-semibold ' + (isToday ? 'text-indigo-700' : 'text-slate-700');
      num.textContent = day;
      cell.appendChild(num);

      items.slice(0, 2).forEach((item) => {
        const pill = document.createElement('span');
        const completed = item.status === 'Completed';
        pill.className =
          'mt-1 block w-full truncate rounded px-1.5 py-0.5 text-[11px] font-medium ' +
          (completed ? 'bg-green-100 text-green-800 line-through' : 'bg-amber-100 text-amber-900');
        pill.textContent = item.title;
        cell.appendChild(pill);
      });

      if (items.length > 2) {
        const more = document.createElement('span');
        more.className = 'mt-0.5 text-[10px] font-medium text-indigo-600';
        more.textContent = `+${items.length - 2} more`;
        cell.appendChild(more);
      }

      cell.addEventListener('click', () => showDayDetails(iso));
      grid.appendChild(cell);
    }
  }

  prevBtn.addEventListener('click', () => {
    currentMonth -= 1;
    if (currentMonth < 0) {
      currentMonth = 11;
      currentYear -= 1;
    }
    render();
  });

  nextBtn.addEventListener('click', () => {
    currentMonth += 1;
    if (currentMonth > 11) {
      currentMonth = 0;
      currentYear += 1;
    }
    render();
  });

  todayBtn.addEventListener('click', () => {
    const now = new Date();
    currentYear = now.getFullYear();
    currentMonth = now.getMonth();
    render();
  });

  render();
})();
