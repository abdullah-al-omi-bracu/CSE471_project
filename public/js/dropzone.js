(() => {
  const form = document.querySelector('[data-upload-form]');
  const dropzone = document.querySelector('[data-dropzone]');
  const input = document.querySelector('#contract-file');
  const fileName = document.querySelector('[data-file-name]');
  const uploadStatus = document.querySelector('[data-upload-status]');
  const submitButton = document.querySelector('[data-submit-button]');
  if (form && dropzone && input) {
    const activeClasses = ['border-indigo-500', 'bg-indigo-50'];

    function showSelectedFile(file) {
      fileName.textContent = file ? file.name : 'No file selected';
    }

    function clearDragStyle() {
      dropzone.classList.remove(...activeClasses);
    }

    input.addEventListener('change', () => showSelectedFile(input.files[0]));
    dropzone.addEventListener('click', () => input.click());
    dropzone.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        input.click();
      }
    });
    dropzone.addEventListener('dragover', (event) => {
      event.preventDefault();
      dropzone.classList.add(...activeClasses);
    });
    dropzone.addEventListener('dragleave', clearDragStyle);
    dropzone.addEventListener('drop', (event) => {
      event.preventDefault();
      clearDragStyle();
      if (!event.dataTransfer || !event.dataTransfer.files.length) return;

      input.files = event.dataTransfer.files;
      showSelectedFile(input.files[0]);
    });

    form.addEventListener('submit', (event) => {
      if (!input.files || !input.files.length) {
        event.preventDefault();
        uploadStatus.textContent = 'Choose a PDF or DOCX file first.';
        return;
      }

      uploadStatus.textContent = 'Uploading and analyzing your contract. This may take a little while.';
      submitButton.disabled = true;
      submitButton.textContent = 'Uploading and analyzing...';
    });
  }

  const rescanForm = document.querySelector('[data-rescan-form]');
  const rescanButton = document.querySelector('[data-rescan-button]');
  const rescanStatus = document.querySelector('[data-rescan-status]');
  if (rescanForm && rescanButton) {
    rescanForm.addEventListener('submit', () => {
      rescanButton.disabled = true;
      rescanButton.textContent = 'Re-scanning...';
      rescanStatus.textContent = 'Risk scan is running.';
    });
  }
})();
