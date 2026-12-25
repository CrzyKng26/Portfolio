import type { APIRoute } from 'astro';
import { projects } from '../data/portfolio';

// A static sitemap, built from the same project list as the pages, so a new project is listed automatically.
// The private garage (/alias/) is deliberately left out.
export const GET: APIRoute = ({ site }) => {
  const base = site ?? new URL('https://kannabuilds.vercel.app');
  const paths = ['/', '/works/', '/book/', ...projects.map(project => `/work/${project.slug}/`)];
  const urls = paths.map(path => `  <url><loc>${new URL(path, base).href}</loc></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
