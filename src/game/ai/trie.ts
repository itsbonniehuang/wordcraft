// A compact letter tree (trie) stored in typed arrays. Node 0 is the root.
export class Trie {
  children: Int32Array;
  terminal: Uint8Array;
  count = 1;

  constructor(capacity = 1024) {
    this.children = new Int32Array(capacity * 26);
    this.terminal = new Uint8Array(capacity);
  }

  private grow() {
    const cap = this.terminal.length * 2;
    const ch = new Int32Array(cap * 26);
    ch.set(this.children);
    const te = new Uint8Array(cap);
    te.set(this.terminal);
    this.children = ch;
    this.terminal = te;
  }

  insert(word: string) {
    let node = 0;
    for (let i = 0; i < word.length; i++) {
      const l = word.charCodeAt(i) - 65;
      if (l < 0 || l > 25) return;
      let next = this.children[node * 26 + l];
      if (!next) {
        if (this.count >= this.terminal.length) this.grow();
        next = this.count++;
        this.children[node * 26 + l] = next;
      }
      node = next;
    }
    this.terminal[node] = 1;
  }

  static from(words: Iterable<string>): Trie {
    const t = new Trie(4096);
    for (const w of words) t.insert(w);
    return t;
  }

  /** Follows the letters of `s` from `node`. Returns -1 if there is no path. */
  walk(s: string, node = 0): number {
    for (let i = 0; i < s.length && node >= 0; i++) {
      const n = this.children[node * 26 + (s.charCodeAt(i) - 65)];
      node = n ? n : -1;
    }
    return node;
  }

  has(word: string): boolean {
    const n = this.walk(word);
    return n >= 0 && this.terminal[n] === 1;
  }
}
