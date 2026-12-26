// Lecture et écriture dans le dépôt privé, par l'API de GitHub. La clé ne quitte l'iPhone que vers api.github.com.
'use strict';
(() => {
  class GitHubError extends Error {
    constructor(status, msg) {
      super(msg);
      this.status = status;
    }
  }
  window.GitHub = class {
    constructor({ repo, token }) {
      this.repo = repo;
      this.token = token;
    }
    async req(p, opts = {}, accept = 'application/vnd.github+json') {
      let r;
      try {
        r = await fetch(`https://api.github.com/repos/${this.repo}${p}`, {
          cache: 'no-store',
          ...opts,
          headers: { Accept: accept, Authorization: `Bearer ${this.token}`, 'X-GitHub-Api-Version': '2022-11-28' },
        });
      } catch {
        throw new GitHubError(0, 'Offline');
      }
      if (r.ok) return r;
      const msg =
        {
          401: 'The GitHub key is not valid any more',
          403: 'The GitHub key has no access, or too many requests',
          404: 'Repository not found, or the key has no access to it',
        }[r.status] || `GitHub error ${r.status}`;
      throw new GitHubError(r.status, msg);
    }
    async info() {
      return (await this.req('')).json();
    }
    async tree(branch) {
      const t = await (await this.req(`/git/trees/${encodeURIComponent(branch)}?recursive=1`)).json();
      if (t.truncated) throw new GitHubError(500, 'Too many files in the repository');
      return t.tree.filter(f => f.type === 'blob');
    }
    async blob(sha) {
      return new Uint8Array(await (await this.req(`/git/blobs/${sha}`, {}, 'application/vnd.github.raw')).arrayBuffer());
    }
    // replaces a file, whatever it held
    async replace(path, text, branch, message) {
      const content = btoa(String.fromCharCode(...new TextEncoder().encode(text)));
      for (let n = 0; ; n++) {
        const sha = (await this.tree(branch)).find(f => f.path === path)?.sha;
        try {
          await this.req(`/contents/${path}`, {
            method: 'PUT',
            body: JSON.stringify({ message, content, branch, ...(sha ? { sha } : {}) }),
          });
          return;
        } catch (e) {
          if ((e.status === 409 || e.status === 422) && n < 4) {
            await new Promise(r => setTimeout(r, 400 * (n + 1)));
            continue;
          }
          throw e;
        }
      }
    }
    // creates a file; a file already there means an earlier attempt went through
    async create(path, text, branch) {
      const content = btoa(String.fromCharCode(...new TextEncoder().encode(text)));
      for (let n = 0; ; n++) {
        try {
          await this.req(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message: 'Saisie iPhone', content, branch }) });
          return;
        } catch (e) {
          if (e.status === 422) {
            if ((await this.tree(branch)).some(f => f.path === path)) return;
            throw e;
          }
          if (e.status === 409 && n < 4) {
            await new Promise(r => setTimeout(r, 400 * (n + 1)));
            continue;
          }
          throw e;
        }
      }
    }
  };
})();
