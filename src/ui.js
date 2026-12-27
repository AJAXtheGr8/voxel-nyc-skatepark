/**
 * HUD controller bound to the static DOM in index.html: score, combo badge, speed bar,
 * grind-balance gauge, trick toasts, crash flash, start overlay (doubles as the audio
 * user-gesture), and the error overlay.
 * @exports createUI(opts?) — ({ onStart?: () => void }) => UI
 */
export function createUI({ onStart } = {}) {
  const $ = (id) => document.getElementById(id);
  const scoreValue = $('score-value');
  const comboBadge = $('combo-badge');
  const comboName = $('combo-name');
  const speedValue = $('speed-value');
  const speedFill = $('speed-fill');
  const balancePanel = $('balance-panel');
  const balanceNeedle = $('balance-needle');
  const trickPopup = $('trick-popup');
  const crashFlash = $('crash-flash');
  const startOverlay = $('start-overlay');
  const startBtn = $('start-btn');
  const errorOverlay = $('error-overlay');
  const errorText = $('error-text');

  startBtn.addEventListener('click', () => {
    startOverlay.classList.add('hidden');
    if (onStart) onStart();
  });

  let balanceJitter = 0;

  return {
    setScore(n) {
      scoreValue.textContent = String(n);
    },
    setCombo(n, name) {
      comboBadge.textContent = `×${Math.max(1, n)}`;
      comboBadge.classList.toggle('hot', n > 1);
      comboName.textContent = name ?? '';
    },
    setSpeed(kmh, frac) {
      speedValue.textContent = String(Math.round(kmh));
      speedFill.style.width = `${Math.min(100, frac * 100)}%`;
    },
    toast(label, points) {
      trickPopup.textContent = points > 0 ? `${label} +${points}` : label;
      trickPopup.classList.remove('pop');
      void trickPopup.offsetWidth; // restart the CSS animation
      trickPopup.classList.add('pop');
    },
    flashCrash() {
      crashFlash.classList.remove('flash');
      void crashFlash.offsetWidth;
      crashFlash.classList.add('flash');
    },
    setGrindBalance(active, dt) {
      balancePanel.classList.toggle('visible', active);
      if (active) {
        balanceJitter += dt * 9;
        balanceNeedle.style.transform = `translateX(${Math.sin(balanceJitter) * 26}px)`;
      }
    },
    showError(text) {
      errorText.textContent = String(text);
      errorOverlay.hidden = false;
    },
  };
}