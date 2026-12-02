// Holiday windows in Pacific dates (the same clock as the Daily). The vault_holidays rows in supabase/vault.sql must match this list.
(function () {
  var H = [
    { id: 'xmas', name: 'CHRISTMAS', icon: '\u{1F384}', from: '2026-12-18', to: '2026-12-26' },
    { id: 'newyear', name: 'NEW YEAR', icon: '\u{1F386}', from: '2026-12-30', to: '2027-01-02' },
    { id: 'mlk', name: 'MLK DAY', icon: '\u{270A}', from: '2027-01-16', to: '2027-01-18' },
    { id: 'valentine', name: 'VALENTINE’S', icon: '\u{1F49D}', from: '2027-02-12', to: '2027-02-14' },
    { id: 'stpat', name: 'ST PATRICK’S', icon: '\u{2618}\u{FE0F}', from: '2027-03-15', to: '2027-03-17' },
    { id: 'easter', name: 'EASTER', icon: '\u{1F423}', from: '2027-03-26', to: '2027-03-28' },
    { id: 'july4', name: 'JULY 4', icon: '\u{1F387}', from: '2027-07-02', to: '2027-07-04' },
    { id: 'halloween', name: 'HALLOWEEN', icon: '\u{1F383}', from: '2027-10-28', to: '2027-10-31' },
    { id: 'thanks', name: 'THANKSGIVING', icon: '\u{1F983}', from: '2027-11-23', to: '2027-11-25' },
    { id: 'xmas', name: 'CHRISTMAS', icon: '\u{1F384}', from: '2027-12-18', to: '2027-12-26' },
    { id: 'hanukkah', name: 'HANUKKAH', icon: '\u{1F54E}', from: '2026-12-04', to: '2026-12-12' },
    { id: 'lunar', name: 'LUNAR NEW YEAR', icon: '\u{1F9E7}', from: '2027-02-05', to: '2027-02-07' },
    { id: 'presidents', name: 'PRESIDENTS DAY', icon: '\u{1F1FA}\u{1F1F8}', from: '2027-02-13', to: '2027-02-15' },
    { id: 'earth', name: 'EARTH DAY', icon: '\u{1F30E}', from: '2027-04-21', to: '2027-04-22' },
    { id: 'cinco', name: 'CINCO DE MAYO', icon: '\u{1F389}', from: '2027-05-03', to: '2027-05-05' },
    { id: 'mothers', name: 'MOTHER’S DAY', icon: '\u{1F490}', from: '2027-05-08', to: '2027-05-09' },
    { id: 'memorial', name: 'MEMORIAL DAY', icon: '\u{1F1FA}\u{1F1F8}', from: '2027-05-29', to: '2027-05-31' },
    { id: 'juneteenth', name: 'JUNETEENTH', icon: '\u{2B50}', from: '2027-06-17', to: '2027-06-19' },
    { id: 'fathers', name: 'FATHER’S DAY', icon: '\u{1F454}', from: '2027-06-20', to: '2027-06-20' },
    { id: 'labor', name: 'LABOR DAY', icon: '\u{1F6E0}\u{FE0F}', from: '2027-09-04', to: '2027-09-06' },
    { id: 'veterans', name: 'VETERANS DAY', icon: '\u{1F396}\u{FE0F}', from: '2027-11-10', to: '2027-11-11' }
  ];
  var BONUS = 125;   // percent on daily, mission, weekly and timed quest coins
  var today = function () { return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }); };
  var now = function () { var t = today(); for (var i = 0; i < H.length; i++) if (t >= H[i].from && t <= H[i].to) return H[i]; return null; };

  window.HOLIDAY = { list: H, now: now, pct: function () { return now() ? BONUS : 100; } };

  var h = now();
  if (!h) return;
  var root = document.documentElement;
  root.setAttribute('data-holiday', h.id);
  var add = function () {
    var fx = document.createElement('div');
    fx.className = 'hol-fx';
    var pill = document.createElement('div');
    pill.className = 'hol-pill';
    pill.textContent = h.icon + ' ' + h.name + ' | Vault coins +' + (BONUS - 100) + '%';
    document.body.appendChild(fx);
    document.body.appendChild(pill);
  };
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
