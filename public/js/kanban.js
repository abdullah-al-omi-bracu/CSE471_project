(function () {
  const board = document.getElementById('audit-kanban-board');
  if (!board || board.dataset.canMove !== 'true') return;

  const banner = document.getElementById('kanban-status-banner');
  let draggedAuditId = null;

  function showBanner(msg, isError) {
    if (!banner) return;
    banner.textContent = msg;
    banner.className =
      'mt-4 rounded-lg border px-4 py-2.5 text-sm ' +
      (isError
        ? 'border-red-200 bg-red-50 text-red-700'
        : 'border-indigo-200 bg-indigo-50 text-indigo-800');
  }

  board.querySelectorAll('.audit-card').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      draggedAuditId = card.dataset.auditId;
      card.classList.add('opacity-50');
      if (e.dataTransfer) {
        e.dataTransfer.setData('text/plain', draggedAuditId);
      }
    });

    card.addEventListener('dragend', () => {
      card.classList.remove('opacity-50');
    });
  });

  board.querySelectorAll('.kanban-column').forEach((column) => {
    column.addEventListener('dragover', (e) => {
      e.preventDefault();
      column.classList.add('ring-2', 'ring-indigo-400');
    });

    column.addEventListener('dragleave', () => {
      column.classList.remove('ring-2', 'ring-indigo-400');
    });

    column.addEventListener('drop', async (e) => {
      e.preventDefault();
      column.classList.remove('ring-2', 'ring-indigo-400');

      const auditId = draggedAuditId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
      const nextStatus = column.dataset.columnStatus;
      if (!auditId || !nextStatus) return;

      showBanner(`Moving audit #${auditId} to ${nextStatus}...`, false);
      try {
        const res = await fetch(`/audits/${encodeURIComponent(auditId)}/move`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify({ status: nextStatus })
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || 'Could not move audit card');
        }
        window.location.href = `/audits?msg=${encodeURIComponent(`Moved audit #${auditId} to ${nextStatus}`)}`;
      } catch (err) {
        showBanner(err.message, true);
      }
    });
  });
})();
