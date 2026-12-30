import { defineConfig } from 'astro/config';

// На GitHub адреса береться з назви репозиторію, тож після перейменування нічого не зламається.
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? 'sergio-leech/alina-suz').split('/');
const isUserSite = repo === `${owner}.github.io`;

export default defineConfig({
  site: `https://${owner}.github.io`,
  base: isUserSite ? '/' : `/${repo}`,
});
