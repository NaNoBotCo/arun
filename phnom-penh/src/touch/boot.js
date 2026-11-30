// The loader's few lines, in the page before anything else: words in the reader's language, and a
// sun that rises with the share of the page that has arrived, then with each step of starting up.
(function () {
  var q = /[?&]lang=(\w+)/.exec(location.search), L = (q ? q[1] : (navigator.language || 'en')).slice(0, 2);
  var W = {
    en: ['Loading the city', 'Drawing the buildings', 'Running 48 hours', ''],
    km: ['កំពុង​ផ្ទុក​ទីក្រុង', 'កំពុង​គូរ​អគារ', 'កំពុង​គណនា ៤៨ ម៉ោង', ''],
    th: ['กำลังโหลดเมือง', 'กำลังวาดอาคาร', 'กำลังคำนวณ 48 ชั่วโมง', ''],
  };
  W = W[L] || W.en;
  var b = document.getElementById('boot'), s = document.getElementById('b-step');
  window.__boot = {
    p: 0, t0: Date.now(),
    set: function (p, k) { this.p = Math.max(this.p, p); b.style.setProperty('--p', this.p.toFixed(3)); if (k != null && W[k] != null) s.textContent = W[k]; },
    done: function () { this.set(1, 3); b.classList.add('done'); setTimeout(function () { b.remove(); }, 1300); },
    fail: function (t) { s.textContent = t; b.classList.add('failed'); },
  };
  window.__boot.set(0.03, 0);
})();
