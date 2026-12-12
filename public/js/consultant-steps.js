(function () {
  var form = document.getElementById('consultant-form');
  if (!form) return;
  var steps = form.querySelectorAll('[data-step]');
  var indicators = document.querySelectorAll('[data-ind]');
  var back = document.getElementById('btn-back');
  var next = document.getElementById('btn-next');
  var submit = document.getElementById('btn-submit');
  var current = 1;
  var total = steps.length;

  function show(n) {
    current = n;
    steps.forEach(function (s) {
      s.classList.toggle('hidden', Number(s.dataset.step) !== n);
    });
    indicators.forEach(function (i) {
      var active = Number(i.dataset.ind) <= n;
      i.classList.toggle('bg-indigo-600', active);
      i.classList.toggle('text-white', active);
      i.classList.toggle('bg-slate-200', !active);
    });
    back.classList.toggle('hidden', n === 1);
    next.classList.toggle('hidden', n === total);
    submit.classList.toggle('hidden', n !== total);
  }

  // validate only the fields on the step the user is leaving
  function stepIsValid() {
    var fields = form.querySelector('[data-step="' + current + '"]').querySelectorAll('input');
    for (var i = 0; i < fields.length; i++) {
      if (!fields[i].checkValidity()) { fields[i].reportValidity(); return false; }
    }
    if (current === 1) {
      var pw = form.elements['password'].value;
      var cf = form.elements['confirm_password'].value;
      if (pw !== cf) { form.elements['confirm_password'].setCustomValidity('Passwords do not match'); form.elements['confirm_password'].reportValidity(); form.elements['confirm_password'].setCustomValidity(''); return false; }
    }
    return true;
  }

  next.addEventListener('click', function () { if (stepIsValid()) show(current + 1); });
  back.addEventListener('click', function () { show(current - 1); });
  show(1);
})();
