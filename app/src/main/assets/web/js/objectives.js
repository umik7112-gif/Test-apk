// objectives.js — Live survival horror mission objectives & contextual guidance
export class Objectives {
  constructor() {
    this.powerRestored = false;
  }

  reset() {
    this.powerRestored = false;
  }

  getCurrentObjective(inventory) {
    if (!this.powerRestored) {
      if (inventory.fuses < 3) {
        const hint = !inventory.hasKey('admin_key')
          ? 'Search Ward 02, Pharmacy, and Doctor Room for the Admin Key.'
          : 'Unlock Administration for the final fuse.';
        return {
          title: `FIND FUSES (${inventory.fuses}/3)`,
          subtitle: hint,
        };
      }
      return {
        title: 'RESTORE POWER',
        subtitle: 'Install all 3 fuses at the Breaker Box in Ruang IGD.',
      };
    }

    if (!inventory.hasKey('exit_keycard')) {
      return {
        title: 'ENTER RUANG OPERASI',
        subtitle: 'Retrieve the Master Exit Keycard from the surgical tray.',
      };
    }

    return {
      title: 'ESCAPE THE HOSPITAL',
      subtitle: 'Unlock Pintu Utama (Main Entrance) south of Waiting Room.',
    };
  }
}
