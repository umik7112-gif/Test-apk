// ui.js — Polished AAA horror menus, HUD, live floor-plan minimap, inventory, documents & endings
import { ROOM_DEFS } from './hospital.js';

export class UIController {
  constructor(callbacks) {
    this.cb = callbacks || {};
    this.screens = {
      menu: document.getElementById('screen-menu'),
      hud: document.getElementById('screen-hud'),
      pause: document.getElementById('screen-pause'),
      inventory: document.getElementById('screen-inventory'),
      doc: document.getElementById('screen-doc'),
      gameover: document.getElementById('screen-gameover'),
      escape: document.getElementById('screen-escape'),
    };
    this.elObjTitle = document.getElementById('hud-obj-title');
    this.elObjSub = document.getElementById('hud-obj-sub');
    this.elStamina = document.getElementById('hud-stamina-fill');
    this.elBattery = document.getElementById('hud-battery-fill');
    this.elFps = document.getElementById('hud-fps');
    this.elPrompt = document.getElementById('hud-prompt');
    this.elPromptKey = document.getElementById('hud-prompt-key');
    this.elPromptLabel = document.getElementById('hud-prompt-label');
    this.elToast = document.getElementById('hud-toast');
    this.elDanger = document.getElementById('hud-danger-vignette');
    this.elStealth = document.getElementById('hud-stealth-badge');
    this.elMinimap = document.getElementById('hud-minimap');
    this.mapCtx = this.elMinimap ? this.elMinimap.getContext('2d') : null;
    this.toastTimer = 0;

    this.bindButtons();
  }

  bindButtons() {
    document.getElementById('btn-start')?.addEventListener('click', () => this.cb.onStart?.());
    document.getElementById('btn-pause')?.addEventListener('click', () => this.cb.onPause?.());
    document.getElementById('btn-resume')?.addEventListener('click', () => this.cb.onResume?.());
    document.getElementById('btn-restart')?.addEventListener('click', () => this.cb.onRestart?.());
    document.getElementById('btn-restart-over')?.addEventListener('click', () => this.cb.onRestart?.());
    document.getElementById('btn-restart-win')?.addEventListener('click', () => this.cb.onRestart?.());
    document.getElementById('btn-menu-pause')?.addEventListener('click', () => this.cb.onMainMenu?.());
    document.getElementById('btn-inv')?.addEventListener('click', () => this.cb.onToggleInventory?.());
    document.getElementById('btn-close-inv')?.addEventListener('click', () => this.cb.onResume?.());
    document.getElementById('btn-close-doc')?.addEventListener('click', () => this.cb.onResume?.());

    const muteBtn = document.getElementById('btn-mute');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        const muted = this.cb.onToggleMute?.();
        muteBtn.textContent = muted ? 'AUDIO: OFF' : 'AUDIO: ON';
      });
    }

    document.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.getAttribute('data-quality');
        this.cb.onQualityChange?.(q);
        this.highlightQuality(q);
      });
    });
  }

  highlightQuality(mode) {
    document.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.classList.toggle('is-selected', btn.getAttribute('data-quality') === mode);
    });
  }

  showScreen(name) {
    Object.entries(this.screens).forEach(([k, el]) => {
      if (!el) return;
      el.classList.toggle('hidden', k !== name);
    });
  }

  showToast(msg) {
    if (!this.elToast) return;
    this.elToast.textContent = msg;
    this.elToast.classList.add('is-visible');
    this.toastTimer = 3.2;
  }

  showDocument(title, body) {
    document.getElementById('doc-title').textContent = title;
    document.getElementById('doc-body').textContent = body;
    this.showScreen('doc');
  }

  renderInventory(inventory) {
    const itemBox = document.getElementById('inv-items');
    const docBox = document.getElementById('inv-docs');
    if (itemBox) {
      itemBox.innerHTML = inventory.items.length
        ? inventory.items.map((i) => `<div class="inv-chip">${i.label}</div>`).join('')
        : '<div class="inv-empty">No keys or fuses collected yet.</div>';
    }
    if (docBox) {
      docBox.innerHTML = inventory.documents.length
        ? inventory.documents.map((d) => `<div class="inv-doc"><strong>${d.title}</strong><p>${d.body}</p></div>`).join('')
        : '<div class="inv-empty">No documents found yet.</div>';
    }
  }

  updateHUD(dt, { player, enemy, objective, prompt, fps, qualityLabel, hospital, powerRestored }) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0 && this.elToast) this.elToast.classList.remove('is-visible');
    }
    if (this.elObjTitle && objective) this.elObjTitle.textContent = objective.title;
    if (this.elObjSub && objective) this.elObjSub.textContent = objective.subtitle;
    if (this.elStamina) this.elStamina.style.width = `${Math.round(player.stamina * 100)}%`;
    if (this.elBattery) this.elBattery.style.width = `${Math.round(player.battery * 100)}%`;
    if (this.elFps) this.elFps.textContent = `${fps} FPS · ${qualityLabel}`;

    const interactBtn = document.getElementById('btn-interact');
    if (prompt) {
      this.elPrompt?.classList.remove('hidden');
      if (this.elPromptKey) this.elPromptKey.textContent = prompt.action;
      if (this.elPromptLabel) this.elPromptLabel.textContent = prompt.label;
      interactBtn?.classList.add('has-target');
    } else {
      this.elPrompt?.classList.add('hidden');
      interactBtn?.classList.remove('has-target');
    }

    const danger = Math.max(enemy.alertLevel, enemy.state === 'CHASE' ? 0.85 : 0);
    if (this.elDanger) {
      this.elDanger.style.opacity = `${(danger * 0.65).toFixed(2)}`;
    }
    if (this.elStealth) {
      if (enemy.state === 'CHASE') {
        this.elStealth.textContent = 'HUNTED';
        this.elStealth.className = 'stealth-badge is-danger';
      } else if (player.isCrouching) {
        this.elStealth.textContent = 'HIDDEN';
        this.elStealth.className = 'stealth-badge is-hidden';
      } else {
        this.elStealth.textContent = 'STANDING';
        this.elStealth.className = 'stealth-badge';
      }
    }

    this.drawMinimap(player, hospital, powerRestored);
  }

  drawMinimap(player, hospital, powerRestored) {
    const ctx = this.mapCtx;
    if (!ctx || !this.elMinimap) return;
    const W = this.elMinimap.width;
    const H = this.elMinimap.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(8, 13, 18, 0.82)';
    ctx.fillRect(0, 0, W, H);

    // Map hospital X:[-20,20], Z:[-15,14]
    const sx = W / 40;
    const sz = H / 29;
    const mx = (wx) => (wx + 20) * sx;
    const mz = (wz) => (wz + 15) * sz;

    ROOM_DEFS.forEach((r) => {
      ctx.fillStyle =
        r.id === 'operasi'
          ? (powerRestored ? 'rgba(56,189,248,0.28)' : 'rgba(239,68,68,0.18)')
          : r.id === 'igd'
            ? 'rgba(239,68,68,0.22)'
            : r.floor === 'corridor'
              ? 'rgba(148,163,184,0.22)'
              : 'rgba(100,116,139,0.28)';
      ctx.fillRect(mx(r.x1), mz(r.z1), (r.x2 - r.x1) * sx, (r.z2 - r.z1) * sz);
      ctx.strokeStyle = 'rgba(203,213,225,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx(r.x1), mz(r.z1), (r.x2 - r.x1) * sx, (r.z2 - r.z1) * sz);
    });

    // Uncollected key pickups glint subtly
    hospital.pickups.forEach((p) => {
      if (p.collected || p.kind === 'doc') return;
      ctx.fillStyle = p.kind === 'fuse' ? '#38bdf8' : p.kind === 'keycard' ? '#22c55e' : '#eab308';
      ctx.beginPath();
      ctx.arc(mx(p.mesh.position.x), mz(p.mesh.position.z), 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Player arrow
    const px = mx(player.position.x);
    const pz = mz(player.position.z);
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-player.yaw);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.5, 4);
    ctx.lineTo(-3.5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
