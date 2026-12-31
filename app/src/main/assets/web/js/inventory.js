// inventory.js — Player keys, fuses, keycard & readable story documents
export class Inventory {
  constructor() {
    this.reset();
  }

  reset() {
    this.keys = new Set();       // 'admin_key', 'exit_keycard'
    this.fuses = 0;
    this.items = [];             // { id, kind, label }
    this.documents = [];         // { id, title, body }
  }

  addPickup(p) {
    if (p.kind === 'fuse') {
      this.fuses++;
      this.items.push({ id: p.id, kind: 'fuse', label: p.label });
    } else if (p.kind === 'key' || p.kind === 'keycard') {
      this.keys.add(p.id);
      this.items.push({ id: p.id, kind: p.kind, label: p.label });
    } else if (p.kind === 'doc') {
      this.documents.push({ id: p.id, title: p.docTitle || p.label, body: p.docBody || '' });
    }
  }

  hasKey(id) {
    return this.keys.has(id);
  }
}
