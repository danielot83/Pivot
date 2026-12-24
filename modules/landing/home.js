/*
 * modules/landing/home.js
 *
 * Public home page (index.html): draws the module cards and makes the sections appear while scrolling.
 * It uses no data and needs no account.
 */
  // Render the module grid from the shared module list, then reveal on scroll.
  (function () {
    if (typeof renderModulesGrid === 'function') renderModulesGrid('modules-grid', null, { asLink: false });

    var cards = Array.prototype.slice.call(document.querySelectorAll('.module-card'));
    cards.forEach(function (card, i) {
      card.classList.add('reveal');
      card.style.transitionDelay = (i % 4) * 0.07 + 's';
    });

    var steps = Array.prototype.slice.call(document.querySelectorAll('.step'));
    steps.forEach(function (step, i) { step.style.transitionDelay = i * 0.09 + 's'; });

    var orgTiers = Array.prototype.slice.call(document.querySelectorAll('.org-tier'));
    orgTiers.forEach(function (tier, i) { tier.style.transitionDelay = i * 0.1 + 's'; });

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var groups = [steps, orgTiers, cards];

    if (reduce || !('IntersectionObserver' in window)) {
      groups.forEach(function (g) { g.forEach(function (el) { el.classList.add('in'); }); });
      return;
    }

    groups.forEach(function (group) {
      if (!group.length) return;
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          group.forEach(function (el) { el.classList.add('in'); });
          observer.disconnect();
        });
      }, { threshold: 0.2 });
      observer.observe(group[0].parentElement);
    });
  })();
