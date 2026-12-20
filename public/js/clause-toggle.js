(() => {
  const clauses = document.querySelectorAll('[data-clause-toggle]');

  clauses.forEach((clause) => {
    const buttons = Array.from(clause.querySelectorAll('[data-clause-view]'));
    const originalText = clause.querySelector('[data-clause-original]');
    const plainText = clause.querySelector('[data-clause-plain]');
    const loading = clause.querySelector('[data-clause-loading]');
    const errorMessage = clause.querySelector('[data-clause-error]');
    let savedPlainText = clause.dataset.plainText || '';
    let requestInProgress = false;

    function showView(view) {
      const showPlainText = view === 'plain';
      originalText.hidden = showPlainText;
      plainText.hidden = !showPlainText;
      buttons.forEach((button) => {
        const selected = button.dataset.clauseView === view;
        button.setAttribute('aria-pressed', String(selected));
      });
    }

    async function loadPlainText() {
      if (savedPlainText) return savedPlainText;
      if (requestInProgress) return null;

      requestInProgress = true;
      buttons.forEach((button) => { button.disabled = true; });
      loading.textContent = 'Preparing plain-English version...';
      errorMessage.textContent = '';

      try {
        const response = await fetch(clause.dataset.translateUrl, {
          method: 'POST',
          headers: { Accept: 'application/json' }
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || 'Could not translate this clause. Please try again.');
        }
        if (typeof result.plainText !== 'string' || !result.plainText.trim()) {
          throw new Error('No plain-English text was returned. Please try again.');
        }

        savedPlainText = result.plainText;
        clause.dataset.plainText = savedPlainText;
        return savedPlainText;
      } catch (error) {
        errorMessage.textContent = error.message || 'Could not translate this clause. Please try again.';
        return null;
      } finally {
        requestInProgress = false;
        buttons.forEach((button) => { button.disabled = false; });
        loading.textContent = '';
      }
    }

    buttons.forEach((button) => {
      button.addEventListener('click', async () => {
        errorMessage.textContent = '';
        if (button.dataset.clauseView === 'original') {
          showView('original');
          return;
        }

        const translation = await loadPlainText();
        if (translation) {
          plainText.textContent = translation;
          showView('plain');
        }
      });
    });

    if (savedPlainText) plainText.textContent = savedPlainText;
  });
})();
