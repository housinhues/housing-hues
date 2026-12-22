/* Progressive enhancement: the HTML contains every project before this runs. */
(function () {
  'use strict';

  var filters = document.getElementById('filters');
  var list = document.getElementById('project-list');
  var result = document.getElementById('project-count');
  var empty = document.getElementById('work-empty');
  if (!filters || !list || !result || !empty) return;

  var buttons = Array.from(filters.querySelectorAll('button[data-filter]'));
  var projects = Array.from(list.querySelectorAll('[data-project]'));
  if (!buttons.length || !projects.length) return;

  function matches(project, category) {
    return category === 'all' || project.dataset.categories.split(/\s+/).indexOf(category) !== -1;
  }

  function applyFilter(button) {
    var category = button.dataset.filter;
    var visible = 0;
    projects.forEach(function (project) {
      var show = matches(project, category);
      project.hidden = !show;
      if (show) visible += 1;
    });
    buttons.forEach(function (item) {
      item.setAttribute('aria-pressed', String(item === button));
    });
    empty.hidden = visible !== 0;
    var label = category === 'all' ? 'all services' : button.childNodes[0].textContent.trim();
    result.textContent = 'Showing ' + visible + ' of ' + projects.length + ' projects in the archive — ' + label + '.';
    // Native buttons retain focus and support Enter/Space without custom keyboard handling.
  }

  buttons.forEach(function (button) {
    var count = button.querySelector('[data-filter-count]');
    if (count) {
      count.textContent = String(projects.filter(function (project) {
        return matches(project, button.dataset.filter);
      }).length);
    }
    button.addEventListener('click', function () { applyFilter(button); });
  });

  // Reveal working controls only after all handlers have been registered.
  filters.hidden = false;
})();
